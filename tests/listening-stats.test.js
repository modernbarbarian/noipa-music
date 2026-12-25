'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const statsApi = require('../listening-stats.js');

function memoryStorage(initial = null) {
  let value = initial;
  return {
    getItem(key) {
      assert.equal(key, statsApi.STORAGE_KEY);
      return value;
    },
    setItem(key, next) {
      assert.equal(key, statsApi.STORAGE_KEY);
      value = next;
    },
    get value() { return value; },
  };
}

test('normalizes valid entries and ignores corrupt, unsafe, and empty values', () => {
  const normalized = statsApi.normalizeStats({
    song: { playCount: 3.9, listenMs: 250.8, lastPlayedAt: 1234.9, lastReviewedAt: '12' },
    corrupt: 'not an object',
    empty: { playCount: 0, listenMs: 0, lastPlayedAt: 0, lastReviewedAt: 0 },
    __proto__: { playCount: 5 },
    ['x'.repeat(513)]: { playCount: 2 },
  });
  assert.deepEqual(normalized.song, {
    playCount: 3,
    listenMs: 251,
    lastPlayedAt: 1234,
    lastReviewedAt: 12,
  });
  assert.equal(Object.hasOwn(normalized, 'corrupt'), false);
  assert.equal(Object.hasOwn(normalized, 'empty'), false);
  assert.equal(Object.hasOwn(normalized, '__proto__'), false);
  assert.equal(Object.keys(normalized).length, 1);
});

test('readStats tolerates corrupt JSON and storage exceptions; writeStats reports failures', () => {
  assert.deepEqual(statsApi.readStats(memoryStorage('{bad json')), {});
  assert.deepEqual(statsApi.readStats({ getItem() { throw new Error('blocked'); } }), {});
  assert.equal(statsApi.writeStats({ setItem() { throw new Error('quota'); } }, {}), false);
  assert.equal(statsApi.writeStats(null, {}), false);

  const storage = memoryStorage();
  assert.equal(statsApi.writeStats(storage, { song: { playCount: 2 } }), true);
  assert.deepEqual(statsApi.readStats(storage), {
    song: { playCount: 2, listenMs: 0, lastPlayedAt: 0, lastReviewedAt: 0 },
  });
});

test('prunes removed IDs and clones entries', () => {
  const original = { keep: { playCount: 2, listenMs: 3, lastPlayedAt: 4, lastReviewedAt: 5 }, gone: { playCount: 1 } };
  const pruned = statsApi.pruneStats(original, ['keep']);
  assert.deepEqual(Object.keys(pruned), ['keep']);
  assert.notEqual(pruned.keep, original.keep);
  assert.equal(Object.hasOwn(original, 'gone'), true);
});

test('threshold is half the duration, bounded from one to thirty seconds', () => {
  assert.equal(statsApi.getListenThresholdMs(0), 30000);
  assert.equal(statsApi.getListenThresholdMs(Number.NaN), 30000);
  assert.equal(statsApi.getListenThresholdMs(0.5), 1000);
  assert.equal(statsApi.getListenThresholdMs(80), 30000);
  assert.equal(statsApi.getListenThresholdMs(10), 5000);
});

test('applyListening accumulates non-negative playback and does not mutate input', () => {
  const original = { song: { playCount: 1, listenMs: 4000, lastPlayedAt: 100, lastReviewedAt: 0 } };
  const updated = statsApi.applyListening(original, 'song', { listenedMs: 1600, countPlay: 1, at: 250 });
  assert.deepEqual(updated.song, { playCount: 2, listenMs: 5600, lastPlayedAt: 250, lastReviewedAt: 0 });
  assert.deepEqual(original.song, { playCount: 1, listenMs: 4000, lastPlayedAt: 100, lastReviewedAt: 0 });
  assert.deepEqual(statsApi.applyListening(original, 'song', { listenedMs: -3, countPlay: 0 }), original);
});

test('favorite requires a meaningful play and uses play, time, then recency ranking', () => {
  const tracks = [{ id: 'first' }, { id: 'second' }, { id: 'zero' }];
  const stats = {
    first: { playCount: 2, listenMs: 60000, lastPlayedAt: 100 },
    second: { playCount: 2, listenMs: 60000, lastPlayedAt: 101 },
    zero: { playCount: 0, listenMs: 90000, lastPlayedAt: 999 },
  };
  assert.equal(statsApi.getFavoriteTrack(tracks, stats), tracks[1]);
  assert.equal(statsApi.getFavoriteTrack(tracks, {}), null);
});

test('second-chance ranking is stable for ties and leaves input order intact', () => {
  const tracks = [{ id: 'played' }, { id: 'unheard-a' }, { id: 'unheard-b' }];
  const original = tracks.slice();
  const ranked = statsApi.rankSecondChance(tracks, {
    played: { playCount: 1, listenMs: 90000, lastPlayedAt: 500 },
  });
  assert.deepEqual(ranked, [tracks[1], tracks[2], tracks[0]]);
  assert.deepEqual(tracks, original);
});

test('review marking, deletion, and adaptive swipe resolution are safe', () => {
  const marked = statsApi.markReviewed({}, 'song', 456);
  assert.equal(marked.song.lastReviewedAt, 456);
  assert.deepEqual(statsApi.removeTrackStats(marked, 'song'), {});
  assert.equal(statsApi.resolveSwipe(80), 'keep');
  assert.equal(statsApi.resolveSwipe(-80), 'delete');
  assert.equal(statsApi.resolveSwipe(79, 80), null);
  assert.equal(statsApi.resolveSwipe(Number.NaN), null);
});

test('malformed numeric values are sanitized and bounded', () => {
  const normalized = statsApi.normalizeStats({
    negative: { playCount: -3, listenMs: -2, lastPlayedAt: -9, lastReviewedAt: -1 },
    invalid: { playCount: 'no', listenMs: Infinity, lastPlayedAt: NaN, lastReviewedAt: null },
    huge: { playCount: 1e20, listenMs: Number.MAX_VALUE, lastPlayedAt: Number.MAX_VALUE, lastReviewedAt: 1e20 },
  });
  assert.equal(normalized.negative, undefined);
  assert.equal(normalized.invalid, undefined);
  assert.equal(normalized.huge.playCount, 1_000_000);
  assert.equal(normalized.huge.listenMs, Number.MAX_SAFE_INTEGER);
  assert.equal(normalized.huge.lastPlayedAt, Number.MAX_SAFE_INTEGER);
});
