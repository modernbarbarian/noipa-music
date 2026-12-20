/*
 * search-ranking.js — чистый модуль ранжирования универсального поиска.
 * Без DOM и сети: используется и в браузере (globalThis.NoipaSearchRanking),
 * и в Node-тестах (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NoipaSearchRanking = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.1.0';

  const TIER_ORDER = { exact: 0, related: 1, similar: 2 };

  const STOP_WORDS = new Set([
    'и', 'в', 'на', 'с', 'по', 'для', 'из', 'от', 'до', 'к', 'ко', 'о', 'об',
    'же', 'ли', 'бы', 'не', 'ни', 'но', 'а', 'или', 'the', 'a', 'an', 'of',
    'and', 'or', 'to', 'in', 'on', 'for', 'my', 'me', 'is', 'it', 'at',
  ]);

  const VERSION_WORDS = new Set([
    'remix', 'rmx', 'live', 'acoustic', 'instrumental', 'inst', 'edit',
    'version', 'mix', 'feat', 'ft', 'featuring', 'radio', 'single', 'album',
    'demo', 'cover', 'karaoke', 'nightcore', 'slowed', 'reverb', 'extended',
    'original', 'official', 'audio', 'video', 'lyrics', 'lyric', 'hd', 'hq',
    'full', 'bonus', 'deluxe', 'mono', 'stereo', 'remaster', 'remastered',
  ]);

  function norm(input) {
    return String(input == null ? '' : input)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .replace(/\s+/g, ' ');
  }

  function compact(input) {
    return norm(input).replace(/\s+/g, '');
  }

  function analyzeQuery(input) {
    const raw = typeof input === 'string'
      ? input
      : String((input && (input.raw ?? input.text)) || '');
    const normalized = norm(raw);
    const list = normalized ? normalized.split(' ') : [];
    const meaningful = list.filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
    const result = meaningful.length ? meaningful : list;
    return {
      raw,
      norm: normalized,
      compact: normalized.replace(/\s+/g, ''),
      tokens: result,
      singleToken: result.length === 1,
      intent: 'track',
    };
  }

  function tokens(input) {
    return analyzeQuery(input).tokens;
  }

  function hasVersionWord(text) {
    const words = norm(text).split(' ').filter(Boolean);
    return words.some((word) => VERSION_WORDS.has(word));
  }

  function stripVersion(title) {
    let base = String(title == null ? '' : title);
    const found = [];

    base = base.replace(/[\(\[]([^\)\]]*)[\)\]]/g, (match, inner) => {
      if (hasVersionWord(inner)) {
        found.push(inner.trim());
        return ' ';
      }
      return match;
    });

    base = base.replace(/\s+[-–—]\s+([^-–—]+)$/g, (match, tail) => {
      if (hasVersionWord(tail)) {
        found.push(tail.trim());
        return '';
      }
      return match;
    });

    const words = base.split(/\s+/).filter(Boolean);
    while (words.length > 2 && hasVersionWord(words[words.length - 1])) {
      found.unshift(words.pop());
    }
    base = words.join(' ');

    return {
      base: base.replace(/\s+/g, ' ').trim(),
      version: norm(found.join(' ')),
    };
  }

  function uniKey(artist, title) {
    const artistKey = norm(artist);
    const titleKey = norm(stripVersion(title).base);
    return `${artistKey}:::${titleKey}`;
  }

  function diceBigram(left, right) {
    const a = compact(left);
    const b = compact(right);
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const grams = new Map();
    for (let i = 0; i < a.length - 1; i += 1) {
      const gram = a.slice(i, i + 2);
      grams.set(gram, (grams.get(gram) || 0) + 1);
    }
    let hits = 0;
    let total = 0;
    for (let i = 0; i < b.length - 1; i += 1) {
      const gram = b.slice(i, i + 2);
      total += 1;
      const count = grams.get(gram) || 0;
      if (count > 0) {
        hits += 1;
        grams.set(gram, count - 1);
      }
    }
    return (2 * hits) / ((a.length - 1) + total);
  }

  function tokenCoverage(list, target) {
    const wanted = Array.isArray(list) ? list : tokens(list);
    if (!wanted.length) return 0;
    const words = new Set(norm(target).split(' ').filter(Boolean));
    let covered = 0;
    for (const token of wanted) {
      if (words.has(token)) {
        covered += 1;
      } else {
        for (const word of words) {
          if (word.startsWith(token) || token.startsWith(word)) {
            covered += 1;
            break;
          }
        }
      }
    }
    return covered / wanted.length;
  }

  function isPriorityHitmo(item) {
    if (!item) return false;
    if (item.hitmoTrackId !== undefined && item.hitmoTrackId !== null && String(item.hitmoTrackId).trim() !== '') return true;
    return ['source', 'sourceName', 'uniSource'].some((key) => {
      const name = String(item[key] || '').replace(/\s+/g, ' ').trim();
      return name === 'Hitmo' || name === 'HitmoX';
    });
  }

  function preferCandidate(current, candidate) {
    if (!current) return candidate;
    const currentHitmo = isPriorityHitmo(current);
    const candidateHitmo = isPriorityHitmo(candidate);
    if (currentHitmo !== candidateHitmo) return candidateHitmo ? candidate : current;
    const currentQuality = Number(current.qualityKbps) || 0;
    const candidateQuality = Number(candidate.qualityKbps) || 0;
    if (candidateQuality !== currentQuality) return candidateQuality > currentQuality ? candidate : current;
    if (candidate.source === 'Zaycev' && current.source !== 'Zaycev') return candidate;
    return current;
  }

  function scoreCandidate(item, query) {
    const q = typeof query === 'string' ? analyzeQuery(query) : query;
    const qNorm = q.norm;
    if (!qNorm || !item) return { tier: null, score: 0 };

    const artist = norm(item.artist);
    const stripped = stripVersion(item.title);
    const titleBase = norm(stripped.base) || norm(item.title);
    const version = stripped.version || norm(item.version);
    const haystack = `${artist} ${titleBase} ${version}`.trim();
    const qCompact = q.compact;

    if (!titleBase && !artist) return { tier: null, score: 0 };

    if (artist === qNorm && titleBase === qNorm && !version) {
      return { tier: 'exact', score: 1000 };
    }
    if (artist === qNorm) {
      // Имя исполнителя важнее одноимённой песни: артист всегда выше title-exact.
      return { tier: 'exact', score: q.singleToken ? 980 : 970 };
    }
    if (titleBase === qNorm) {
      return { tier: 'exact', score: version ? 850 : 950 };
    }
    if (q.singleToken && qNorm.length >= 3 && artist.startsWith(`${qNorm} `)) {
      return { tier: 'related', score: 800 };
    }
    if (q.singleToken && qNorm.length >= 3 && titleBase.startsWith(qNorm)) {
      return { tier: 'related', score: 780 };
    }

    const coverage = tokenCoverage(q.tokens, haystack);
    if (coverage >= 0.999) {
      let score = 700;
      if (titleBase.includes(qNorm)) score += 40;
      score += Math.round(30 * tokenCoverage(q.tokens, titleBase));
      if (artist.includes(qNorm) || qNorm.includes(artist)) score += 20;
      return { tier: 'related', score: Math.min(799, score) };
    }

    const similarity = Math.max(
      diceBigram(titleBase, qNorm),
      diceBigram(artist, qNorm),
      diceBigram(`${titleBase} ${artist}`, qNorm),
    );
    if (similarity >= 0.34) {
      return { tier: 'similar', score: 100 + Math.round(200 * similarity) };
    }

    // Не выбрасываем непохожие строки источника: они уходят в конец секции
    // «Похожие» с минимальным весом и не мешают точным совпадениям.
    // Иначе выдача Zaycev по запросу вроде «Linkin Park» оставалась пустой.
    return { tier: 'similar', score: 10 + Math.round(20 * coverage) };
  }

  function groupArtists(items, query, options) {
    const opts = options || {};
    const q = typeof query === 'string' ? analyzeQuery(query) : query;
    if (!q.norm) return [];

    const previous = Array.isArray(opts.previous) ? opts.previous : null;
    if (previous) {
      const updated = previous.map((group) => ({ ...group, items: group.items.slice() }));
      const byKey = new Map(updated.map((group) => [group.key, group]));
      for (const item of items) {
        const key = item.artistKey || norm(item.artist);
        const group = byKey.get(key);
        if (!group) continue;
        const itemKey = item.uniKey || uniKey(item.artist, item.title);
        if (!group.items.some((existing) => (existing.uniKey || uniKey(existing.artist, existing.title)) === itemKey)) {
          group.items.push(item);
        }
        group.count = group.items.length;
        if (!group.image && (item.image || item.thumbnail)) group.image = item.image || item.thumbnail;
      }
      for (const group of updated) {
        group.items.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || b.score - a.score || a.seq - b.seq);
      }
      return updated;
    }

    const map = new Map();
    for (const item of items) {
      const key = item.artistKey || norm(item.artist);
      if (!key) continue;
      let group = map.get(key);
      if (!group) {
        group = { key, name: String(item.artist || '').trim(), image: '', items: [], names: new Map() };
        map.set(key, group);
      }
      group.items.push(item);
      if (!group.image && (item.image || item.thumbnail)) group.image = item.image || item.thumbnail;
      const display = String(item.artist || '').trim();
      if (display) group.names.set(display, (group.names.get(display) || 0) + 1);
    }

    const qNorm = q.norm;
    const groups = [];
    for (const group of map.values()) {
      let match = '';
      if (group.key === qNorm) match = 'exact';
      else if (q.singleToken && qNorm.length >= 3 && group.key.startsWith(`${qNorm} `)) match = 'prefix';
      // Один трек достаточно, если имя исполнителя точно совпало с запросом:
      // при поиске группы карточка должна быть первой даже у одного источника.
      const exactSolo = match === 'exact' && qNorm.length >= 2;
      if (!match || (group.items.length < 2 && !exactSolo)) continue;

      const sortedNames = Array.from(group.names.entries()).sort((a, b) => b[1] - a[1]);
      group.name = sortedNames.length ? sortedNames[0][0] : group.name;
      group.match = match;
      group.count = group.items.length;
      group.score = Math.max(...group.items.map((item) => Number(item.score) || 0));
      groups.push(group);
    }

    groups.sort((a, b) => {
      const matchDelta = (a.match === 'exact' ? 0 : 1) - (b.match === 'exact' ? 0 : 1);
      if (matchDelta) return matchDelta;
      if (b.count !== a.count) return b.count - a.count;
      if (b.score !== a.score) return b.score - a.score;
      return a.key.localeCompare(b.key);
    });

    const limit = Number(opts.maxArtists) || 5;
    return groups.slice(0, limit).map((group, index) => ({
      key: group.key,
      name: group.name,
      image: group.image || '',
      items: group.items.slice().sort((a, b) => b.score - a.score || a.seq - b.seq),
      count: group.count,
      match: group.match,
      order: index,
    }));
  }

  function rankCandidates(items, query, options) {
    const opts = options || {};
    const q = typeof query === 'string' ? analyzeQuery(query) : query;
    const seen = opts.seen instanceof Set ? opts.seen : new Set(opts.seen || []);
    const scored = [];

    (Array.isArray(items) ? items : []).forEach((item, index) => {
      if (!item) return;
      const key = item.uniKey || uniKey(item.artist, item.title);
      if (!key || key === ':::') return;
      if (seen.has(key)) return;

      const result = scoreCandidate(item, q);
      if (!result.tier) return;

      scored.push({
        ...item,
        uniKey: key,
        artistKey: item.artistKey || norm(item.artist),
        tier: result.tier,
        score: result.score,
        seq: Number.isFinite(item.seq) ? item.seq : index,
      });
    });

    const byKey = new Map();
    for (const item of scored) {
      byKey.set(item.uniKey, preferCandidate(byKey.get(item.uniKey), item));
    }
    const unique = Array.from(byKey.values());

    const artists = groupArtists(unique, q, { previous: opts.previousArtists, maxArtists: opts.maxArtists });
    const groupKeys = new Set();
    for (const group of artists) {
      for (const item of group.items) {
        item.artistGroupKey = group.key;
        groupKeys.add(item.uniKey);
      }
    }

    unique.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]
      || b.score - a.score
      || a.seq - b.seq
      || String(a.title || '').localeCompare(String(b.title || '')));

    const tiers = { exact: 0, related: 0, similar: 0 };
    for (const item of unique) tiers[item.tier] += 1;

    return { items: unique, tiers, artists, query: q, groupedKeys: groupKeys };
  }

  function mergePage(items, seenKeys) {
    const seen = seenKeys instanceof Set ? seenKeys : new Set(seenKeys || []);
    const fresh = [];
    for (const item of Array.isArray(items) ? items : []) {
      if (!item) continue;
      const key = item.uniKey || uniKey(item.artist, item.title);
      if (!key || key === ':::' || seen.has(key)) continue;
      seen.add(key);
      fresh.push({ ...item, uniKey: key });
    }
    return fresh;
  }

  function nextPage(page, hasMore, pageItems, freshCount) {
    const current = Math.max(1, Number(page) || 1);
    const hasContent = Array.isArray(pageItems) && pageItems.length > 0;
    const advance = Boolean(hasMore && hasContent && freshCount > 0);
    return { page: advance ? current + 1 : current, exhausted: !advance };
  }

  return {
    version: VERSION,
    norm,
    compact,
    tokens,
    analyzeQuery,
    stripVersion,
    uniKey,
    diceBigram,
    tokenCoverage,
    scoreCandidate,
    rankCandidates,
    groupArtists,
    mergePage,
    nextPage,
  };
});
