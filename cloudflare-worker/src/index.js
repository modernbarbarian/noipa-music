// Cloudflare Worker: Noipa Music Audio Proxy
// Прокси-сервер для YouTube аудио (Piped API + Invidious).
// Проксирует метаданные и фактические аудиопотоки через Cloudflare,
// чтобы обойти блокировку прямых запросов к googlevideo.com из браузера.

const YANDEX_API_BASE = 'https://api.music.yandex.net';
const YANDEX_REQUEST_TIMEOUT_MS = 20000;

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
    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // Health check
    if (path === '/' || path === '') {
      return jsonResponse({
        ok: true,
        service: 'noipa-audio-proxy',
        pipedMirrors: PIPED_MIRRORS.length,
        invidiousInstances: INVIDIOUS_INSTANCES.length,
      });
    }

    // Яндекс Музыка: GET /yandex/me — профиль пользователя
    if (path === '/yandex/me') {
      return handleYandexRequestWithToken(request, '/me');
    }

    // Яндекс Музыка: GET /yandex/playlists — плейлисты пользователя
    if (path === '/yandex/playlists') {
      return handleYandexRequestWithToken(request, '/playlists');
    }

    // Яндекс Музыка: GET /yandex/playlists/:kind/:id/tracks — треки плейлиста
    const yandexTracksMatch = path.match(/^\/yandex\/playlists\/([^\/]+)\/([^\/]+)\/tracks$/);
    if (yandexTracksMatch) {
      const kind = decodeURIComponent(yandexTracksMatch[1]);
      const id = decodeURIComponent(yandexTracksMatch[2]);
      return handleYandexRequestWithToken(request, `/playlists/${kind}/${id}/tracks`);
    }

    // Яндекс Музыка: GET /yandex/tracks/:id/download-info — ссылка на скачивание
    const yandexDownloadMatch = path.match(/^\/yandex\/tracks\/([^\/]+)\/download-info$/);
    if (yandexDownloadMatch) {
      const trackId = decodeURIComponent(yandexDownloadMatch[1]);
      return handleYandexRequestWithToken(request, `/tracks/${trackId}/download-info`);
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

// ---------- Яндекс Музыка: прокси к api.music.yandex.net ----------

function getYandexToken(request) {
  const token = request.headers.get('X-Yandex-Token');
  if (!token) return null;
  return `OAuth ${token}`;
}

async function handleYandexRequestWithToken(request, apiPath) {
  const authHeader = getYandexToken(request);
  if (!authHeader) {
    return jsonResponse({ error: 'X-Yandex-Token header required' }, { status: 401 });
  }

  const separator = apiPath.includes('?') ? '&' : '?';
  const targetUrl = `${YANDEX_API_BASE}${apiPath}${separator}via=android_app&client=android`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), YANDEX_REQUEST_TIMEOUT_MS);

    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        Authorization: authHeader,
        'Accept': 'application/json',
        'Accept-Language': 'ru-RU,ru;q=0.9,en-US,en;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Mobile; rv:120.0) Gecko/120.0 Firefox/120.0',
      },
    });

    clearTimeout(timeout);

    if (!response.ok) {
      return jsonResponse(
        { error: `Яндекс API returned ${response.status}` },
        { status: response.status },
      );
    }

    const data = await response.json();
    return jsonResponse(data);
  } catch (error) {
    return jsonResponse(
      { error: `Яндекс прокси ошибка: ${error.message || 'unknown'}` },
      { status: 502 },
    );
  }
}
