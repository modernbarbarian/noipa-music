'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const R = require('../recommendations.js');

const NOW = Date.UTC(2026, 11, 25, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

function makeSeed(type, query, weight = 1, extra = {}) {
  return {
    key: `${type}:${query.toLowerCase()}`,
    type,
    query,
    weight,
    shelfLabel: query,
    ...extra,
  };
}

function row(overrides = {}) {
  const title = overrides.title || 'Песня';
  const artist = overrides.artist || 'Артист';
  return {
    id: `row-${title}-${artist}`,
    title,
    artist,
    duration: 180,
    qualityKbps: 128,
    downloadAvailable: true,
    playUrl: 'https://cdn.example/audio/track.mp3',
    ...overrides,
  };
}

function batch(seed, items = [], ok = true, error) {
  return {
    seed,
    ok,
    items: ok ? items : [],
    hasMore: false,
    ...(error ? { error } : {}),
  };
}

function rawTrack(title, artist, overrides = {}) {
  return {
    id: `raw-${title}-${artist}`,
    source: 'HitmoX',
    sourceName: 'HitmoX',
    title,
    artist,
    duration: 180,
    playUrl: 'https://cdn.example/audio/track.mp3',
    downloadUrl: '',
    ...overrides,
  };
}

function memoryStorage(options = {}) {
  const data = new Map(Object.entries(options.initial || {}));
  return {
    data,
    getItem(key) {
      if (options.throwOnGet) throw new Error('get failed');
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      if (options.throwOnSet) throw new Error('set failed');
      data.set(key, String(value));
    },
    removeItem(key) {
      if (options.throwOnRemove) throw new Error('remove failed');
      data.delete(key);
    },
  };
}

function sampleFeed() {
  return R.buildFeed([], [
    batch(makeSeed('artist', 'Кино', 5), [
      row({
        id: 'r1',
        title: 'Группа крови',
        artist: 'Кино',
        image: 'https://img.example/kino.jpg',
        qualityKbps: 320,
      }),
      row({
        id: 'r2',
        title: 'Звезда по имени Солнце',
        artist: 'Кино',
        qualityKbps: 128,
      }),
      row({
        id: 'r3',
        title: 'Прованс',
        artist: 'Ёлка',
        qualityKbps: 192,
      }),
    ]),
  ], { now: NOW });
}

test('module exposes the public API and contract constants', () => {
  assert.equal(R.VERSION, '1.0.0');
  assert.equal(R.FEED_VERSION, 1);
  assert.equal(R.CACHE_KEY, 'noipa.homeRecommendations.v1');
  assert.equal(R.CACHE_TTL_MS, DAY);
  assert.equal(R.MAX_SEED_QUERIES, 6);
  assert.equal(R.MAX_CONCURRENCY, 2);
  assert.equal(R.MAX_SHELF_TRACKS, 12);
  assert.equal(R.MAX_MIXED_ARTIST_REPEAT, 2);
  for (const name of [
    'buildLibraryProfile',
    'buildSeedQueries',
    'runSeedQueries',
    'buildFeed',
    'filterFeed',
    'readCache',
    'writeCache',
    'clearCache',
  ]) {
    assert.equal(typeof R[name], 'function', `${name} must be exported`);
  }
  assert.equal(globalThis.NoipaRecommendations, R);
});

test('buildLibraryProfile aggregates normalized artists, keywords, and recency without mutating input', () => {
  const library = [
    { artist: 'Кино', title: 'Группа крови (Remix)', addedAt: NOW - DAY },
    { artist: 'Кино', title: 'Звезда по имени Солнце', addedAt: NOW - 100 * DAY },
    { artist: 'Ёлка', title: 'Прованс', addedAt: NOW - 100 * DAY },
    { artist: 'Unknown Artist', title: 'Наша тайна', addedAt: NOW },
    { artist: '', title: '' },
    null,
    { artist: 42, title: { bad: true } },
  ];
  const snapshot = JSON.stringify(library);
  const profile = R.buildLibraryProfile(library, { now: NOW });

  assert.equal(profile.libraryCount, 4);
  assert.equal(JSON.stringify(library), snapshot);
  assert.deepEqual(profile.artists.map((artist) => artist.key), ['кино', 'елка']);
  assert.deepEqual(profile.artists.map((artist) => artist.name), ['Кино', 'Ёлка']);
  assert.equal(profile.artists[0].weight, 2.25);
  assert.equal(profile.artists[0].count, 2);
  assert.equal(profile.artists[1].weight, 1);
  assert.ok(profile.keywords.length <= 4);
  const keywordKeys = profile.keywords.map((keyword) => keyword.key);
  assert.deepEqual(keywordKeys, ['группа', 'звезда', 'имени', 'крови']);
  assert.ok(!keywordKeys.includes('remix'));
  assert.ok(!keywordKeys.includes('по'));
  assert.ok(!keywordKeys.includes('наша'));
  assert.equal(R.buildLibraryProfile(null).libraryCount, 0);
});

test('buildSeedQueries prioritizes artists, dedupes, and respects bounds', () => {
  const profile = {
    libraryCount: 10,
    artists: [
      { key: 'а1', name: 'Первый', weight: 9, count: 3 },
      { key: 'а2', name: 'Второй', weight: 7, count: 2 },
      { key: 'а3', name: 'Третий', weight: 5, count: 1 },
      { key: 'а4', name: 'Четвёртый', weight: 4, count: 1 },
      { key: 'а5', name: 'Пятый', weight: 3, count: 1 },
      { key: 'а6', name: 'Шестой', weight: 2, count: 1 },
      { key: 'а1', name: 'Первый', weight: 1, count: 1 },
    ],
    keywords: [
      { key: 'слово1', text: 'слово1', weight: 3, count: 1 },
      { key: 'слово2', text: 'слово2', weight: 2, count: 1 },
      { key: 'слово3', text: 'слово3', weight: 2, count: 1 },
      { key: 'слово4', text: 'слово4', weight: 1, count: 1 },
    ],
  };

  const seeds = R.buildSeedQueries(profile, 6);
  assert.equal(seeds.length, 6);
  assert.deepEqual(seeds.map((seed) => seed.type), ['artist', 'artist', 'artist', 'artist', 'keyword', 'keyword']);
  assert.deepEqual(seeds.map((seed) => seed.query), ['Первый', 'Второй', 'Третий', 'Четвёртый', 'слово1', 'слово2']);
  assert.equal(seeds[0].key, 'artist:а1');
  assert.equal(seeds[0].shelfLabel, 'Первый');
  assert.equal(seeds[4].key, 'keyword:слово1');
  assert.equal(new Set(seeds.map((seed) => seed.key)).size, seeds.length);

  assert.equal(R.buildSeedQueries(profile, 100).length, 6);
  assert.equal(R.buildSeedQueries(profile, 0).length, 1);
  assert.equal(R.buildSeedQueries(profile, 0)[0].type, 'artist');

  const sparse = R.buildSeedQueries({
    artists: [{ key: 'a', name: 'Alpha', weight: 1, count: 1 }],
    keywords: [
      { key: 'kw', text: 'ключ', weight: 3, count: 1 },
      { key: 'kw', text: 'ключ', weight: 1, count: 1 },
    ],
  });
  assert.equal(sparse.length, 2);
  assert.equal(sparse[1].query, 'ключ');
  assert.deepEqual(R.buildSeedQueries({ artists: [], keywords: [] }), []);
});

test('runSeedQueries keeps order and caps in-flight requests at two with failure isolation', async () => {
  const seeds = Array.from({ length: 5 }, (_, i) => makeSeed('artist', `q${i}`, 5 - i));
  let active = 0;
  let maxActive = 0;
  const delays = [30, 5, 20, 10, 1];
  const results = await R.runSeedQueries(seeds, (query, seed, signal) => new Promise((resolve, reject) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    const index = Number(query.slice(1));
    setTimeout(() => {
      active -= 1;
      if (query === 'q2') reject(new Error('boom'));
      else resolve({ items: [query], hasMore: index === 0 });
    }, delays[index]);
    assert.equal(signal, null);
  }), { concurrency: 50 });

  assert.equal(maxActive, 2);
  assert.equal(results.length, 5);
  assert.deepEqual(results.map((item) => item.seed.query), seeds.map((seed) => seed.query));
  assert.equal(results[0].ok, true);
  assert.deepEqual(results[0].items, ['q0']);
  assert.equal(results[0].hasMore, true);
  assert.equal(results[2].ok, false);
  assert.deepEqual(results[2].items, []);
  assert.equal(results[2].error, 'boom');
  assert.equal(results[4].ok, true);
  assert.deepEqual(await R.runSeedQueries([], () => { throw new Error('must not run'); }), []);
});

test('runSeedQueries isolates per-request AbortError when parent signal is still active', async () => {
  const controller = new AbortController();
  const seeds = [makeSeed('keyword', 'timeout', 1), makeSeed('keyword', 'ok', 1)];
  const results = await R.runSeedQueries(seeds, (query) => {
    if (query === 'timeout') {
      return Promise.reject(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }));
    }
    return Promise.resolve({ items: [query] });
  }, { signal: controller.signal, concurrency: 1 });

  assert.equal(results.length, 2);
  assert.equal(results[0].ok, false);
  assert.deepEqual(results[0].items, []);
  assert.match(results[0].error, /aborted/);
  assert.equal(results[1].ok, true);
  assert.deepEqual(results[1].items, ['ok']);
  assert.equal(controller.signal.aborted, false);
});

test('runSeedQueries supports sequential mode and abort without issuing more requests', async () => {
  const seeds = Array.from({ length: 3 }, (_, i) => makeSeed('keyword', `s${i}`, 1));
  let active = 0;
  let maxActive = 0;
  await R.runSeedQueries(seeds, (query) => new Promise((resolve) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    setTimeout(() => {
      active -= 1;
      resolve({ items: [query] });
    }, 2);
  }), { concurrency: 1 });
  assert.equal(maxActive, 1);

  const preAborted = new AbortController();
  preAborted.abort();
  let preCalls = 0;
  await assert.rejects(
    R.runSeedQueries(seeds, () => { preCalls += 1; return { items: [] }; }, { signal: preAborted.signal }),
    (error) => error.name === 'AbortError',
  );
  assert.equal(preCalls, 0);

  const controller = new AbortController();
  let calls = 0;
  const pending = R.runSeedQueries(seeds, (query, _seed, signal) => {
    calls += 1;
    return new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
      }, { once: true });
    });
  }, { signal: controller.signal, concurrency: 2 });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(calls, 2);
  controller.abort();
  await assert.rejects(pending, (error) => error.name === 'AbortError');
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(calls, 2);

  const immediate = new AbortController();
  let immediateCalls = 0;
  const immediatePending = R.runSeedQueries(seeds, () => {
    immediateCalls += 1;
    return { items: [] };
  }, { signal: immediate.signal, concurrency: 2 });
  immediate.abort();
  await assert.rejects(immediatePending, (error) => error.name === 'AbortError');
  await Promise.resolve();
  assert.equal(immediateCalls, 0);

  await assert.rejects(R.runSeedQueries(seeds, null), TypeError);
});

test('buildFeed validates, excludes library, dedupes, and orders shelves', () => {
  const library = [
    { artist: 'Кино', title: 'Группа крови (Remix)' },
    { artist: 'Елка', title: 'Прованс' },
  ];
  const kinoSeed = makeSeed('artist', 'Кино', 10, { key: 'artist:кино', shelfLabel: 'Кино' });
  const elkaSeed = makeSeed('artist', 'Ёлка', 2, { key: 'artist:елка', shelfLabel: 'Ёлка' });
  const keywordSeed = makeSeed('keyword', 'звезда', 3, { key: 'keyword:звезда' });
  const batches = [
    batch(keywordSeed, [
      row({ id: 'star-low', title: 'Звезда по имени Солнце', artist: 'Кино', qualityKbps: 128, source: 'Zaycev' }),
      row({ id: 'bad-title', title: '   ', artist: 'Кино' }),
    ]),
    batch(elkaSeed, [
      row({ id: 'new-day', title: 'Новый день', artist: 'Ёлка', qualityKbps: 192 }),
      row({ id: 'library-elka', title: 'Прованс', artist: 'Елка' }),
    ]),
    batch(kinoSeed, [
      row({ id: 'star-high', title: 'Звезда по имени Солнце', artist: 'Кино', qualityKbps: 320, image: 'https://img.example/star.jpg' }),
      row({ id: 'library-kino', title: 'Группа крови (Live)', artist: 'Кино' }),
      { id: 'no-audio', title: 'Без аудио', artist: 'Кино' },
      row({ id: 'bad-url', title: 'Плохая ссылка', artist: 'Кино', playUrl: 'javascript:alert(1)', downloadUrl: 'data:text/plain,x' }),
      null,
      'not a row',
    ]),
  ];

  const feed = R.buildFeed(library, batches, { now: NOW });
  assert.equal(feed.version, 1);
  assert.equal(feed.generatedAt, NOW);
  assert.equal(feed.partial, false);
  assert.equal(feed.failedQueries, 0);
  assert.equal(feed.seedQueries.length, 3);
  assert.deepEqual(feed.shelves.map((shelf) => shelf.title), [
    'Для вас',
    'Потому что вы слушаете Кино',
    'Потому что вы слушаете Ёлка',
    'Больше в вашем стиле',
  ]);
  const forYou = feed.shelves[0];
  assert.equal(forYou.kind, 'for-you');
  assert.equal(forYou.tracks.length, 2);
  assert.ok(forYou.tracks.every((track) => track.source === 'HitmoX' && track.sourceName === 'HitmoX'));
  assert.ok(forYou.tracks.every((track) => track.title !== 'Группа крови (Live)' && track.title !== 'Прованс'));
  const star = forYou.tracks.find((track) => track.title === 'Звезда по имени Солнце');
  assert.equal(star.id, 'star-high');
  assert.equal(star.qualityKbps, 320);
  assert.equal(star.origin.type, 'artist');
  const artistShelf = feed.shelves[1];
  assert.equal(artistShelf.kind, 'artist');
  assert.equal(artistShelf.artist, 'Кино');
  assert.deepEqual(artistShelf.tracks.map((track) => track.id), ['star-high']);
  assert.deepEqual(feed.shelves[2].tracks.map((track) => track.id), ['new-day']);
  assert.equal(feed.shelves[3].kind, 'keyword');
  assert.deepEqual(feed.shelves[3].tracks.map((track) => track.id), ['star-high']);
});

test('buildFeed caps shelves and limits artist repetition in mixed shelves', () => {
  const keywordSeed = makeSeed('keyword', 'трек', 1);
  const rows = [];
  for (let artistIndex = 0; artistIndex < 8; artistIndex += 1) {
    for (let trackIndex = 0; trackIndex < 5; trackIndex += 1) {
      rows.push(row({
        id: `a${artistIndex}-${trackIndex}`,
        artist: `Артист${artistIndex}`,
        title: `Трек ${artistIndex} ${trackIndex}`,
        duration: 100 + trackIndex,
      }));
    }
  }
  const feed = R.buildFeed([], [batch(keywordSeed, rows)], { now: NOW });
  const forYou = feed.shelves.find((shelf) => shelf.kind === 'for-you');
  const keyword = feed.shelves.find((shelf) => shelf.kind === 'keyword');
  assert.equal(forYou.tracks.length, 12);
  assert.equal(keyword.tracks.length, 12);
  for (const shelf of [forYou, keyword]) {
    const counts = new Map();
    for (const track of shelf.tracks) {
      counts.set(track.artist, (counts.get(track.artist) || 0) + 1);
    }
    assert.ok(Array.from(counts.values()).every((count) => count <= 2));
  }

  const artistSeed = makeSeed('artist', 'Кино', 4);
  const artistRows = Array.from({ length: 20 }, (_, index) => row({
    id: `song-${index}`,
    artist: 'Кино',
    title: `Песня ${index}`,
  }));
  const artistFeed = R.buildFeed([], [batch(artistSeed, artistRows)], { now: NOW });
  assert.equal(artistFeed.shelves[0].tracks.length, 2);
  assert.equal(artistFeed.shelves[1].kind, 'artist');
  assert.equal(artistFeed.shelves[1].tracks.length, 12);
});

test('buildFeed reports partial failures, ignores failed seeds for shelves, and handles empty results', () => {
  const failedSeed = makeSeed('artist', 'Сломанный', 5);
  const keywordFailedSeed = makeSeed('keyword', 'звезда', 2);
  const kinoSeed = makeSeed('artist', 'Кино', 1);
  const partial = R.buildFeed([], [
    batch(failedSeed, [], false, 'HTTP 500'),
    batch(keywordFailedSeed, [], false, 'timeout'),
    batch(kinoSeed, [row({ title: 'Звезда по имени Солнце', artist: 'Кино' })]),
  ], { now: NOW });
  assert.equal(partial.partial, true);
  assert.equal(partial.failedQueries, 2);
  assert.deepEqual(partial.shelves.map((shelf) => shelf.title), [
    'Для вас',
    'Потому что вы слушаете Кино',
  ]);
  assert.equal(partial.seedQueries.length, 3);

  const allFailed = R.buildFeed([], [
    batch(failedSeed, [], false, 'down'),
    batch(keywordFailedSeed, [], false, 'down'),
  ], { now: NOW });
  assert.deepEqual(allFailed.shelves, []);
  assert.equal(allFailed.failedQueries, 2);
  assert.equal(allFailed.partial, false);

  const empty = R.buildFeed([], [
    batch(kinoSeed, [row({ title: '', artist: 'Кино' })]),
  ], { now: NOW });
  assert.deepEqual(empty.shelves, []);
  assert.equal(empty.failedQueries, 0);
  assert.equal(empty.partial, false);
});

test('buildFeed truncates batches to six seeds and survives malformed batches', () => {
  const seed = makeSeed('artist', 'Кино', 1);
  const batches = Array.from({ length: 8 }, (_, i) => batch(seed, [
    row({ id: `t-${i}`, artist: 'Кино', title: `Песня ${i}` }),
  ]));
  batches.push(null, 'bad', { seed, ok: true, items: 'nope' });
  const feed = R.buildFeed([], batches, { now: NOW });
  assert.equal(feed.seedQueries.length, 6);
  assert.ok(feed.shelves[0].tracks.length <= 6);
});

test('filterFeed deep-copies, re-filters against the library, drops empty shelves, and validates', () => {
  const feed = sampleFeed();
  assert.ok(feed.shelves.length >= 2);
  const snapshot = JSON.stringify(feed);

  const filtered = R.filterFeed(feed, [{ artist: 'Кино', title: 'Группа крови (Remix)' }]);
  assert.ok(filtered);
  assert.notEqual(filtered, feed);
  assert.notEqual(filtered.shelves[0], feed.shelves[0]);
  assert.notEqual(filtered.shelves[0].tracks[0], feed.shelves[0].tracks[0]);
  assert.equal(JSON.stringify(feed), snapshot);
  assert.ok(filtered.shelves.every((shelf) => shelf.tracks.every((track) => track.title !== 'Группа крови')));

  filtered.shelves[0].tracks[0].title = 'Изменено';
  filtered.shelves[0].title = 'Другое';
  assert.equal(JSON.stringify(feed), snapshot);

  const manual = {
    version: 1,
    generatedAt: NOW,
    partial: false,
    failedQueries: 0,
    seedQueries: [],
    shelves: [
      {
        id: 'for-you',
        kind: 'for-you',
        title: 'Для вас',
        titleEn: 'For you',
        seedKeys: [],
        tracks: [rawTrack('Группа крови', 'Кино')],
      },
      {
        id: 'artist:елка',
        kind: 'artist',
        title: 'Потому что вы слушаете Ёлка',
        titleEn: 'Because you listen to Ёлка',
        artist: 'Ёлка',
        seedKeys: ['artist:елка'],
        tracks: [rawTrack('Прованс', 'Ёлка')],
      },
    ],
  };
  const oneShelf = R.filterFeed(manual, [{ artist: 'Кино', title: 'Группа крови' }]);
  assert.ok(oneShelf);
  assert.deepEqual(oneShelf.shelves.map((shelf) => shelf.id), ['artist:елка']);
  assert.equal(R.filterFeed(manual, [
    { artist: 'Кино', title: 'Группа крови' },
    { artist: 'Ёлка', title: 'Прованс (Live)' },
  ]), null);

  const dupFeed = JSON.parse(JSON.stringify(manual));
  dupFeed.shelves[0].tracks.push({ ...dupFeed.shelves[0].tracks[0], id: 'dup' });
  dupFeed.shelves[0].tracks.push({ title: '', playUrl: 'https://cdn.example/no-title.mp3' });
  dupFeed.shelves[0].tracks.push({ title: 'Bad URL', playUrl: 'javascript:alert(1)' });
  dupFeed.shelves[0].tracks.push(rawTrack('Группа крови (Live)', 'Кино'));
  const deduped = R.filterFeed(dupFeed, []);
  assert.ok(deduped);
  assert.equal(deduped.shelves[0].tracks.length, 1);
  assert.equal(deduped.shelves[0].tracks[0].title, 'Группа крови');
  assert.equal(deduped.shelves[0].tracks[0].source, 'HitmoX');

  assert.equal(R.filterFeed({ ...manual, version: 2 }, []), null);
  assert.equal(R.filterFeed({ ...manual, shelves: 'bad' }, []), null);
  assert.equal(R.filterFeed({ ...manual, shelves: [{ id: 'x', kind: 'unknown', title: 'X', tracks: [] }] }, []), null);
  assert.equal(R.filterFeed(null, []), null);
});

test('cache round-trip stores valid feed, strips origin, and respects TTL/future guard', () => {
  const storage = memoryStorage();
  const feed = sampleFeed();
  assert.ok(feed.shelves[0].tracks[0].origin);
  assert.equal(R.writeCache(storage, feed), true);
  const raw = storage.getItem(R.CACHE_KEY);
  assert.equal(typeof raw, 'string');
  const stored = JSON.parse(raw);
  assert.equal(stored.version, 1);
  assert.equal(stored.generatedAt, NOW);
  assert.ok(stored.shelves[0].tracks.every((track) => !Object.prototype.hasOwnProperty.call(track, 'origin')));

  const exact = R.readCache(storage, [], NOW + R.CACHE_TTL_MS);
  assert.ok(exact);
  assert.equal(exact.generatedAt, NOW);
  assert.equal(exact.shelves[0].tracks[0].title, 'Группа крови');
  assert.equal(exact.shelves[0].tracks[0].origin, undefined);
  assert.equal(R.readCache(storage, [], NOW + R.CACHE_TTL_MS + 1), null);
  assert.equal(R.readCache(storage, [], NOW - 1).generatedAt, NOW);
  assert.equal(R.readCache(storage, [], NOW - R.FUTURE_CACHE_TOLERANCE_MS - 1), null);

  const futureStorage = memoryStorage();
  const futureFeed = R.buildFeed([], [
    batch(makeSeed('artist', 'Кино'), [row({ title: 'Звезда', artist: 'Кино' })]),
  ], { now: NOW + 5 * 60 * 1000 + 1 });
  assert.equal(R.writeCache(futureStorage, futureFeed), true);
  assert.equal(R.readCache(futureStorage, [], NOW), null);
});

test('readCache re-filters current library and rejects corrupt storage or schema', () => {
  const storage = memoryStorage();
  assert.equal(R.writeCache(storage, sampleFeed()), true);
  const filtered = R.readCache(storage, [{ artist: 'Кино', title: 'Группа крови' }], NOW + 1000);
  assert.ok(filtered);
  assert.ok(filtered.shelves.every((shelf) => shelf.tracks.every((track) => track.title !== 'Группа крови')));
  const again = R.readCache(storage, [], NOW + 1000);
  assert.ok(again.shelves.some((shelf) => shelf.tracks.some((track) => track.title === 'Группа крови')));
  assert.equal(R.readCache(storage, [
    { artist: 'Кино', title: 'Группа крови' },
    { artist: 'Кино', title: 'Звезда по имени Солнце (Live)' },
    { artist: 'Ёлка', title: 'Прованс' },
  ], NOW + 1000), null);

  assert.equal(R.readCache(memoryStorage({ initial: { [R.CACHE_KEY]: '{bad json' } }), [], NOW), null);
  assert.equal(R.readCache(memoryStorage({ initial: { [R.CACHE_KEY]: 'null' } }), [], NOW), null);
  assert.equal(R.readCache(memoryStorage({ initial: { [R.CACHE_KEY]: JSON.stringify({ ...sampleFeed(), version: 2 }) } }), [], NOW), null);
  assert.equal(R.readCache(memoryStorage({ initial: { [R.CACHE_KEY]: JSON.stringify({ version: 1, generatedAt: 'x', shelves: [] }) } }), [], NOW), null);
  const badTrackStorage = memoryStorage({
    initial: {
      [R.CACHE_KEY]: JSON.stringify({
        ...sampleFeed(),
        shelves: [{
          id: 'for-you',
          kind: 'for-you',
          title: 'Для вас',
          titleEn: 'For you',
          seedKeys: [],
          tracks: [rawTrack('Bad', 'Artist', { playUrl: 'javascript:alert(1)' })],
        }],
      }),
    },
  });
  assert.equal(R.readCache(badTrackStorage, [], NOW), null);
  assert.equal(R.readCache(null, [], NOW), null);
  assert.equal(R.readCache({ getItem: () => { throw new Error('denied'); } }, [], NOW), null);
});

test('writeCache rejects invalid/empty feeds and handles storage errors', () => {
  const valid = sampleFeed();
  assert.equal(R.writeCache(null, valid), false);
  assert.equal(R.writeCache({}, valid), false);
  assert.equal(R.writeCache(memoryStorage({ throwOnSet: true }), valid), false);
  assert.equal(R.writeCache(memoryStorage(), { ...valid, shelves: [] }), false);
  assert.equal(R.writeCache(memoryStorage(), { ...valid, version: 2 }), false);
  assert.equal(R.writeCache(memoryStorage(), null), false);

  const storage = memoryStorage();
  assert.equal(R.writeCache(storage, valid), true);
  assert.equal(R.clearCache(storage), true);
  assert.equal(storage.getItem(R.CACHE_KEY), null);
  assert.equal(R.clearCache(storage), true);
  assert.equal(R.clearCache(null), false);
  assert.equal(R.clearCache({ removeItem: () => { throw new Error('denied'); } }), false);
});

test('safe URL helpers reject unsafe schemes and whitespace', () => {
  assert.equal(R.safeHttpUrl('https://example.com/a.mp3'), 'https://example.com/a.mp3');
  assert.equal(R.safeHttpUrl('http://example.com/a.mp3'), 'http://example.com/a.mp3');
  assert.equal(R.safeHttpUrl('javascript:alert(1)'), '');
  assert.equal(R.safeHttpUrl('data:audio/mpeg;base64,AAAA'), '');
  assert.equal(R.safeHttpUrl('file:///etc/passwd'), '');
  assert.equal(R.safeHttpUrl('https://example.com/a b.mp3'), '');
  assert.equal(R.safeHttpUrl(' https://example.com/a.mp3\n'), '');
  assert.equal(R.safeHttpUrl(null), '');
  assert.equal(R.safeImageUrl('https://img.example/cover.jpg'), 'https://img.example/cover.jpg');
});

test('home markup and service worker include recommendations and listening stats modules', () => {
  const root = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(html, /id="homePage"/);
  assert.match(html, /id="homeRefreshBtn"/);
  assert.match(html, /id="homeFeed"/);
  assert.match(html, /id="homeState"/);
  assert.match(html, /id="homeSubtitle"/);
  assert.match(html, /id="homeNotice"/);
  assert.match(html, /id="favoriteContent"/);
  assert.match(html, /id="secondChanceOpen"/);
  assert.match(html, /id="secondChance"/);
  assert.ok(html.indexOf('./recommendations.js') > 0);
  assert.ok(html.indexOf('./recommendations.js') < html.indexOf('./listening-stats.js'));
  assert.ok(html.indexOf('./listening-stats.js') < html.indexOf('./app.js'));
  assert.ok(html.indexOf('./listening-stats.js') < html.indexOf('./recommendation-sources/index.js'));
  assert.ok(html.indexOf('./recommendation-sources/index.js') < html.indexOf('./recommendation-sources/hitmox.js'));
  assert.ok(html.indexOf('./recommendation-sources/hitmox.js') < html.indexOf('./recommendation-sources/jamendo.js'));
  assert.ok(html.indexOf('./recommendation-sources/jamendo.js') < html.indexOf('./app.js'));
  assert.match(sw, /const CACHE = 'music-player-v74'/);
  assert.match(sw, /'\.\/recommendation-sources\/index\.js'/);
  assert.match(sw, /'\.\/recommendation-sources\/hitmox\.js'/);
  assert.match(sw, /'\.\/recommendation-sources\/jamendo\.js'/);
  assert.match(sw, /'\.\/recommendations\.js'/);
  assert.match(sw, /'\.\/listening-stats\.js'/);
});
