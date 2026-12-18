// Cloudflare Worker: Noipa Music Audio Proxy
// Прокси для YouTube (Piped API + Invidious) и Hitmo (поиск + MP3).
// Проксирует метаданные и аудиопотоки через Cloudflare, чтобы обойти
// блокировку прямых браузерных запросов и CORS.

const PIPED_MIRRORS = [
  'https://pipedapi.ducks.party',
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi-libre.kavin.rocks',
  'https://piped-api.leptons.xyz',
  'https://pipedapi.drgns.space',
  'https://pipedapi.orangenet.cc',
  'https://pipedapi.smnicolas.com',
];

const INVIDIOUS_INSTANCES = [
  'https://invidious.snopyta.org',
  'https://yewtu.be',
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.f5.si',
];

const API_TIMEOUT_MS = 20000;

// Hitmo proxy configuration. Hitmo blocks Cloudflare egress on the search page,
// so search falls back to Yandex Turbo (and then Google Translate); audio hosts are direct.
const HITMO_BASE_URL = 'https://music.hitmo.net';
const HITMO_TURBO_BASE_URL = 'https://translated.turbopages.org/proxy_u/ru-en.en/https/music.hitmo.net';
const HITMO_TRANSLATE_BASE_URL = 'https://music-hitmo-net.translate.goog';
// Самостоятельный источник HitmoX: ru.hitmox.net — другой сайт, не зеркало hitmo.net.
// Ищется параллельно с music.hitmo.net, результаты объединяются.
// Старый интерфейс: /search?q=..., треки в data-musmeta, аудио /get/... → 302 → *.deliciousoranges.com.
// С Cloudflare egress сайт может не отвечать напрямую — тогда идём через
// Yandex Turbo (он редиректит на hitmon.me и сохраняет разметку data-musmeta).
const HITMOX_BASE_URLS = ['https://ru.hitmox.net'];
const HITMOX_TURBO_BASE_URL = 'https://translated.turbopages.org/proxy_u/ru-en.en/https/ru.hitmox.net';
const HITMOX_ALT_BASE_URL = 'https://hitmon.me';
const HITMOX_DOWNLOAD_HOST_RE = /^cdn\d*\.?deliciousoranges\.com$/i;
const HITMO_TIMEOUT_MS = 20000;
const HITMO_DOWNLOAD_TIMEOUT_MS = 45000;
// Совместимый лимит на уровне старого API удалён: источник сам возвращает
// столько уникальных записей страницы, сколько предоставляет веб-сайт.
// Универсальный поиск ограничивает только размер UI-стека (30 треков).
const HITMO_QUERY_MAX_LENGTH = 200;
const HITMO_DOWNLOAD_HOST_RE = /^[pd]\d+\.hitmo\.net$/;
const HITMO_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag, Last-Modified, Content-Disposition, Content-Type',
};

// ---------- Response helpers ----------

function jsonResponse(data, options = {}) {
  return new Response(JSON.stringify(data), {
    status: options.status || 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'public, max-age=3600',
      ...(options.headers || {}),
    },
  });
}

// ---------- Hitmo response helpers ----------

function hitmoJsonResponse(data, options = {}) {
  return jsonResponse(data, {
    ...options,
    headers: {
      ...HITMO_CORS_HEADERS,
      'Cache-Control': 'no-store',
      ...(options.headers || {}),
    },
  });
}

function hitmoOptionsResponse() {
  return new Response(null, {
    status: 204,
    headers: {
      ...HITMO_CORS_HEADERS,
      'Cache-Control': 'no-store',
    },
  });
}

// ---------- Hitmo URL / content validation ----------

function isAllowedHitmoAudioUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password || parsed.hash) return false;

  const hostname = parsed.hostname.toLowerCase();
  if (HITMO_DOWNLOAD_HOST_RE.test(hostname)) {
    // music.hitmo.net отдаёт файлы напрямую с CDN pdNNNNN.hitmo.net / dNNNNN.hitmo.net.
    return parsed.pathname.toLowerCase().endsWith('.mp3');
  }
  // ru.hitmox.net: /get/music/... и /get/cuts/... на самом сайте 302-ят на
  // *.deliciousoranges.com — разрешаем и CDN, и относительные пути, чтобы
  // скачивание можно было проксировать через воркер.
  if (HITMOX_DOWNLOAD_HOST_RE.test(hostname)) {
    const path = parsed.pathname.toLowerCase().replace(/^\/s\d+\/(?=get\/)/, '/');
    const isGet = path.startsWith('/get/music/') || path.startsWith('/get/cuts/');
    return isGet && path.endsWith('.mp3');
  }
  if (hostname === 'ru.hitmox.net' || hostname === 'www.ru.hitmox.net') {
    const path = parsed.pathname.toLowerCase();
    if (!path.startsWith('/get/music/') && !path.startsWith('/get/cuts/')) return false;
    return path.endsWith('.mp3') || path.endsWith('.flac') || path.endsWith('.ogg');
  }
  return false;
}

function hitmoContentType(value) {
  return String(value || '').toLowerCase().split(';')[0].trim();
}

function isHitmoAudioContentType(value) {
  const type = hitmoContentType(value);
  return type.startsWith('audio/') || type === 'application/octet-stream';
}

function isHitmoIncompatibleContentType(value) {
  const type = hitmoContentType(value);
  return !type
    || type.startsWith('video/')
    || type.startsWith('text/')
    || type === 'application/json'
    || type === 'application/xml';
}

// ---------- Hitmo search normalization ----------

function normalizeHitmoTrack(item) {
  if (!item || typeof item !== 'object') return null;

  const title = String(item.title || '').trim();
  const rawId = item.fileId ?? item.id;
  if (!title || rawId === undefined || rawId === null || String(rawId).trim() === '') return null;

  const sourceId = String(rawId);
  const numericId = Number(sourceId);
  const duration = Number(item.duration) || 0;
  const bitrate = Number(item.bitrate) || 0;
  const size = Number(item.size) || 0;
  const playRaw = typeof item.play === 'string' ? item.play.trim() : '';
  const downloadRaw = typeof item.download === 'string' ? item.download.trim() : '';
  const play = isAllowedHitmoAudioUrl(playRaw) ? playRaw : '';
  const download = isAllowedHitmoAudioUrl(downloadRaw) ? downloadRaw : '';
  const downloadUrl = download || play;
  const playUrl = play || download;
  const artistSlug = String(item.artistSlug || '').trim();
  const imageUrl = item.imageInfo && typeof item.imageInfo.imageUrl === 'string'
    ? item.imageInfo.imageUrl
    : '';
  const artist = String(item.artist || '').trim() || 'Hitmo';
  const isHitmoX = Boolean(item.hitmoXSourceUrl) && String(item.sourceUrl || '').includes('ru.hitmox.net');

  return {
    id: `hitmo-${sourceId}`,
    source: isHitmoX ? 'HitmoX' : 'Hitmo',
    sourceName: isHitmoX ? 'HitmoX' : 'Hitmo',
    sourceId,
    hitmoTrackId: Number.isFinite(numericId) ? numericId : sourceId,
    fileId: Number.isFinite(numericId) ? numericId : sourceId,
    title,
    artist,
    version: String(item.version || ''),
    duration,
    durationSeconds: duration,
    qualityKbps: bitrate,
    bitrate,
    size,
    image: imageUrl,
    thumbnail: imageUrl,
    downloadUrl,
    playUrl,
    downloadAvailable: Boolean(downloadUrl),
    sourceUrl: item.sourceUrl || `${HITMO_BASE_URL}/`,
    artistSlug,
    artistUrl: artistSlug
      ? `${HITMO_BASE_URL}/artist/${encodeURIComponent(artistSlug)}`
      : '',
    hitmoXSourceUrl: item.hitmoXSourceUrl || `${HITMOX_BASE_URLS[0]}/`,
    artistCollection: item.artistCollection ?? null,
    trackProvider: Array.isArray(item.trackProvider) ? item.trackProvider : [],
    foreign: Boolean(item.foreign),
  };
}

function hitmoHtmlItems(html) {
  if (typeof html !== 'string' || !html) return null;

  const pushRe = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let flight = '';
  let match;
  while ((match = pushRe.exec(html))) {
    try {
      flight += JSON.parse(match[1]);
    } catch {
      // Ignore malformed Flight chunks; the list may still be in another chunk.
    }
  }

  const marker = '"list":[';
  const markerIndex = flight.indexOf(marker);
  if (markerIndex >= 0) {
    const start = markerIndex + marker.length - 1;
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < flight.length; i += 1) {
      const ch = flight[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === '[' || ch === '{') depth += 1;
      else if (ch === ']' || ch === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            const parsed = JSON.parse(flight.slice(start, i + 1));
            return Array.isArray(parsed) ? parsed : null;
          } catch {
            return null;
          }
        }
      }
    }
  }

  // ru.hitmox.net: классический HTML, треки в data-musmeta.
  const legacy = parseLegacyHitmoItems(html);
  if (legacy && legacy.length) return legacy;

  return null;
}

// Turbo-прокси отдаёт разметку hitmon.me с абсолютными ссылками на аудио.
// Приводим их к ru.hitmox.net, чтобы работали allowlist и /hitmo-download.
function rewriteHitmoXUrl(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  try {
    const url = new URL(text, `${HITMOX_BASE_URLS[0]}/`);
    if (url.hostname === 'hitmon.me' || url.hostname === 'www.hitmon.me') {
      url.protocol = 'https:';
      url.host = new URL(HITMOX_BASE_URLS[0]).host;
    }
    return url.toString();
  } catch {
    return text;
  }
}

function parseLegacyHitmoItems(html) {
  if (!/tracks__item|data-musmeta/i.test(html)) return null;
  const items = [];
  const re = /data-musmeta\s*=\s*'(.*?)'\s*>/g;
  let match;
  while ((match = re.exec(html))) {
    let meta;
    try {
      meta = JSON.parse(match[1]);
    } catch {
      continue;
    }
    const title = String(meta.title || '').trim();
    const rawId = meta.id || meta.fileId || meta.url || '';
    if (!title || !rawId) continue;

    const sourceId = String(rawId).replace(/^track-id-/, '');
    const numericId = Number(sourceId.replace(/[^0-9]/g, ''));
    const urlRaw = String(meta.url || '').trim();
    const audioUrl = rewriteHitmoXUrl(urlRaw);
    const downloadUrl = rewriteHitmoXUrl(meta.download || urlRaw || '');
    const bitrateFromName = /_b(\d{3})f?/i.exec(audioUrl);
    const bitrate = bitrateFromName ? Number(bitrateFromName[1]) : 0;
    let duration = 0;
    const timeId = String(meta.id || '');
    if (timeId) {
      const durationRe = new RegExp(
        `data-musid="${timeId.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}"[\\s\\S]{0,5000}?track__fulltime[^>]*>([^<]*)<`
      );
      const durationMatch = html.match(durationRe);
      if (durationMatch) {
        const mmss = durationMatch[1].trim().split(':');
        if (mmss.length === 2) duration = (Number(mmss[0]) || 0) * 60 + (Number(mmss[1]) || 0);
        else if (mmss.length === 3) duration = (Number(mmss[0]) || 0) * 3600 + (Number(mmss[1]) || 0) * 60 + (Number(mmss[2]) || 0);
      }
    }

    items.push({
      sourceUrl: `${HITMOX_BASE_URLS[0]}/`,
      hitmoXSourceUrl: `${HITMOX_BASE_URLS[0]}/`,
      title,
      artist: String(meta.artist || '').trim(),
      id: sourceId,
      fileId: Number.isFinite(numericId) ? numericId : sourceId,
      duration,
      bitrate,
      size: 0,
      play: audioUrl,
      download: downloadUrl,
      imageInfo: meta.img ? { imageUrl: meta.img } : null,
      artistSlug: '',
      artistCollection: null,
      trackProvider: [],
      foreign: false,
      version: '',
    });
    if (items.length >= 1000) break;
  }
  return items.length ? items : null;
}

function hitmoDelay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function searchHitmoWorker(query, onlySource = '', page = 1) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];

  const encodedQuery = encodeURIComponent(trimmed.toLowerCase());
  const headers = {
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  };

  const searchMain = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), HITMO_TIMEOUT_MS);
    const request = (url) => fetch(url, {
      method: 'GET',
      redirect: 'follow',
      credentials: 'omit',
      signal: controller.signal,
      headers,
    });

    let response = await request(`${HITMO_BASE_URL}/search/${encodedQuery}`);
    const statuses = [response.status];
    if (!response.ok) {
      await hitmoDelay(250);
      response = await request(`${HITMO_TURBO_BASE_URL}/search/${encodedQuery}`);
      statuses.push(response.status);
    }
    if (!response.ok) {
      await hitmoDelay(500);
      const translatedUrl = `${HITMO_TRANSLATE_BASE_URL}/search/${encodedQuery}?_x_tr_sl=ru&_x_tr_tl=en&_x_tr_hl=en`;
      response = await request(translatedUrl);
      statuses.push(response.status);
    }
    if (!response.ok) throw new Error(`Hitmo upstream HTTP ${statuses.join('/')}`);
    const items = hitmoHtmlItems(await response.text());
    if (!items) throw new Error('Invalid Hitmo HTML response');
    return items.map(normalizeHitmoTrack).filter(Boolean);
  };

  const searchHitmoX = async () => {
    // Turbo-прокси отдаёт старую разметку с готовыми ссылками на mp3;
    // прямой домен с Cloudflare egress часто закрыт или отдаёт JS-страницу
    // без audio URL. Идём по очереди и берём первый результат со ссылками.
    const urls = [
      `${HITMOX_TURBO_BASE_URL}/search?q=${encodedQuery}&page=${page}`,
      `${HITMOX_BASE_URLS[0]}/search?q=${encodedQuery}&page=${page}`,
      `${HITMOX_ALT_BASE_URL}/search?q=${encodedQuery}&page=${page}`,
    ];
    let fallback = null;
    for (const target of urls) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const response = await fetch(target, {
          method: 'GET',
          redirect: 'follow',
          credentials: 'omit',
          signal: controller.signal,
          headers,
        });
        if (!response.ok) continue;
        const parsed = parseLegacyHitmoItems(await response.text());
        if (!parsed || !parsed.length) continue;
        if (parsed.some((item) => item.play)) {
          return parsed.map(normalizeHitmoTrack).filter(Boolean);
        }
        if (!fallback) fallback = parsed;
      } catch {
        // try next url
      } finally {
        clearTimeout(timer);
      }
    }
    if (!fallback) throw new Error('HitmoX: no valid results');
    return fallback.map(normalizeHitmoTrack).filter(Boolean);
  };

  if (onlySource === 'hitmo') {
    return await searchMain();
  }
  if (onlySource === 'hitmox') {
    return await searchHitmoX();
  }

  const results = await Promise.allSettled([searchMain(), searchHitmoX()]);
  // Hitmo и HitmoX имеют приоритет и могут вернуть полный список страницы.
  // Не делим выдачу на половины: объединяем все уникальные треки обоих источников.
  const merged = [];
  const seen = new Set();
  if (results[0].status === 'fulfilled') {
    for (const t of results[0].value) {
      const key = `${t.artist}::${t.title}::${t.duration}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(t);
    }
  }
  if (results[1].status === 'fulfilled') {
    for (const t of results[1].value) {
      const key = `${t.artist}::${t.title}::${t.duration}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(t);
    }
  }
  if (!merged.length) {
    const firstError = results.find((r) => r.status === 'rejected');
    if (firstError) throw firstError.reason;
  }
  return merged;
}

function hitmoStreamHeaders(upstream, contentType) {
  const headers = new Headers(HITMO_CORS_HEADERS);
  const copy = (name, fallback = '') => {
    const value = upstream.headers.get(name) || fallback;
    if (value) headers.set(name, value);
  };

  headers.set('Content-Type', contentType || 'audio/mpeg');
  copy('Content-Length');
  copy('Content-Range');
  copy('Accept-Ranges');
  copy('Content-Disposition');
  copy('ETag');
  copy('Last-Modified');
  copy('Cache-Control', 'no-store');
  return headers;
}

async function handleHitmoSearch(url) {
  const query = String(url.searchParams.get('q') || '').trim();
  if (!query) return hitmoJsonResponse({ tracks: [] });
  if (query.length > HITMO_QUERY_MAX_LENGTH) {
    return hitmoJsonResponse(
      { error: 'query too long', tracks: [] },
      { status: 400 },
    );
  }

  try {
    const source = String(url.searchParams.get('source') || '').trim().toLowerCase();
    const onlySource = source === 'hitmo' || source === 'hitmox' ? source : '';
    const page = Math.min(200, Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1));
    const tracks = await searchHitmoWorker(query, onlySource, page);
    return hitmoJsonResponse({
      tracks,
      source: onlySource || 'hitmo-mixed',
      page,
      hasMore: tracks.length >= 48,
    });
  } catch (error) {
    console.error('Hitmo search failed:', error);
    return hitmoJsonResponse(
      { error: 'Hitmo search failed', tracks: [] },
      { status: 502 },
    );
  }
}

async function handleHitmoDownload(request, url) {
  const targetUrl = String(url.searchParams.get('url') || '').trim();
  if (!targetUrl) {
    return hitmoJsonResponse({ error: 'url parameter required' }, { status: 400 });
  }
  if (!isAllowedHitmoAudioUrl(targetUrl)) {
    return hitmoJsonResponse({ error: 'URL is not allowed' }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), HITMO_DOWNLOAD_TIMEOUT_MS);
  const requestHeaders = {
    'Accept': 'audio/mpeg,audio/*;q=0.9,*/*;q=0.1',
    'Referer': `${HITMO_BASE_URL}/`,
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  };
  const referrers = [HITMO_BASE_URL, ...HITMOX_BASE_URLS.map((base) => `${base}/`)];

  for (const name of ['range', 'if-range', 'if-none-match', 'if-modified-since']) {
    const value = request.headers.get(name);
    if (value) requestHeaders[name] = value;
  }

  try {
    let upstream = null;
    let lastError = null;
    for (const referrerBase of referrers) {
      requestHeaders.Referer = referrerBase;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          upstream = await fetch(targetUrl, {
            method: request.method === 'HEAD' ? 'HEAD' : 'GET',
            redirect: 'manual',
            credentials: 'omit',
            signal: controller.signal,
            headers: requestHeaders,
          });
          lastError = null;
          if (
            upstream.ok
            || upstream.status === 416
            || (upstream.status >= 300 && upstream.status < 400)
            || attempt === 1
          ) break;
          if (upstream.body) await upstream.body.cancel().catch(() => {});
          await hitmoDelay(250);
        } catch (error) {
          lastError = error;
          if (attempt === 1) break;
          await hitmoDelay(250);
        }
      }
      if (
        upstream
        && (upstream.ok || upstream.status === 416 || (upstream.status >= 300 && upstream.status < 400))
      ) break;
      if (upstream && upstream.body) await upstream.body.cancel().catch(() => {});
      upstream = null;
    }
    if (!upstream && lastError) throw lastError;
    if (!upstream) throw new Error('Hitmo upstream unavailable');

    if (upstream.status >= 300 && upstream.status < 400) {
      // ru.hitmox.net отдаёт /get/... через 302 на *.deliciousoranges.com —
      // разрешаем редирект только на проверенные хосты.
      const location = upstream.headers.get('location') || '';
      if (location && isAllowedHitmoAudioUrl(location)) {
        if (upstream.body) await upstream.body.cancel().catch(() => {});
        const redirectUpstream = await fetch(location, {
          method: request.method === 'HEAD' ? 'HEAD' : 'GET',
          redirect: 'follow',
          credentials: 'omit',
          signal: controller.signal,
          headers: requestHeaders,
        });
        if (redirectUpstream.status === 416) {
          return new Response(null, {
            status: 416,
            headers: hitmoStreamHeaders(redirectUpstream, 'audio/mpeg'),
          });
        }
        if (!redirectUpstream.ok) {
          if (redirectUpstream.body) await redirectUpstream.body.cancel().catch(() => {});
          return hitmoJsonResponse(
            { error: `Upstream redirect returned ${redirectUpstream.status}` },
            { status: 502 },
          );
        }
        upstream = redirectUpstream;
      } else {
        if (upstream.body) await upstream.body.cancel().catch(() => {});
        return hitmoJsonResponse({ error: 'Upstream redirect rejected' }, { status: 502 });
      }
    }

    const contentType = hitmoContentType(upstream.headers.get('content-type'));
    if (!upstream.ok) {
      if (upstream.body) await upstream.body.cancel().catch(() => {});
      if (upstream.status === 416) {
        return new Response(null, {
          status: 416,
          headers: hitmoStreamHeaders(upstream, contentType || 'audio/mpeg'),
        });
      }
      return hitmoJsonResponse(
        { error: `Upstream returned ${upstream.status}` },
        { status: 502 },
      );
    }

    if (isHitmoIncompatibleContentType(contentType) || !isHitmoAudioContentType(contentType)) {
      if (upstream.body) await upstream.body.cancel().catch(() => {});
      return hitmoJsonResponse(
        { error: 'Upstream content is not audio' },
        { status: 502 },
      );
    }

    const headers = hitmoStreamHeaders(upstream, contentType);
    if (request.method === 'HEAD') {
      if (upstream.body) await upstream.body.cancel().catch(() => {});
      return new Response(null, { status: upstream.status, headers });
    }

    // Читаем аудио целиком до ответа: иначе Cloudflare обрывает проксируемый
    // поток CDN примерно после 20 КБ, и плеер/скачивание зависают.
    const audioBuffer = await upstream.arrayBuffer();
    const byteLength = audioBuffer.byteLength;
    if (!byteLength) {
      return hitmoJsonResponse({ error: 'Upstream returned empty audio' }, { status: 502 });
    }
    headers.set('Content-Length', String(byteLength));
    headers.delete('Content-Encoding');
    headers.delete('Transfer-Encoding');
    return new Response(audioBuffer, { status: upstream.status, headers });
  } catch (error) {
    return hitmoJsonResponse(
      { error: `Hitmo proxy failed: ${error.message || 'unknown'}` },
      { status: 502 },
    );
  } finally {
    clearTimeout(timeout);
  }
}

// ---------- Invidious → Piped format conversion ----------

function invidiousToPipedFormat(data) {
  const audioStreams = [];
  const videoStreams = [];

  for (const s of (data.formatStreams || [])) {
    const itag = String(s.itag || '');
    const mime = String(s.mimeType || s.type || 'audio/mp4');
    const url = s.url || '';
    const quality = String(s.quality || s.label || 'unknown');
    const bitrate = Number(s.bitrate || 0);
    const isAudio = String(s.type || '').includes('audio-only');
    const isVideo = String(s.type || '').includes('video');
    const hasAudio = s.hasAudio !== false;

    const entry = {
      url,
      mimeType: mime,
      quality,
      format: quality,
      itag,
      bitrate,
      audioTrackId: null,
      audioTrackName: null,
      audioTrackType: null,
      audioTrackLocale: null,
      videoOnly: isAudio ? false : true,
      hasAudio: isAudio ? true : hasAudio,
      initStart: 0,
      initEnd: 0,
      indexStart: 0,
      indexEnd: 0,
      width: s.width || 0,
      height: s.height || 0,
      fps: s.fps || 0,
      contentLength: s.contentLength || -1,
    };

    if (isAudio) {
      audioStreams.push(entry);
    } else if (isVideo) {
      videoStreams.push(entry);
    }
  }

  return {
    title: data.title || '',
    author: data.author || data.uploaderName || '',
    uploader: data.author || data.uploaderName || '',
    thumbnail: data.thumbnail || '',
    durationSeconds: Number(data.lengthSeconds || data.duration || 0),
    audioStreams,
    videoStreams,
  };
}

// ---------- Fetch with fallback ----------

async function fetchWithFallback(urls, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  const signal = options.signal || controller.signal;

  let lastError = null;
  for (const base of urls) {
    try {
      const response = await fetch(base, { signal, ...options });
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }
      clearTimeout(timeout);
      return response;
    } catch (error) {
      if (controller.signal.aborted) break;
      lastError = error;
      continue;
    }
  }

  clearTimeout(timeout);
  throw lastError || new Error('All endpoints failed');
}

async function fetchJsonWithFallback(urls, options = {}) {
  const response = await fetchWithFallback(urls, options);
  return await response.json();
}

// ---------- Endpoint handlers ----------

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // CORS preflight
    if (request.method === 'OPTIONS') {
      if (path === '/hitmo-search' || path === '/hitmo-download') {
        return hitmoOptionsResponse();
      }
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      });
    }

    // Hitmo search: GET /hitmo-search?q=...
    if (path === '/hitmo-search') {
      if (request.method !== 'GET') {
        return hitmoJsonResponse({ error: 'Method not allowed', tracks: [] }, { status: 405 });
      }
      return handleHitmoSearch(url);
    }

    // Hitmo audio proxy: GET/HEAD /hitmo-download?url=<encoded Hitmo MP3 URL>
    if (path === '/hitmo-download') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return hitmoJsonResponse({ error: 'Method not allowed' }, { status: 405 });
      }
      return handleHitmoDownload(request, url);
    }

    // Health check
    if (path === '/' || path === '') {
      return jsonResponse({
        ok: true,
        service: 'noipa-audio-proxy',
        pipedMirrors: PIPED_MIRRORS.length,
        invidiousInstances: INVIDIOUS_INSTANCES.length,
      });
    }

    // Proxy audio stream: GET /proxy-audio?url=<encoded>
    if (path === '/proxy-audio') {
      const targetUrl = url.searchParams.get('url');
      if (!targetUrl) {
        return jsonResponse({ error: 'url parameter required' }, { status: 400 });
      }
      return handleProxyAudio(targetUrl);
    }

    // Stream metadata: GET /stream/{videoId}
    const streamMatch = path.match(/^\/stream\/([^\/]+)$/);
    if (streamMatch) {
      const videoId = decodeURIComponent(streamMatch[1]);
      const requestOrigin = new URL(request.url).origin;
      return handleStreamMetadata(videoId, requestOrigin);
    }

    // Search: GET /search?q=...
    if (path === '/search') {
      const query = url.searchParams.get('q') || url.searchParams.get('query') || '';
      if (!query) {
        return jsonResponse({ error: 'q parameter required' }, { status: 400 });
      }
      return handleSearch(query);
    }

    return jsonResponse({ error: 'Not found' }, { status: 404 });
  },
};

// ---------- Stream metadata (Piped + Invidious) ----------

async function handleStreamMetadata(videoId, requestOrigin) {
  let pipedData = null;
  let pipedError = null;

  // Try Piped mirrors first
  for (const mirror of PIPED_MIRRORS) {
    try {
      const response = await fetch(`${mirror}/streams/${encodeURIComponent(videoId)}`, {
        signal: new AbortController().signal,
      });
      if (!response.ok) {
        pipedError = new Error(`HTTP ${response.status}`);
        continue;
      }
      pipedData = await response.json();
      break;
    } catch (error) {
      pipedError = error;
      continue;
    }
  }

  if (pipedData && pipedData.audioStreams && pipedData.audioStreams.length > 0) {
    return jsonResponse(rewriteStreamUrls(pipedData, requestOrigin));
  }

  // Try Invidious instances as fallback
  let invidiousData = null;
  for (const instance of INVIDIOUS_INSTANCES) {
    try {
      const response = await fetch(`${instance}/api/v1/videos/${encodeURIComponent(videoId)}`, {
        signal: new AbortController().signal,
      });
      if (!response.ok) continue;
      invidiousData = await response.json();
      break;
    } catch (error) {
      continue;
    }
  }

  if (invidiousData) {
    const converted = invidiousToPipedFormat(invidiousData);
    if (converted.audioStreams.length > 0 || converted.videoStreams.length > 0) {
      return jsonResponse(rewriteStreamUrls(converted, requestOrigin));
    }
  }

  const lastMsg = pipedError ? `: ${pipedError.message}` : '';
  return jsonResponse(
    { error: `All sources failed${lastMsg}`, videoId },
    { status: 502 },
  );
}

// Rewrite stream URLs to go through /proxy-audio so the browser
// fetches audio through Cloudflare instead of directly from googlevideo.com
function rewriteStreamUrls(data, origin) {
  const proxyBase = origin || '';
  const result = { ...data };
  result.audioStreams = (data.audioStreams || []).map((s) => ({
    ...s,
    url: s.url ? `${proxyBase}/proxy-audio?url=${encodeURIComponent(s.url)}` : s.url,
  }));
  result.videoStreams = (data.videoStreams || []).map((s) => ({
    ...s,
    url: s.url ? `${proxyBase}/proxy-audio?url=${encodeURIComponent(s.url)}` : s.url,
  }));
  return result;
}

// ---------- Audio stream proxy ----------

async function handleProxyAudio(targetUrl) {
  try {
    // Decode the URL (it was encoded twice: once by us, once by the browser)
    let decoded = targetUrl;
    try { decoded = decodeURIComponent(targetUrl); } catch { /* keep as-is */ }

    const response = await fetch(decoded, {
      headers: {
        'Range': 'bytes=0-',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': 'https://www.youtube.com/',
        'Origin': 'https://www.youtube.com',
      },
    });

    if (!response.ok) {
      return jsonResponse(
        { error: `Upstream returned ${response.status}` },
        { status: response.status },
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    const contentType = response.headers.get('content-type') || 'audio/mpeg';

    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Cache-Control': 'public, max-age=3600',
        'Content-Length': String(arrayBuffer.byteLength),
      },
    });
  } catch (error) {
    return jsonResponse(
      { error: `Proxy failed: ${error.message || 'unknown'}` },
      { status: 502 },
    );
  }
}

// ---------- Search (Piped + Invidious) ----------

async function handleSearch(query) {
  // Try Piped mirrors
  for (const mirror of PIPED_MIRRORS) {
    try {
      const response = await fetch(
        `${mirror}/search?q=${encodeURIComponent(query)}&filter=music_songs`,
        { signal: new AbortController().signal },
      );
      if (!response.ok) continue;
      const data = await response.json();
      return jsonResponse(data);
    } catch (error) {
      continue;
    }
  }

  // Try Invidious instances
  for (const instance of INVIDIOUS_INSTANCES) {
    try {
      const response = await fetch(
        `${instance}/api/v1/search?q=${encodeURIComponent(query)}&type=video`,
        { signal: new AbortController().signal },
      );
      if (!response.ok) continue;
      const data = await response.json();
      // Convert Invidious search to Piped-like format
      const converted = {
        items: (data.items || []).map((item) => ({
          id: item.videoId || item.id,
          title: item.title || '',
          author: item.author || item.uploaderName || '',
          thumbnail: item.thumbnail || '',
          duration: Number(item.lengthSeconds || item.duration || 0),
          viewCount: Number(item.viewCount || item.views || 0),
          published: item.published || '',
        })),
      };
      return jsonResponse(converted);
    } catch (error) {
      continue;
    }
  }

  return jsonResponse(
    { error: 'Search failed: all sources unavailable' },
    { status: 502 },
  );
}
