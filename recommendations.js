'use strict';

/* ============================================================
   «Рекомендации» на главной: чистая логика без DOM и сети.
   Модуль строит запросы из локальной медиатеки, объединяет
   ответы HitmoX, ранжирует треки, собирает полки и кэш.
   ============================================================ */

(function initRecommendations(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.NoipaRecommendations = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function createRecommendations() {
  const VERSION = '1.0.0';
  const FEED_VERSION = 1;
  const CACHE_KEY = 'noipa.homeRecommendations.v1';
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const MAX_SEED_QUERIES = 6;
  const MAX_CONCURRENCY = 2;
  const MAX_SHELF_TRACKS = 12;
  const MAX_MIXED_ARTIST_REPEAT = 2;
  const RECENT_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;
  const RECENT_WEIGHT = 1.25;
  const FUTURE_CACHE_TOLERANCE_MS = 5 * 60 * 1000;
  const MAX_ARTIST_SEEDS = 4;
  const MAX_KEYWORD_SEEDS = 2;
  const MAX_PROFILE_KEYWORDS = 4;

  const STOPWORDS = new Set([
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'are', 'was',
    'were', 'have', 'has', 'had', 'not', 'but', 'all', 'can', 'will', 'one', 'two',
    'my', 'our', 'his', 'her', 'its', 'they', 'them', 'into', 'out', 'about', 'like',
    'just', 'song', 'songs', 'music', 'remix', 'version', 'live', 'edit', 'radio',
    'extended', 'original', 'acoustic', 'instrumental', 'demo', 'remaster', 'remastered',
    'mono', 'stereo', 'feat', 'ft', 'prod', 'slowed', 'sped', 'bass', 'cover', 'mix',
    'и', 'в', 'во', 'на', 'с', 'со', 'по', 'для', 'не', 'что', 'как', 'это', 'ты', 'я',
    'он', 'она', 'они', 'мы', 'вы', 'а', 'но', 'или', 'да', 'нет', 'мой', 'моя', 'мои',
    'твой', 'твоя', 'твои', 'наш', 'наша', 'ваши', 'его', 'ее', 'их', 'от', 'до', 'из',
    'у', 'о', 'об', 'про', 'при', 'за', 'под', 'над', 'без', 'же', 'бы', 'ли', 'то',
    'все', 'так', 'там', 'тут', 'вот', 'уже', 'еще', 'только', 'очень', 'самый', 'самая',
    'этот', 'эта', 'эти', 'тот', 'та', 'те', 'песня', 'песни', 'музыка', 'ремикс', 'версия',
    'лайв', 'радио', 'ремастер', 'демо', 'кавер', 'микс', 'акустика', 'инструментал',
  ]);

  const GENERIC_ARTISTS = new Set([
    'hitmo', 'hitmox', 'unknown', 'unknown artist', 'audio', 'аудио', 'неизвестен',
    'неизвестно', 'неизвестный', 'неизвестный исполнитель',
  ]);

  const QUALIFIER_RE = /(?:remix|rmx|mix|live|version|edit|radio|extended|original|acoustic|instrumental|demo|mono|stereo|remaster(?:ed)?|sped\s*up|slowed|nightcore|bass\s*boost(?:ed)?|cover|feat\.?|ft\.?|with|prod\.?|ремикс|версия|лайв|концерт(?:ный)?|радио|акустик(?:а|ая|ий|версия)?|инструментал(?:ьная\s+версия)?|ремастер|демо|кавер|ускоренная|замедленная)/i;
  const BRACKET_RE = /\s*[\(\[\{]([^\)\]\}]*)[\)\]\}]/g;

  function cleanText(value, maxLength = 200) {
    return String(value == null ? '' : value)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLength);
  }

  function metadataText(value, maxLength = 200) {
    if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return '';
    return cleanText(value, maxLength);
  }

  function norm(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripVersionTitle(value) {
    let text = cleanText(value, 300);
    if (!text) return '';
    let previous = '';
    while (previous !== text) {
      previous = text;
      text = text.replace(BRACKET_RE, (match, inside) => (
        QUALIFIER_RE.test(String(inside || '')) ? ' ' : match
      ));
      const dash = text.match(/^(.*?)\s*[-–—]\s*([^-–—]+)$/);
      if (dash && QUALIFIER_RE.test(dash[2])) text = dash[1];
      text = text.replace(/\s+/g, ' ').trim();
    }
    return text || cleanText(value, 300);
  }

  function baseTitleKey(value) {
    return norm(stripVersionTitle(value));
  }

  function artistIdentityPart(value) {
    const key = norm(value);
    return GENERIC_ARTISTS.has(key) ? '' : key;
  }

  function identityKey(artist, title) {
    return `${artistIdentityPart(artist)}:::${baseTitleKey(title)}`;
  }

  function finiteNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function clampNumber(value, min, max, fallback = 0) {
    const number = finiteNumber(value, fallback);
    return Math.min(max, Math.max(min, number));
  }

  function cleanScalar(value, maxLength = 120) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    return cleanText(value, maxLength);
  }

  function safeHttpUrl(value, maxLength = 2048) {
    const text = String(value == null ? '' : value);
    if (!text || text.length > maxLength) return '';
    if (/[\u0000-\u001f\u007f\s]/.test(text)) return '';
    return /^https?:\/\/[^/\s]+/i.test(text) ? text : '';
  }

  function safeImageUrl(value, maxLength = 2048) {
    return safeHttpUrl(value, maxLength);
  }

  function clampNow(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : Date.now();
  }

  function compareKeys(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  }

  function isRecentTimestamp(addedAt, now) {
    if (!Number.isFinite(addedAt) || addedAt <= 0) return false;
    if (addedAt > now + FUTURE_CACHE_TOLERANCE_MS) return false;
    return now - addedAt <= RECENT_WINDOW_MS;
  }

  function titleTokens(title) {
    return baseTitleKey(title)
      .split(' ')
      .filter((token) => token.length >= 3 && !/^\d+$/.test(token) && !STOPWORDS.has(token));
  }

  /**
   * Строит профиль вкусов из локальной медиатеки.
   * @param {Array<object>} tracks
   * @param {{now?: number}} [options]
   */
  function buildLibraryProfile(tracks, options = {}) {
    const now = clampNow(options && options.now);
    const artists = new Map();
    const keywords = new Map();
    let libraryCount = 0;

    for (const track of Array.isArray(tracks) ? tracks : []) {
      if (!track || typeof track !== 'object') continue;
      const title = metadataText(track.title, 200);
      const artistName = metadataText(track.artist, 200);
      if (!title) continue;
      libraryCount += 1;
      const recency = isRecentTimestamp(Number(track.addedAt), now) ? RECENT_WEIGHT : 1;

      const artistKey = norm(artistName);
      if (artistKey && !GENERIC_ARTISTS.has(artistKey)) {
        let entry = artists.get(artistKey);
        if (!entry) {
          entry = { key: artistKey, names: new Map(), weight: 0, count: 0 };
          artists.set(artistKey, entry);
        }
        entry.weight += recency;
        entry.count += 1;
        const display = artistName;
        entry.names.set(display, (entry.names.get(display) || 0) + 1);
      }

      if (title) {
        const seenTokens = new Set();
        for (const token of titleTokens(title)) {
          if (seenTokens.has(token)) continue;
          seenTokens.add(token);
          let entry = keywords.get(token);
          if (!entry) {
            entry = { key: token, text: token, weight: 0, count: 0 };
            keywords.set(token, entry);
          }
          entry.weight += 1;
          entry.count += 1;
        }
      }
    }

    const artistList = Array.from(artists.values()).map((entry) => {
      let name = entry.key;
      let bestNameCount = -1;
      for (const [candidate, count] of entry.names.entries()) {
        if (count > bestNameCount || (count === bestNameCount && compareKeys(candidate, name) < 0)) {
          name = candidate;
          bestNameCount = count;
        }
      }
      return { key: entry.key, name, weight: entry.weight, count: entry.count };
    }).sort((a, b) => (
      b.weight - a.weight || b.count - a.count || compareKeys(a.key, b.key)
    ));

    const keywordList = Array.from(keywords.values()).sort((a, b) => (
      b.weight - a.weight || b.count - a.count || compareKeys(a.key, b.key)
    )).slice(0, MAX_PROFILE_KEYWORDS);

    return { libraryCount, artists: artistList, keywords: keywordList };
  }

  /**
   * Превращает профиль в ограниченный список поисковых запросов.
   */
  function buildSeedQueries(profile, maxQueries = MAX_SEED_QUERIES) {
    const limit = Math.round(clampNumber(maxQueries, 1, MAX_SEED_QUERIES, MAX_SEED_QUERIES));
    const artists = Array.isArray(profile && profile.artists) ? profile.artists : [];
    const keywords = Array.isArray(profile && profile.keywords) ? profile.keywords : [];
    const selected = [];
    const seen = new Set();

    const pushSeed = (type, entry) => {
      if (selected.length >= limit) return false;
      if (!entry || typeof entry !== 'object') return false;
      const raw = type === 'artist' ? entry.name : entry.text;
      const query = metadataText(raw, 120);
      const queryKey = norm(query);
      if (!query || !queryKey) return false;
      const keyPart = norm(metadataText(entry.key, 200)) || queryKey;
      if (type === 'keyword' && (queryKey.length < 3 || STOPWORDS.has(queryKey))) return false;
      const dedupe = `${type}:${keyPart}`;
      if (seen.has(dedupe)) return false;
      seen.add(dedupe);
      selected.push({
        key: `${type}:${keyPart}`,
        type,
        query,
        weight: finiteNumber(entry.weight, 0),
        shelfLabel: type === 'artist' ? cleanText(entry.name || query, 120) : query,
      });
      return true;
    };

    let artistCursor = 0;
    let keywordCursor = 0;
    let artistAdded = 0;
    let keywordAdded = 0;

    while (artistAdded < MAX_ARTIST_SEEDS && artistCursor < artists.length && selected.length < limit) {
      artistCursor += 1;
      if (pushSeed('artist', artists[artistCursor - 1])) artistAdded += 1;
    }
    while (keywordAdded < MAX_KEYWORD_SEEDS && keywordCursor < keywords.length && selected.length < limit) {
      keywordCursor += 1;
      if (pushSeed('keyword', keywords[keywordCursor - 1])) keywordAdded += 1;
    }
    while (selected.length < limit && artistCursor < artists.length) {
      artistCursor += 1;
      pushSeed('artist', artists[artistCursor - 1]);
    }
    while (selected.length < limit && keywordCursor < keywords.length) {
      keywordCursor += 1;
      pushSeed('keyword', keywords[keywordCursor - 1]);
    }

    return selected;
  }

  function createAbortError() {
    if (typeof DOMException === 'function') return new DOMException('Aborted', 'AbortError');
    const error = new Error('Aborted');
    error.name = 'AbortError';
    return error;
  }

  function errorMessage(error) {
    if (!error) return 'Unknown error';
    return cleanText(error.message || error, 240) || 'Unknown error';
  }

  /**
   * Выполняет запросы с ограничением параллельности и изоляцией сбоев.
   */
  function runSeedQueries(seedQueries, fetchPage, options = {}) {
    const seeds = (Array.isArray(seedQueries) ? seedQueries : []).slice(0, MAX_SEED_QUERIES);
    if (typeof fetchPage !== 'function') return Promise.reject(new TypeError('fetchPage must be a function'));
    const signal = options && options.signal ? options.signal : null;
    const requestedConcurrency = Math.round(clampNumber(
      options && options.concurrency != null ? options.concurrency : MAX_CONCURRENCY,
      1,
      MAX_CONCURRENCY,
      MAX_CONCURRENCY,
    ));
    const concurrency = Math.max(1, Math.min(MAX_CONCURRENCY, requestedConcurrency));

    if (signal && signal.aborted) return Promise.reject(createAbortError());
    if (!seeds.length) return Promise.resolve([]);

    return new Promise((resolve, reject) => {
      const results = new Array(seeds.length);
      let nextIndex = 0;
      let active = 0;
      let settled = false;

      const cleanup = () => {
        if (signal && typeof signal.removeEventListener === 'function') {
          signal.removeEventListener('abort', onAbort);
        }
      };

      function onAbort() {
        if (settled) return;
        settled = true;
        cleanup();
        reject(createAbortError());
      }

      if (signal && typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', onAbort, { once: true });
      }

      const finishIfDone = () => {
        if (settled) return;
        if (nextIndex >= seeds.length && active === 0) {
          settled = true;
          cleanup();
          resolve(results);
          return;
        }
        startMore();
      };

      const startMore = () => {
        if (settled) return;
        while (active < concurrency && nextIndex < seeds.length) {
          const position = nextIndex;
          const seed = seeds[position];
          nextIndex += 1;
          active += 1;

          Promise.resolve()
            .then(() => {
              if (settled) return undefined;
              if (signal && signal.aborted) {
                onAbort();
                return undefined;
              }
              return fetchPage(seed && seed.query, seed, signal);
            })
            .then((response) => {
              if (settled) return;
              if (signal && signal.aborted) {
                onAbort();
                return;
              }
              results[position] = {
                seed,
                ok: true,
                items: response && Array.isArray(response.items) ? response.items : [],
                hasMore: Boolean(response && response.hasMore),
              };
            })
            .catch((error) => {
              if (settled) return;
              if (signal && signal.aborted) {
                onAbort();
                return;
              }
              // Per-request AbortError (e.g. fetch timeout) is a failed query, not parent cancellation.
              results[position] = {
                seed,
                ok: false,
                items: [],
                hasMore: false,
                error: errorMessage(error),
              };
            })
            .then(() => {
              if (settled) return;
              active -= 1;
              finishIfDone();
            });
        }
      };

      finishIfDone();
    });
  }

  function cleanIdValue(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    return typeof value === 'string' ? cleanText(value, 120) : '';
  }

  function hasValidAudioUrl(track) {
    return Boolean(safeHttpUrl(track && track.playUrl) || safeHttpUrl(track && track.downloadUrl));
  }

  function fallbackTrackId(artist, title, sourceId, hitmoTrackId) {
    const stable = sourceId || hitmoTrackId;
    if (stable !== '' && stable != null) return `hitmo-${cleanText(stable, 80)}`;
    const raw = `${norm(artist)}:${baseTitleKey(title)}`;
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i += 1) {
      hash ^= raw.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `hitmo-${(hash >>> 0).toString(36)}`;
  }

  function normalizeCandidate(item, seed, index) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const title = metadataText(item.title, 200);
    if (!title) return null;

    const playUrl = safeHttpUrl(item.playUrl);
    const downloadUrl = safeHttpUrl(item.downloadUrl);
    if (!playUrl && !downloadUrl) return null;

    const artist = metadataText(item.artist, 200) || 'HitmoX';
    const sourceId = cleanIdValue(item.sourceId);
    const hitmoTrackId = cleanIdValue(item.hitmoTrackId);
    const fileId = cleanIdValue(item.fileId);
    const id = metadataText(item.id, 120) || fallbackTrackId(artist, title, sourceId, hitmoTrackId);
    const qualityKbps = Math.round(clampNumber(item.qualityKbps, 0, 2000, 0));
    const bitrate = Math.round(clampNumber(item.bitrate, 0, 2000, 0));
    const duration = Math.round(clampNumber(item.duration, 0, 86400, 0));
    const size = Math.round(clampNumber(item.size, 0, Number.MAX_SAFE_INTEGER, 0));
    const image = safeImageUrl(item.image);
    const thumbnail = safeImageUrl(item.thumbnail);
    const version = metadataText(item.version, 120);
    const downloadAvailable = Boolean(item.downloadAvailable);
    const score = scoreCandidate({
      qualityKbps,
      bitrate,
      duration,
      image: image || thumbnail,
      downloadAvailable,
    }, seed, index);

    const track = {
      id,
      source: 'HitmoX',
      sourceName: 'HitmoX',
      sourceId,
      hitmoTrackId,
      fileId,
      title,
      artist,
      version,
      duration,
      qualityKbps,
      bitrate,
      size,
      image,
      thumbnail,
      downloadUrl,
      playUrl,
      downloadAvailable,
      sourceUrl: safeHttpUrl(item.sourceUrl),
      artistSlug: metadataText(item.artistSlug, 120),
      artistUrl: safeHttpUrl(item.artistUrl),
      hitmoXSourceUrl: safeHttpUrl(item.hitmoXSourceUrl),
      score,
    };

    if (seed && typeof seed === 'object') {
      track.origin = {
        seedKey: metadataText(seed.key, 200),
        type: seed.type === 'keyword' ? 'keyword' : 'artist',
        query: metadataText(seed.query, 120),
        weight: finiteNumber(seed.weight, 0),
        index: Number.isInteger(index) ? index : 0,
      };
    }
    return track;
  }

  function scoreCandidate(track, seed, index) {
    const seedWeight = finiteNumber(seed && seed.weight, 0);
    const position = Number.isInteger(index) && index >= 0 ? index : 0;
    const quality = Math.max(finiteNumber(track.qualityKbps, 0), finiteNumber(track.bitrate, 0));
    return 100
      + Math.min(50, Math.max(0, seedWeight)) * 2
      + Math.max(0, 30 - Math.min(30, position)) * 0.5
      + Math.min(30, quality / 32)
      + (track.duration > 0 ? 2 : 0)
      + (track.image ? 4 : 0)
      + (track.downloadAvailable ? 3 : 0);
  }

  function normalizeShelfKind(value) {
    if (value === 'for-you' || value === 'artist' || value === 'keyword') return value;
    return '';
  }

  function keywordShelfMatches(track, keywordSeeds) {
    const haystack = norm(`${track.title} ${track.artist}`);
    return keywordSeeds.some((seed) => {
      const query = norm(seed && seed.query);
      if (!query) return false;
      return haystack.includes(query)
        || query.split(' ').every((token) => token && haystack.includes(token));
    });
  }

  function matchesArtistSeed(track, seed) {
    const query = norm(seed && seed.query);
    const artist = norm(track && track.artist);
    if (!query || !artist) return false;
    if (artist === query) return true;
    return query.length >= 3 && (artist.includes(query) || query.includes(artist));
  }

  function pickLimited(sortedTracks, limit, perArtistLimit = 0) {
    const picked = [];
    const counts = new Map();
    for (const track of sortedTracks) {
      if (picked.length >= limit) break;
      if (perArtistLimit > 0) {
        const artistKey = norm(track.artist) || 'unknown';
        const count = counts.get(artistKey) || 0;
        if (count >= perArtistLimit) continue;
        counts.set(artistKey, count + 1);
      }
      picked.push(track);
    }
    return picked;
  }

  /**
   * Собирает полки из результатов поисковых запросов.
   */
  function buildFeed(tracks, batches, options = {}) {
    const generatedAt = clampNow(options && options.now);
    const list = (Array.isArray(batches) ? batches : []).slice(0, MAX_SEED_QUERIES);
    const libraryKeys = new Set();
    for (const track of Array.isArray(tracks) ? tracks : []) {
      if (!track || typeof track !== 'object') continue;
      const title = metadataText(track.title, 200);
      if (!title) continue;
      libraryKeys.add(identityKey(metadataText(track.artist, 200), title));
    }

    const seedQueries = [];
    const successfulSeeds = [];
    const unique = new Map();
    let order = 0;
    let failedQueries = 0;

    for (const batch of list) {
      const seed = batch && batch.seed && typeof batch.seed === 'object' ? batch.seed : null;
      if (seed) {
        const type = seed.type === 'keyword' ? 'keyword' : 'artist';
        const query = metadataText(seed.query, 120);
        if (query) seedQueries.push({ type, query });
      }
      const ok = Boolean(batch && batch.ok);
      if (!ok) {
        failedQueries += 1;
        continue;
      }
      if (seed) successfulSeeds.push(seed);
      const items = Array.isArray(batch.items) ? batch.items : [];
      for (let index = 0; index < items.length; index += 1) {
        const candidate = normalizeCandidate(items[index], seed, index);
        if (!candidate) continue;
        const key = identityKey(candidate.artist, candidate.title);
        if (libraryKeys.has(key)) continue;
        const previous = unique.get(key);
        if (!previous || candidate.score > previous.track.score) {
          unique.set(key, { track: candidate, order: order++ });
        }
      }
    }

    const all = Array.from(unique.values())
      .sort((a, b) => b.track.score - a.track.score || a.order - b.order)
      .map((entry) => entry.track);

    const shelves = [];
    if (all.length) {
      const forYouTracks = pickLimited(all, MAX_SHELF_TRACKS, MAX_MIXED_ARTIST_REPEAT);
      if (forYouTracks.length) {
        shelves.push({
          id: 'for-you',
          kind: 'for-you',
          title: 'Для вас',
          titleEn: 'For you',
          seedKeys: [],
          tracks: forYouTracks,
        });
      }
    }

    const artistSeeds = successfulSeeds
      .filter((seed) => seed && seed.type === 'artist')
      .sort((a, b) => finiteNumber(b.weight, 0) - finiteNumber(a.weight, 0));
    const seenArtistKeys = new Set();
    let artistShelves = 0;
    for (const seed of artistSeeds) {
      if (artistShelves >= 2) break;
      const artistKey = norm(seed.key ? String(seed.key).replace(/^artist:/, '') : seed.query);
      if (!artistKey || seenArtistKeys.has(artistKey)) continue;
      const matching = all.filter((track) => matchesArtistSeed(track, seed));
      const artistTracks = pickLimited(matching, MAX_SHELF_TRACKS);
      if (!artistTracks.length) continue;
      seenArtistKeys.add(artistKey);
      artistShelves += 1;
      const name = metadataText(seed.shelfLabel, 120) || metadataText(seed.query, 120);
      shelves.push({
        id: `artist:${artistKey}`,
        kind: 'artist',
        title: `Потому что вы слушаете ${name}`,
        titleEn: `Because you listen to ${name}`,
        artist: name,
        seedKeys: [cleanText(seed.key, 200)],
        tracks: artistTracks,
      });
    }

    const keywordSeeds = successfulSeeds
      .filter((seed) => seed && seed.type === 'keyword');
    const matchedKeywordSeeds = keywordSeeds.filter((seed) => all.some((track) => keywordShelfMatches(track, [seed])));
    if (matchedKeywordSeeds.length) {
      const keywordTracks = pickLimited(
        all.filter((track) => keywordShelfMatches(track, matchedKeywordSeeds)),
        MAX_SHELF_TRACKS,
        MAX_MIXED_ARTIST_REPEAT,
      );
      if (keywordTracks.length) {
        shelves.push({
          id: 'keywords',
          kind: 'keyword',
          title: 'Больше в вашем стиле',
          titleEn: 'More in your style',
          seedKeys: matchedKeywordSeeds.map((seed) => cleanText(seed.key, 200)),
          tracks: keywordTracks,
        });
      }
    }

    return {
      version: FEED_VERSION,
      generatedAt,
      partial: failedQueries > 0 && shelves.length > 0,
      failedQueries,
      seedQueries: seedQueries.slice(0, MAX_SEED_QUERIES),
      shelves,
    };
  }

  function cloneOrigin(origin) {
    if (!origin || typeof origin !== 'object') return undefined;
    return {
      seedKey: metadataText(origin.seedKey, 200),
      type: origin.type === 'keyword' ? 'keyword' : 'artist',
      query: metadataText(origin.query, 120),
      weight: finiteNumber(origin.weight, 0),
      index: Number.isInteger(origin.index) ? origin.index : 0,
    };
  }

  function cloneTrack(track) {
    const normalized = normalizeCandidate(track, null, 0);
    if (!normalized) return null;
    if (track && Number.isFinite(Number(track.score))) normalized.score = Number(track.score);
    const origin = cloneOrigin(track && track.origin);
    if (origin) normalized.origin = origin;
    return normalized;
  }

  function cloneShelf(shelf) {
    if (!shelf || typeof shelf !== 'object') return null;
    const kind = normalizeShelfKind(shelf.kind);
    const id = metadataText(shelf.id, 200);
    const title = metadataText(shelf.title, 200);
    if (!kind || !id || !title) return null;
    const titleEn = metadataText(shelf.titleEn, 200) || title;
    const result = {
      id,
      kind,
      title,
      titleEn,
      seedKeys: (Array.isArray(shelf.seedKeys) ? shelf.seedKeys : [])
        .map((key) => metadataText(key, 200))
        .filter(Boolean)
        .slice(0, MAX_SEED_QUERIES),
      tracks: [],
    };
    if (kind === 'artist') {
      const artist = metadataText(shelf.artist, 200);
      if (artist) result.artist = artist;
    }
    return result;
  }

  /**
   * Глубокая копия ленты с исключением текущей медиатеки и дублей.
   */
  function filterFeed(feed, tracks) {
    if (!feed || typeof feed !== 'object' || feed.version !== FEED_VERSION) return null;
    if (!Number.isFinite(Number(feed.generatedAt))) return null;
    if (!Array.isArray(feed.shelves)) return null;

    const libraryKeys = new Set();
    for (const track of Array.isArray(tracks) ? tracks : []) {
      if (!track || typeof track !== 'object') continue;
      const title = metadataText(track.title, 200);
      if (!title) continue;
      libraryKeys.add(identityKey(metadataText(track.artist, 200), title));
    }

    const seenShelfIds = new Set();
    const shelves = [];
    const failedQueries = Math.max(0, Math.round(finiteNumber(feed.failedQueries, 0)));
    for (const rawShelf of feed.shelves) {
      const shelf = cloneShelf(rawShelf);
      if (!shelf || seenShelfIds.has(shelf.id)) continue;
      const seenTracks = new Set();
      const sourceTracks = Array.isArray(rawShelf.tracks) ? rawShelf.tracks : [];
      for (const rawTrack of sourceTracks) {
        if (shelf.tracks.length >= MAX_SHELF_TRACKS) break;
        const track = cloneTrack(rawTrack);
        if (!track) continue;
        const key = identityKey(track.artist, track.title);
        if (libraryKeys.has(key) || seenTracks.has(key)) continue;
        seenTracks.add(key);
        shelf.tracks.push(track);
      }
      if (!shelf.tracks.length) continue;
      seenShelfIds.add(shelf.id);
      shelves.push(shelf);
    }
    if (!shelves.length) return null;

    return {
      version: FEED_VERSION,
      generatedAt: Number(feed.generatedAt),
      partial: Boolean(feed.partial),
      failedQueries,
      seedQueries: (Array.isArray(feed.seedQueries) ? feed.seedQueries : [])
        .map((seed) => ({
          type: seed && seed.type === 'keyword' ? 'keyword' : 'artist',
          query: metadataText(seed && seed.query, 120),
        }))
        .filter((seed) => seed.query)
        .slice(0, MAX_SEED_QUERIES),
      shelves,
    };
  }

  function cloneForCache(feed) {
    const shelves = feed.shelves.map((shelf) => ({
      id: shelf.id,
      kind: shelf.kind,
      title: shelf.title,
      titleEn: shelf.titleEn,
      ...(shelf.artist ? { artist: shelf.artist } : {}),
      seedKeys: shelf.seedKeys.slice(),
      tracks: shelf.tracks.map((track) => {
        const copy = {};
        for (const [key, value] of Object.entries(track)) {
          if (key === 'origin') continue;
          copy[key] = value;
        }
        return copy;
      }),
    }));
    return {
      version: feed.version,
      generatedAt: feed.generatedAt,
      partial: feed.partial,
      failedQueries: feed.failedQueries,
      seedQueries: feed.seedQueries.map((seed) => ({ type: seed.type, query: seed.query })),
      shelves,
    };
  }

  /**
   * Читает кэш, проверяет срок/схему и заново фильтрует по медиатеке.
   */
  function readCache(storage, tracks, now = Date.now()) {
    if (!storage || typeof storage.getItem !== 'function') return null;
    let parsed;
    try {
      const raw = storage.getItem(CACHE_KEY);
      if (!raw || typeof raw !== 'string') return null;
      parsed = JSON.parse(raw);
    } catch (_) {
      return null;
    }
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== FEED_VERSION) return null;
    const generatedAt = Number(parsed.generatedAt);
    if (!Number.isFinite(generatedAt)) return null;
    const current = clampNow(now);
    if (generatedAt > current + FUTURE_CACHE_TOLERANCE_MS) return null;
    if (current - generatedAt > CACHE_TTL_MS) return null;
    try {
      return filterFeed(parsed, tracks);
    } catch (_) {
      return null;
    }
  }

  /**
   * Сохраняет только валидную непустую ленту, без служебных origin-полей.
   */
  function writeCache(storage, feed) {
    if (!storage || typeof storage.setItem !== 'function') return false;
    try {
      const filtered = filterFeed(feed, []);
      if (!filtered || !filtered.shelves.length) return false;
      storage.setItem(CACHE_KEY, JSON.stringify(cloneForCache(filtered)));
      return true;
    } catch (_) {
      return false;
    }
  }

  function clearCache(storage) {
    if (!storage || typeof storage.removeItem !== 'function') return false;
    try {
      storage.removeItem(CACHE_KEY);
      return true;
    } catch (_) {
      return false;
    }
  }

  return Object.freeze({
    VERSION,
    FEED_VERSION,
    CACHE_KEY,
    CACHE_TTL_MS,
    MAX_SEED_QUERIES,
    MAX_CONCURRENCY,
    MAX_SHELF_TRACKS,
    MAX_MIXED_ARTIST_REPEAT,
    buildLibraryProfile,
    buildSeedQueries,
    runSeedQueries,
    buildFeed,
    filterFeed,
    readCache,
    writeCache,
    clearCache,
    safeHttpUrl,
    safeImageUrl,
  });
}));
