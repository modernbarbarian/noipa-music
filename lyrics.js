'use strict';

/* ============================================================
   Поиск и разбор текстов песен (LRC / обычный текст).
   Модуль не зависит от DOM: его можно тестировать в Node.
   ============================================================ */

(function initNoipaLyrics(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NoipaLyrics = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createNoipaLyrics() {
  const DEFAULT_SOURCES = ['lrclib', 'netease'];
  const SOURCE_LABELS = {
    lrclib: 'LRCLIB',
    netease: 'NetEase Cloud Music',
  };
  const SOURCE_SHORT_LABELS = {
    lrclib: 'LRCLIB',
    netease: 'NetEase',
  };
  const GENERIC_ARTISTS = new Set([
    'аудио',
    'audio',
    'без исполнителя',
    'unknown',
    'unknown artist',
    'youtube music',
    'медиатека',
  ]);
  const CREDIT_RE = /^(?:(?:作词|作詞|作曲|编曲|編曲|制作人|製作人|监制|監製|混音|母带|錄音|录音)\s*[:：]|(?:lyrics?\s+by|written\s+by|composed\s+by|music\s+by|produced\s+by|arranged\s+by|mix(?:ed)?\s+by|master(?:ed)?\s+by|engineer(?:ed)?\s+by)\b)/i;
  const LYRICS_TIMEOUT_MS = 15000;

  function normalizeWhitespace(value) {
    return String(value == null ? '' : value)
      .replace(/\u00a0/g, ' ')
      .replace(/\r\n?/g, '\n');
  }

  function normalizeForMatch(value) {
    return normalizeWhitespace(value)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  function tokens(value) {
    const normalized = normalizeForMatch(value);
    return normalized ? normalized.split(/\s+/).filter(Boolean) : [];
  }

  function isGenericArtist(value) {
    const normalized = normalizeForMatch(value);
    return !normalized || GENERIC_ARTISTS.has(normalized);
  }

  function cleanTitle(value) {
    let text = normalizeWhitespace(value).trim();
    text = text.replace(/\.(mp3|m4a|aac|wav|flac|ogg|opus|aiff?|caf|m4b)$/i, '');
    text = text.replace(/\s*[\(\[][^\)\]]*(official\s*(video|audio)?|lyrics?|video|клип|премьера|audio|remaster(ed)?|hd|4k)[^\)\]]*[\)\]]/gi, '');
    text = text.replace(/\s+-\s+(official\s*(video|audio)?|lyrics?|video|клип|audio|remaster(ed)?)\s*$/i, '');
    return text.replace(/\s+/g, ' ').trim() || normalizeWhitespace(value).trim();
  }

  function cleanArtist(value) {
    const text = normalizeWhitespace(value).trim();
    return isGenericArtist(text) ? '' : text;
  }

  function buildQueries(track) {
    const source = track && typeof track === 'object' ? track : {};
    const rawTitle = normalizeWhitespace(source.title || source.name || '').trim();
    let title = cleanTitle(rawTitle);
    let artist = cleanArtist(source.artist);

    if (!artist) {
      const split = rawTitle.match(/^(.+?)\s+-\s+(.+)$/);
      if (split) {
        artist = cleanArtist(split[1]);
        title = cleanTitle(split[2]);
      }
    }

    const duration = Number(source.duration);
    const base = {
      title,
      artist,
      duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    };

    const queries = [];
    const seen = new Set();
    const add = (query) => {
      const key = normalizeForMatch(`${query.title}|${query.artist}|${query.q}`);
      if (!query.title || seen.has(key)) return;
      seen.add(key);
      queries.push(query);
    };

    add({ ...base, q: [title, artist].filter(Boolean).join(' ') });
    add({ ...base, q: title, searchArtist: '' });
    return queries;
  }

  function normalizeSources(sources) {
    const list = Array.isArray(sources)
      ? sources
      : (typeof sources === 'string' ? sources.split(',') : []);
    const result = [];
    list.forEach((item) => {
      const id = String(item || '').trim().toLowerCase();
      if (DEFAULT_SOURCES.includes(id) && !result.includes(id)) result.push(id);
    });
    return result.length ? result : DEFAULT_SOURCES.slice();
  }

  function sourceLabel(source, short = false) {
    return (short ? SOURCE_SHORT_LABELS : SOURCE_LABELS)[source] || source || '';
  }

  function scoreText(queryValue, candidateValue) {
    const q = normalizeForMatch(queryValue);
    const c = normalizeForMatch(candidateValue);
    if (!q || !c) return 0;
    if (q === c) return 1;
    if (q.length >= 3 && c.length >= 3 && (q.includes(c) || c.includes(q))) {
      const ratio = Math.min(q.length, c.length) / Math.max(q.length, c.length);
      if (ratio >= 0.8) return 0.92;
      return 0.45 + ratio * 0.35;
    }
    const qTokens = q.split(/\s+/);
    const cTokens = c.split(/\s+/);
    let matched = 0;
    qTokens.forEach((qt) => {
      if (cTokens.some((ct) => ct === qt || (qt.length >= 4 && ct.length >= 4 && (ct.startsWith(qt) || qt.startsWith(ct))))) {
        matched += 1;
      }
    });
    if (!matched) return 0;
    const recall = matched / qTokens.length;
    const precision = matched / cTokens.length;
    return recall * 0.7 + precision * 0.3;
  }

  function scoreDuration(queryDuration, candidateDuration) {
    const a = Number(queryDuration);
    const b = Number(candidateDuration);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return 0.5;
    const diff = Math.abs(a - b);
    if (diff <= 3) return 1;
    if (diff <= 10) return 0.8;
    if (diff <= 25) return 0.5;
    if (diff <= 60) return 0.2;
    return 0;
  }

  function hasLyrics(candidate) {
    return Boolean(candidate && (
      (typeof candidate.syncedLyrics === 'string' && candidate.syncedLyrics.trim())
      || (typeof candidate.plainLyrics === 'string' && candidate.plainLyrics.trim())
      || candidate.instrumental === true
    ));
  }

  function candidateDuration(candidate) {
    const raw = Number(candidate && (candidate.duration != null ? candidate.duration : candidate.durationMs));
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return raw > 10000 ? Math.round(raw / 1000) : raw;
  }

  function scoreCandidate(candidate, query) {
    if (!candidate || typeof candidate !== 'object') return null;
    const titleScore = scoreText(query.title, candidate.title || candidate.trackName || '');
    const queryArtist = cleanArtist(query.artist);
    const candidateArtist = candidate.artist || candidate.artistName || '';
    const artistScore = queryArtist
      ? scoreText(queryArtist, candidateArtist)
      : 0.75;
    const durationScore = scoreDuration(query.duration, candidateDuration(candidate));
    const synced = Boolean(candidate.syncedLyrics && String(candidate.syncedLyrics).trim());
    const score = titleScore * 0.52
      + artistScore * 0.28
      + durationScore * 0.14
      + (synced ? 0.18 : 0)
      + (hasLyrics(candidate) ? 0.04 : 0);
    return {
      score,
      titleScore,
      artistScore,
      durationScore,
      synced,
      acceptable: titleScore >= 0.7 && (!queryArtist || artistScore >= 0.42 || durationScore >= 0.8),
    };
  }

  function pickBestCandidate(candidates, query) {
    let best = null;
    let bestScore = -1;
    (Array.isArray(candidates) ? candidates : []).forEach((candidate) => {
      const scored = scoreCandidate(candidate, query);
      if (!scored || !scored.acceptable || !hasLyrics(candidate)) return;
      if (scored.score > bestScore) {
        best = { candidate, scored };
        bestScore = scored.score;
      }
    });
    return best;
  }

  function parseTimestampParts(minutes, seconds, fraction) {
    const min = Number(minutes) || 0;
    const sec = Number(seconds) || 0;
    let ms = 0;
    if (fraction) {
      const digits = String(fraction);
      ms = Number(digits.padEnd(3, '0').slice(0, 3));
    }
    return min * 60 + sec + ms / 1000;
  }

  function isCreditLine(text) {
    return CREDIT_RE.test(String(text || '').trim());
  }

  function parseLrc(raw) {
    const text = normalizeWhitespace(raw);
    const lines = [];
    const timeTag = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    text.split('\n').forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      const times = [];
      let match;
      timeTag.lastIndex = 0;
      while ((match = timeTag.exec(line)) !== null) {
        times.push(parseTimestampParts(match[1], match[2], match[3]));
      }
      if (!times.length) return;
      let lyric = line.replace(timeTag, '').replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').trim();
      lyric = lyric.replace(/\s+/g, ' ').trim();
      if (!lyric || isCreditLine(lyric)) return;
      times.forEach((time) => {
        lines.push({ time: Math.round(time * 1000) / 1000, text: lyric });
      });
    });
    lines.sort((a, b) => a.time - b.time);
    const seen = new Set();
    return lines.filter((line) => {
      const key = `${line.time}|${normalizeForMatch(line.text)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function parsePlainLyrics(raw) {
    return normalizeWhitespace(raw)
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !isCreditLine(line))
      .map((text) => ({ time: null, text }));
  }

  function normalizeCandidate(candidate, source) {
    if (!candidate || typeof candidate !== 'object') return null;
    const syncedLyrics = typeof candidate.syncedLyrics === 'string' ? candidate.syncedLyrics : '';
    const plainLyrics = typeof candidate.plainLyrics === 'string' ? candidate.plainLyrics : '';
    return {
      source: String(candidate.source || source || '').toLowerCase(),
      id: candidate.id != null ? String(candidate.id) : '',
      title: String(candidate.title || candidate.trackName || candidate.name || '').trim(),
      artist: String(candidate.artist || candidate.artistName || '').trim(),
      album: String(candidate.album || candidate.albumName || '').trim(),
      duration: candidateDuration(candidate),
      syncedLyrics,
      plainLyrics,
      instrumental: candidate.instrumental === true,
    };
  }

  function parseCandidateLyrics(candidate, query) {
    let lines = [];
    if (candidate.syncedLyrics) lines = parseLrc(candidate.syncedLyrics);
    const synced = lines.length > 0;
    if (!synced && candidate.plainLyrics) lines = parsePlainLyrics(candidate.plainLyrics);
    if (!lines.length && !candidate.instrumental) lines = [];
    return {
      source: candidate.source,
      sourceLabel: sourceLabel(candidate.source, true),
      trackTitle: candidate.title,
      artist: candidate.artist,
      album: candidate.album,
      duration: candidate.duration,
      synced,
      instrumental: Boolean(candidate.instrumental && !lines.length),
      lines,
    };
  }

  function createAbortHandle(parentSignal, timeoutMs) {
    const controller = new AbortController();
    let timedOut = false;
    const onParentAbort = () => controller.abort();
    if (parentSignal) {
      if (parentSignal.aborted) controller.abort();
      else parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    return {
      signal: controller.signal,
      didTimeout: () => timedOut,
      cleanup: () => {
        clearTimeout(timer);
        if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort);
      },
    };
  }

  async function fetchSourceCandidates(source, query, options) {
    const workerBase = String(options.workerBase || '').replace(/\/+$/, '');
    if (!workerBase) throw new Error('lyrics_worker_missing');
    const params = new URLSearchParams();
    params.set('source', source);
    if (query.title) params.set('track_name', query.title);
    const artistParam = query.searchArtist !== undefined ? query.searchArtist : query.artist;
    if (artistParam) params.set('artist_name', artistParam);
    if (query.q) params.set('q', query.q);
    if (query.duration) params.set('duration', String(Math.round(query.duration)));
    const url = `${workerBase}/lyrics?${params.toString()}`;
    const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (!fetchImpl) throw new Error('fetch_unavailable');
    const abort = createAbortHandle(options.signal, options.timeoutMs || LYRICS_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        signal: abort.signal,
      });
      if (!response || !response.ok) throw new Error(`lyrics_http_${response ? response.status : 0}`);
      const data = await response.json();
      const list = Array.isArray(data && data.candidates) ? data.candidates : [];
      return list.map((item) => normalizeCandidate(item, source)).filter(Boolean);
    } catch (error) {
      if (abort.didTimeout()) {
        const timeoutError = new Error('lyrics_timeout');
        timeoutError.code = 'LYRICS_TIMEOUT';
        throw timeoutError;
      }
      throw error;
    } finally {
      abort.cleanup();
    }
  }

  async function fetchLyrics(track, options = {}) {
    const enabledSources = normalizeSources(options.sources);
    const queries = buildQueries(track);
    const allCandidates = [];
    let successfulRequests = 0;
    let lastError = null;

    for (const query of queries) {
      const settled = await Promise.allSettled(enabledSources.map(async (source) => ({
        source,
        candidates: await fetchSourceCandidates(source, query, options),
      })));
      let thisRoundCandidates = 0;
      settled.forEach((outcome) => {
        if (outcome.status === 'fulfilled') {
          successfulRequests += 1;
          const list = outcome.value.candidates || [];
          thisRoundCandidates += list.length;
          list.forEach((candidate) => allCandidates.push({ ...candidate, source: outcome.value.source }));
        } else {
          lastError = outcome.reason || lastError;
        }
      });
      if (!thisRoundCandidates && !allCandidates.length) {
        // Следующий вариант запроса может помочь, если первый не дал кандидатов.
      }
      const best = pickBestCandidate(allCandidates, query);
      if (best) {
        const result = parseCandidateLyrics(best.candidate, query);
        if (result.lines.length || result.instrumental) return result;
        // Кандидат помечен как инструментальный или пустой — продолжаем поиск.
      }
    }

    if (!successfulRequests && lastError) {
      const error = new Error(lastError.message || 'lyrics_unavailable');
      error.cause = lastError;
      throw error;
    }
    return null;
  }

  return {
    DEFAULT_SOURCES,
    SOURCE_LABELS,
    SOURCE_SHORT_LABELS,
    normalizeForMatch,
    normalizeSources,
    sourceLabel,
    cleanTitle,
    cleanArtist,
    buildQueries,
    scoreText,
    scoreCandidate,
    pickBestCandidate,
    parseLrc,
    parsePlainLyrics,
    fetchLyrics,
    LYRICS_TIMEOUT_MS,
  };
});
