'use strict';

/* HitmoX recommendation source module (feature 030).
   UMD: registers into NoipaRecSourceRegistry when loaded in browser,
   exports via module.exports in Node. fetch is injected by the
   orchestrator — the module itself has no app.js dependencies. */

(function (root, factory) {
  const mod = factory({});
  if (typeof module === 'object' && module && module.exports) {
    module.exports = mod;
  }
  if (root && typeof root === 'object') {
    root.NoipaRecSource__hitmox = mod;
    const reg = root.NoipaRecSourceRegistry;
    if (reg && typeof reg.registerSource === 'function') reg.registerSource(mod);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function createHitmoxSource() {
  const SOURCE_ID = 'hitmox';
  const SOURCE_LABEL = 'HitmoX';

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
    const title = safeText(raw.title, 200);
    if (!title) return null;
    const playUrl = safeUrl(raw.playUrl || raw.audioUrl || raw.streamUrl, 2048);
    const downloadUrl = safeUrl(raw.downloadUrl, 2048);
    if (!playUrl && !downloadUrl) return null;

    const artist = safeText(raw.artist || raw.artistName, 200) || SOURCE_LABEL;
    const sourceId = safeText(raw.sourceId || raw.hitmoTrackId || raw.id, 120)
      || `${SOURCE_ID}-${index}`;
    const qualityKbps = Math.round(clampNum(
      raw.qualityKbps != null ? raw.qualityKbps : (raw.quality != null ? raw.quality : raw.bitrate),
      0, 2000, 0,
    ));
    const durationSec = Math.round(clampNum(raw.durationSec != null ? raw.durationSec : raw.duration, 0, 86400, 0));

    return {
      id: `hitmox-${sourceId}`,
      title,
      artist,
      durationSec,
      imageUrl: safeUrl(raw.image || raw.thumbnail || raw.imageUrl, 2048),
      audioUrl: playUrl,
      downloadUrl,
      quality: qualityKbps > 0 ? String(qualityKbps) : '',
      sourceId: SOURCE_ID,
      sourceLabel: SOURCE_LABEL,
      canStream: Boolean(playUrl),
      canDownload: Boolean(downloadUrl),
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

    const artistSeeds = Array.isArray(seeds && seeds.artists)
      ? seeds.artists.map((a) => safeText(a, 120)).filter(Boolean).slice(0, 5)
      : [];
    const keywordSeeds = Array.isArray(seeds && seeds.keywords)
      ? seeds.keywords.map((k) => safeText(k, 120)).filter(Boolean).slice(0, 3)
      : [];

    // Build the ordered query list: artists first, then keywords.
    // If neither exists → one generic trending query.
    const queries = [];
    if (!artistSeeds.length && !keywordSeeds.length) {
      queries.push('top hits');
    } else {
      for (const artist of artistSeeds) queries.push(artist);
      for (const kw of keywordSeeds) {
        if (!queries.includes(kw)) queries.push(kw);
      }
    }

    const results = [];
    let anySuccess = false;
    const seenKeys = new Set();

    for (const query of queries) {
      if (results.length >= limit) break;
      if (signal && signal.aborted) break;

      const url = `/hitmo-search?q=${encodeURIComponent(query)}&source=${SOURCE_ID}&page=1`;
      let res;
      try {
        res = await fetchFn(url, {
          headers: { Accept: 'application/json' },
          credentials: 'omit',
          signal: signal || undefined,
        });
      } catch (error) {
        if (error && error.name === 'AbortError') break;
        continue; // transient failure — skip this query
      }

      if (!res || !res.ok) continue;

      let data;
      try {
        data = await res.json();
      } catch (_) {
        continue;
      }

      const rawItems = Array.isArray(data && data.tracks) ? data.tracks : [];
      if (!rawItems.length) continue;
      anySuccess = true;

      for (const raw of rawItems) {
        if (results.length >= limit) break;
        const item = normalizeItem(raw, results.length);
        if (!item) continue;
        const key = `${item.artist.toLowerCase().trim()}\u0000${item.title.toLowerCase().trim()}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        results.push(item);
      }
    }

    if (!results.length) {
      if (anySuccess) {
        // Fetched fine but no matching items — still ok
        return { items: [], meta: { ok: true } };
      }
      return { items: [], meta: { ok: false, error: 'hitmox_failed' } };
    }

    return { items: results, meta: { ok: true } };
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
