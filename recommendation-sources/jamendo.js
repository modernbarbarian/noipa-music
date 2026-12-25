'use strict';

/* Jamendo recommendation source module (feature 030).
   UMD: registers into NoipaRecSourceRegistry when loaded in browser,
   exports via module.exports in Node. Pure fetch-based — no DOM. */

(function (root, factory) {
  const mod = factory({});
  if (typeof module === 'object' && module && module.exports) {
    module.exports = mod;
  }
  if (root && typeof root === 'object') {
    root.NoipaRecSource__jamendo = mod;
    const reg = root.NoipaRecSourceRegistry;
    if (reg && typeof reg.registerSource === 'function') reg.registerSource(mod);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function createJamendoSource() {
  const SOURCE_ID = 'jamendo';
  const SOURCE_LABEL = 'Jamendo';
  const API_BASE = 'https://www.jamendo.com/api/extended.php';

  function safeText(value, maxLength) {
    const max = maxLength || 200;
    if (typeof value === 'string') {
      const cleaned = value.replace(/\s+/g, ' ').trim();
      return cleaned ? cleaned.slice(0, max) : '';
    }
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return '';
  }

  function safeUrl(value, maxLength) {
    const max = maxLength || 2048;
    const text = String(value == null ? '' : value);
    if (!text || text.length > max) return '';
    if (/[\u0000-\u001f\u007f\s]/.test(text)) return '';
    return /^https?:\/\/[^/\s]+/i.test(text) ? text : '';
  }

  function clampNum(value, min, max, fallback) {
    const fb = fallback === undefined ? 0 : fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fb;
    return Math.min(max, Math.max(min, n));
  }

  function normalizeItem(raw, index) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const title = safeText(raw['ns:name'] || raw.name, 200);
    if (!title) return null;
    const artist = safeText(raw['ns:artist'] || raw.artistName || raw.artist, 200) || 'Jamendo';
    const audioUrl = safeUrl(raw['ns:audiostream'] || raw.audioStream, 2048);
    if (!audioUrl) return null;

    const trackId = safeText(raw.id, 120) || String(index);
    const durationSec = Math.round(clampNum(raw['ns:duration'] != null ? raw['ns:duration'] : raw.duration, 0, 86400, 0));
    const qualityKbps = Math.round(clampNum(raw['ns:bitrate'] != null ? raw['ns:bitrate'] : raw.bitrate, 0, 2000, 0));

    return {
      id: `jamendo-${trackId}`,
      title,
      artist,
      durationSec,
      imageUrl: safeUrl(raw['ns:cover'] || raw.cover, 2048),
      audioUrl,
      downloadUrl: audioUrl, // full MP3 for CC-licensed tracks
      quality: qualityKbps > 0 ? String(qualityKbps) : '',
      sourceId: SOURCE_ID,
      sourceLabel: SOURCE_LABEL,
      canStream: true,
      canDownload: true,
      genre: safeText(raw['ns:mood'] || raw.mood, 120),
      tags: [],
    };
  }

  /**
   * @param {{artists: string[], keywords: string[], limit: number}} seeds
   * @param {{fetch: Function, signal: AbortSignal|null, timeoutMs: number}} opts
   * @returns {Promise<{items: Array, meta: {ok: boolean, error?: string}}>}
   */
  async function fetchRecommendations(seeds, opts) {
    const options = opts || {};
    const fetchFn = typeof options.fetch === 'function' ? options.fetch : (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
    if (!fetchFn) {
      return { items: [], meta: { ok: false, error: 'no_fetch' } };
    }

    const signal = options.signal || null;
    const limit = clampNum(seeds && seeds.limit, 1, 50, 12);

    const params = new URLSearchParams();
    params.set('client_id', '0');
    params.set('format', 'json');
    params.set('limit', String(limit));
    params.set('offset', '0');

    const firstArtist = Array.isArray(seeds && seeds.artists)
      ? safeText(seeds.artists[0], 120)
      : '';
    const firstKeyword = Array.isArray(seeds && seeds.keywords)
      ? safeText(seeds.keywords[0], 120)
      : '';

    if (firstArtist) {
      params.set('artist_name', firstArtist);
    } else if (firstKeyword) {
      params.set('keyword', firstKeyword);
    } else {
      // No seeds — generic popular fallback
      params.set('genre', 'Pop');
    }

    const url = `${API_BASE}?${params.toString()}`;

    let res;
    try {
      res = await fetchFn(url, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        signal: signal || undefined,
      });
    } catch (error) {
      if (error && error.name === 'AbortError') {
        return { items: [], meta: { ok: false, error: 'timeout' } };
      }
      return { items: [], meta: { ok: false, error: 'jamendo_failed' } };
    }

    if (!res || !res.ok) {
      return { items: [], meta: { ok: false, error: `jamendo_http_${res ? res.status : 'unknown'}` } };
    }

    let data;
    try {
      data = await res.json();
    } catch (_) {
      return { items: [], meta: { ok: false, error: 'jamendo_parse_failed' } };
    }

    if (!data || !Array.isArray(data.data)) {
      return { items: [], meta: { ok: false, error: 'jamendo_invalid_response' } };
    }

    const items = [];
    const seenKeys = new Set();
    for (const raw of data.data) {
      if (items.length >= limit) break;
      const item = normalizeItem(raw, items.length);
      if (!item) continue;
      const key = `${item.artist.toLowerCase().trim()}\u0000${item.title.toLowerCase().trim()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      items.push(item);
    }

    if (!items.length) {
      return { items: [], meta: { ok: false, error: 'jamendo_empty' } };
    }

    return { items, meta: { ok: true } };
  }

  return Object.freeze({
    id: SOURCE_ID,
    label: SOURCE_LABEL,
    canStream: true,
    canDownload: true,
    maxResults: 12,
    fetchRecommendations,
  });
}));
