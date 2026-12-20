const test = require('node:test');
const assert = require('node:assert/strict');

const R = require('../search-ranking.js');

let seq = 0;

function track(overrides = {}) {
  seq += 1;
  return {
    id: `t-${seq}`,
    artist: 'Unknown',
    title: 'Untitled',
    source: 'Zaycev',
    qualityKbps: 128,
    seq,
    ...overrides,
  };
}

test('module exposes the public API', () => {
  for (const name of ['norm', 'uniKey', 'rankCandidates', 'groupArtists']) {
    assert.equal(typeof R[name], 'function', `${name} is a function`);
  }
  assert.match(R.version, /^\d+\.\d+\.\d+$/);
});

test('norm lowercases, folds ё and strips punctuation', () => {
  assert.equal(R.norm('  Ёлка — Потому Что! '), 'елка потому что');
  assert.equal(R.norm("5'nizza"), '5 nizza');
  assert.equal(R.compact("5'nizza"), '5nizza');
});

test('uniKey keeps Cyrillic distinct and ignores version suffixes', () => {
  const a = R.uniKey('Кино', 'Группа крови');
  const b = R.uniKey('Кино', 'Группа крови (Live)');
  const c = R.uniKey('Кино', 'Звезда по имени Солнце');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(a, 'кино:::группа крови');
  assert.ok(!a.startsWith(':::'));
});

test('stripVersion separates bracketed and dashed qualifiers', () => {
  assert.equal(R.stripVersion('Song (Remix)').base, 'Song');
  assert.equal(R.stripVersion('Song (Remix)').version, 'remix');
  assert.equal(R.stripVersion('Song - Live').base, 'Song');
  assert.equal(R.stripVersion('Song - Live').version, 'live');
  assert.equal(R.stripVersion('Группа крови').version, '');
  assert.equal(R.stripVersion('Группа крови').base, 'Группа крови');
  assert.equal(R.stripVersion('Песня про зайцев Remix').base, 'Песня про зайцев');
  assert.equal(R.stripVersion('Песня про зайцев Remix').version, 'remix');
});

test('scoreCandidate ranks exact pair, title, artist, and version', () => {
  const q = R.analyzeQuery('кино');
  assert.deepEqual(R.scoreCandidate(track({ artist: 'Кино', title: 'Кино' }), q), { tier: 'exact', score: 1000 });
  assert.equal(R.scoreCandidate(track({ artist: 'Другое', title: 'Кино' }), q).score, 950);
  assert.equal(R.scoreCandidate(track({ artist: 'Кино', title: 'Пачка сигарет' }), q).score, 980);
  assert.equal(R.scoreCandidate(track({ artist: 'Другое', title: 'Кино (Live)' }), q).score, 850);
});

test('an artist name outranks a same-named song by another artist', () => {
  const q = R.analyzeQuery('кино');
  const items = [
    track({ artist: 'Другое', title: 'Кино', id: 'song' }),
    track({ artist: 'Кино', title: 'Пачка сигарет', id: 'artist' }),
  ];
  const result = R.rankCandidates(items, q);
  assert.equal(result.items[0].id, 'artist');
});

test('scoreCandidate finds related tracks by all query tokens', () => {
  const q = R.analyzeQuery('кино группа крови');
  const related = R.scoreCandidate(track({ artist: 'Кино', title: 'Группа крови' }), q);
  assert.equal(related.tier, 'related');
  assert.ok(related.score >= 700 && related.score < 800);

  const unrelated = R.scoreCandidate(track({ artist: 'Ария', title: 'Беспечный ангел' }), q);
  assert.equal(unrelated.tier, 'similar');
  assert.ok(unrelated.score < 100);
});

test('scoreCandidate puts fuzzy matches into similar only', () => {
  const q = R.analyzeQuery('kino gruppa krovi');
  const similar = R.scoreCandidate(track({ artist: 'Kino', title: 'Grupa Krovy' }), q);
  assert.equal(similar.tier, 'similar');
  assert.ok(similar.score >= 100 && similar.score < 400);
});

test('rankCandidates orders exact before related before similar', () => {
  const q = R.analyzeQuery('linkin park');
  const items = [
    track({ artist: 'Linkin Park', title: 'Numb', id: 'a' }),
    track({ artist: 'Other', title: 'Linkin Park', id: 'b' }),
    track({ artist: 'Linkin Park Tribute Band', title: 'Numb', id: 'c' }),
    track({ artist: 'Lincoln Park', title: 'Numb', id: 'd' }),
  ];
  const result = R.rankCandidates(items, q);
  assert.deepEqual(result.items.map((item) => item.tier), ['exact', 'exact', 'related', 'similar']);
  assert.equal(result.items[0].id, 'a');
  assert.equal(result.items[1].id, 'b');
  assert.deepEqual(result.tiers, { exact: 2, related: 1, similar: 1 });
});

test('rankCandidates keeps unmatched source rows at the tail and drops seen keys', () => {
  const q = R.analyzeQuery('linkin park');
  const items = [
    track({ artist: 'Linkin Park', title: 'Numb', id: 'exact' }),
    track({ artist: 'Unknown Artist', title: 'Совсем другая песня', id: 'noise' }),
  ];
  const result = R.rankCandidates(items, q, { seen: new Set([R.uniKey('Linkin Park', 'Numb')]) });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, 'noise');
  assert.equal(result.items[0].tier, 'similar');
  assert.ok(result.items[0].score < 100);
});

test('rankCandidates adds all Zaycev rows so a query can never be empty', () => {
  const q = R.analyzeQuery('linkin park');
  const items = Array.from({ length: 20 }, (_, i) => track({
    artist: `Исполнитель ${i}`,
    title: `Песня ${i}`,
  }));
  const result = R.rankCandidates(items, q);
  assert.equal(result.items.length, 20);
  assert.deepEqual(result.tiers, { exact: 0, related: 0, similar: 20 });
});

test('rankCandidates dedupes by uniKey preferring Hitmo then quality', () => {
  const q = R.analyzeQuery('кино');
  const items = [
    track({ artist: 'Кино', title: 'Группа крови', source: 'Zaycev', qualityKbps: 320 }),
    track({ artist: 'Кино', title: 'Группа крови', source: 'Hitmo', qualityKbps: 128, hitmoTrackId: '42' }),
  ];
  const result = R.rankCandidates(items, q);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].source, 'Hitmo');
});

test('rankCandidates handles a hundred Cyrillic results without collapsing', () => {
  const q = R.analyzeQuery('кино');
  const items = Array.from({ length: 100 }, (_, i) => track({
    artist: 'Кино',
    title: `Песня ${i + 1}`,
  }));
  const result = R.rankCandidates(items, q);
  assert.equal(result.items.length, 100);
  assert.equal(new Set(result.items.map((item) => item.uniKey)).size, 100);
});

test('groupArtists requires two tracks and caps at five cards', () => {
  const q = R.analyzeQuery('кино');
  const items = [
    track({ artist: 'Кино', title: 'Группа крови' }),
    track({ artist: 'Кино', title: 'Звезда по имени Солнце' }),
    track({ artist: 'Кино', title: 'Пачка сигарет' }),
    track({ artist: 'Один трек', title: 'Кино' }),
  ];
  const groups = R.groupArtists(items, q);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, 'кино');
  assert.equal(groups[0].count, 3);
  assert.equal(groups[0].match, 'exact');

  const many = [];
  for (let i = 0; i < 8; i += 1) {
    many.push(track({ artist: `Кино ${i}`, title: 'Трек' }));
    many.push(track({ artist: `Кино ${i}`, title: 'Ещё трек' }));
  }
  const limited = R.groupArtists(many, q);
  assert.equal(limited.length, 5);
  assert.deepEqual(limited.map((group) => group.order), [0, 1, 2, 3, 4]);
});

test('groupArtists freezes previous cards and only grows their tracks', () => {
  const q = R.analyzeQuery('кино');
  const first = R.groupArtists([
    track({ artist: 'Кино', title: 'Группа крови' }),
    track({ artist: 'Кино', title: 'Звезда по имени Солнце' }),
  ], q);
  const second = R.groupArtists([
    track({ artist: 'Кино', title: 'Пачка сигарет' }),
    track({ artist: 'Новая группа', title: 'Новинка', uniKey: 'новая группа:::новинка' }),
    track({ artist: 'Новая группа', title: 'Вторая', uniKey: 'новая группа:::вторая' }),
  ], q, { previous: first });
  assert.equal(second.length, 1);
  assert.equal(second[0].count, 3);
});

test('mergePage returns only unseen items', () => {
  const seen = new Set(['кино:::группа крови']);
  const fresh = R.mergePage([
    track({ artist: 'Кино', title: 'Группа крови' }),
    track({ artist: 'Кино', title: 'Пачка сигарет' }),
  ], seen);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].uniKey, 'кино:::пачка сигарет');
  assert.ok(seen.has('кино:::пачка сигарет'));
});

test('nextPage advances only when the source has more fresh content', () => {
  assert.deepEqual(R.nextPage(1, true, [1, 2], 2), { page: 2, exhausted: false });
  assert.deepEqual(R.nextPage(1, false, [1, 2], 2), { page: 1, exhausted: true });
  assert.deepEqual(R.nextPage(2, true, [1, 2], 0), { page: 2, exhausted: true });
});
