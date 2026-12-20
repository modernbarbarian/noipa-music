import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare-worker/src/index.js';

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('lyrics LRCLIB proxy maps candidates and preserves CORS', async () => {
  let requested = '';
  globalThis.fetch = async (url) => {
    requested = String(url);
    return new Response(JSON.stringify([
      {
        id: 10,
        trackName: 'Numb',
        artistName: 'Linkin Park',
        albumName: 'Meteora',
        duration: 185,
        syncedLyrics: '[00:01.00]I am tired',
        plainLyrics: 'I am tired',
        instrumental: false,
      },
    ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const response = await worker.fetch(new Request(
    'https://noipa.test/lyrics?source=lrclib&track_name=Numb&artist_name=Linkin%20Park',
  ), {}, {});
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.match(requested, /^https:\/\/lrclib\.net\/api\/search\?/);
  assert.match(requested, /track_name=Numb/);
  assert.match(requested, /artist_name=Linkin\+Park/);
  assert.equal(data.source, 'lrclib');
  assert.equal(data.candidates.length, 1);
  assert.equal(data.candidates[0].title, 'Numb');
  assert.equal(data.candidates[0].syncedLyrics, '[00:01.00]I am tired');
});

test('lyrics NetEase proxy returns synced lyrics for matching search songs', async () => {
  globalThis.fetch = async (url) => {
    if (String(url).includes('cloudsearch')) {
      return new Response(JSON.stringify({
        result: {
          songs: [{
            id: 123,
            name: 'Небо тебя найдёт',
            artists: [{ name: 'Ария' }],
            album: { name: 'Герой асфальта' },
            duration: 300000,
          }],
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      lrc: { lyric: '[00:01.00]Небо тебя найдёт' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const response = await worker.fetch(new Request(
    'https://noipa.test/lyrics?source=netease&track_name=%D0%9D%D0%B5%D0%B1%D0%BE&artist_name=%D0%90%D1%80%D0%B8%D1%8F',
  ), {}, {});
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.source, 'netease');
  assert.equal(data.candidates.length, 1);
  assert.equal(data.candidates[0].title, 'Небо тебя найдёт');
  assert.equal(data.candidates[0].artist, 'Ария');
  assert.equal(data.candidates[0].duration, 300);
  assert.match(data.candidates[0].syncedLyrics, /Небо тебя найдёт/);
});

test('lyrics proxy rejects unknown sources and reports upstream failures', async () => {
  const bad = await worker.fetch(new Request('https://noipa.test/lyrics?source=unknown&q=Numb'), {}, {});
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).candidates.length, 0);

  globalThis.fetch = async () => new Response('no', { status: 503 });
  const failed = await worker.fetch(new Request('https://noipa.test/lyrics?source=lrclib&q=Numb'), {}, {});
  assert.equal(failed.status, 502);
  assert.equal(failed.headers.get('access-control-allow-origin'), '*');
});
