const test = require('node:test');
const assert = require('node:assert/strict');

const L = require('../lyrics.js');

test('parseLrc parses timestamps, sorts lines, removes credits and duplicate metadata', () => {
  const raw = [
    '[ar:Ария]',
    '[00:00.000] 作词 : Маргарита Пушкина',
    '[00:01.500] [00:03.500] Небо\u00a0тебя найдёт',
    '[00:02.50] Первая строка',
    '[00:05.125] <00:05.125> Last line',
    '[00:06.00] 作曲 : Виталий Дубинин',
  ].join('\n');
  const lines = L.parseLrc(raw);
  assert.deepEqual(lines, [
    { time: 1.5, text: 'Небо тебя найдёт' },
    { time: 2.5, text: 'Первая строка' },
    { time: 3.5, text: 'Небо тебя найдёт' },
    { time: 5.125, text: 'Last line' },
  ]);
});

test('parsePlainLyrics strips credits and empty lines', () => {
  const lines = L.parsePlainLyrics('\n Lyrics by Someone\nFirst line\n\nSecond line\nProduced by X\n');
  assert.deepEqual(lines, [
    { time: null, text: 'First line' },
    { time: null, text: 'Second line' },
  ]);
});

test('buildQueries cleans titles, splits artist-title names and adds title fallback', () => {
  const queries = L.buildQueries({
    title: 'Midge Ure - The Man Who Sold The World (Official Video)',
    artist: 'Аудио',
    duration: 310,
  });
  assert.equal(queries.length, 2);
  assert.equal(queries[0].title, 'The Man Who Sold The World');
  assert.equal(queries[0].artist, 'Midge Ure');
  assert.equal(queries[0].q, 'The Man Who Sold The World Midge Ure');
  assert.equal(queries[1].q, 'The Man Who Sold The World');
  assert.equal(queries[1].artist, 'Midge Ure');
  assert.equal(queries[1].searchArtist, '');

  const russian = L.buildQueries({ title: 'Небо тебя найдёт', artist: 'Ария', duration: 300 });
  assert.equal(russian[0].q, 'Небо тебя найдёт Ария');
});

test('pickBestCandidate prefers a matching synced lyric over plain or wrong songs', () => {
  const query = L.buildQueries({ title: 'Небо тебя найдёт', artist: 'Ария', duration: 302 })[0];
  const candidates = [
    { source: 'lrclib', title: 'Небо', artist: 'Ария', duration: 300, syncedLyrics: '[00:01.00]Небо', plainLyrics: '', instrumental: false },
    { source: 'netease', title: 'Небо тебя найдёт', artist: 'Ария', duration: 301, syncedLyrics: '[00:01.00]Небо тебя найдёт', plainLyrics: '', instrumental: false },
    { source: 'lrclib', title: 'Небо тебя найдёт', artist: 'Ария', duration: 300, syncedLyrics: '', plainLyrics: 'Небо тебя найдёт', instrumental: false },
    { source: 'netease', title: 'Небо тебя найдёт', artist: 'Другой исполнитель', duration: 301, syncedLyrics: '[00:01.00]Wrong artist', plainLyrics: '', instrumental: false },
  ];
  const best = L.pickBestCandidate(candidates, query);
  assert.ok(best);
  assert.equal(best.candidate.source, 'netease');
  assert.equal(best.scored.synced, true);
});

test('pickBestCandidate rejects unrelated songs', () => {
  const query = L.buildQueries({ title: 'The Man Who Sold The World', artist: 'Midge Ure', duration: 310 })[0];
  const candidates = [
    { source: 'lrclib', title: 'Numb', artist: 'Linkin Park', duration: 185, syncedLyrics: '[00:01.00]Numb', plainLyrics: '', instrumental: false },
  ];
  assert.equal(L.pickBestCandidate(candidates, query), null);
});

test('pickBestCandidate rejects a partial title and a wrong artist in fallback query', () => {
  const aria = L.buildQueries({ title: 'Небо', artist: 'Ария', duration: 180 });
  const partial = [{
    source: 'netease',
    title: 'Небо тебя найдёт',
    artist: 'Ария',
    duration: 331,
    syncedLyrics: '[00:01.00]Ты совсем одна',
    plainLyrics: '',
    instrumental: false,
  }];
  assert.equal(L.pickBestCandidate(partial, aria[0]), null);

  const fallback = [{
    source: 'lrclib',
    title: 'Небо',
    artist: 'ssshhhiiittt!',
    duration: 165,
    syncedLyrics: '[00:01.00]Ещё вчера деревья',
    plainLyrics: '',
    instrumental: false,
  }];
  assert.equal(L.pickBestCandidate(fallback, aria[1]), null);
});

test('normalizeSources keeps known unique ids and falls back to all sources', () => {
  assert.deepEqual(L.normalizeSources(['netease', 'unknown', 'netease']), ['netease']);
  assert.deepEqual(L.normalizeSources([]), ['lrclib', 'netease']);
  assert.deepEqual(L.normalizeSources(['lrclib']), ['lrclib']);
});

test('fetchLyrics requests the worker, retries title-only query and parses LRC', async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) {
      return new Response(JSON.stringify({
        candidates: [
          { source: 'lrclib', id: '1', title: 'Wrong', artist: 'Nobody', duration: 100, syncedLyrics: '[00:01.00]Wrong', plainLyrics: '', instrumental: false },
        ],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      candidates: [
        {
          source: 'lrclib',
          id: '2',
          title: 'Небо тебя найдёт',
          artist: 'Ария',
          album: 'Герой асфальта',
          duration: 300,
          syncedLyrics: '[00:01.00]Небо тебя найдёт\n[00:05.50]Среди чужих окон',
          plainLyrics: '',
          instrumental: false,
        },
      ],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const result = await L.fetchLyrics(
    { title: 'Небо тебя найдёт', artist: 'Ария', duration: 301 },
    { workerBase: 'https://worker.test/', sources: ['lrclib'], fetchImpl: fakeFetch, timeoutMs: 1000 },
  );
  assert.ok(result);
  assert.equal(result.synced, true);
  assert.equal(result.source, 'lrclib');
  assert.equal(result.lines.length, 2);
  assert.equal(result.lines[1].text, 'Среди чужих окон');
  assert.equal(calls.length, 2);
  assert.match(calls[0], /^https:\/\/worker\.test\/lyrics\?/);
  assert.match(calls[0], /source=lrclib/);
  assert.match(calls[1], /track_name=/);
  assert.doesNotMatch(calls[1], /artist_name=/);
});

test('fetchLyrics throws when every selected source request fails', async () => {
  const failingFetch = async () => new Response('{}', { status: 502 });
  await assert.rejects(
    () => L.fetchLyrics(
      { title: 'Numb', artist: 'Linkin Park', duration: 185 },
      { workerBase: 'https://worker.test', sources: ['lrclib', 'netease'], fetchImpl: failingFetch, timeoutMs: 1000 },
    ),
    /lyrics_http_502/,
  );
});
