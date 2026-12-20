import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare-worker/src/index.js';

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('cover Deezer proxy maps album artwork and preserves CORS', async () => {
  let requested = '';
  globalThis.fetch = async (url) => {
    requested = String(url);
    return new Response(JSON.stringify({ data: [{
      id: 123,
      title: 'The Man Who Sold the World',
      artist: { name: 'Midge Ure' },
      album: { title: 'Party Party', cover_xl: 'https://cdn-images.example/cover-xl.jpg', cover_big: 'https://cdn-images.example/cover-big.jpg' },
      duration: 265,
    }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const response = await worker.fetch(new Request('https://noipa.test/cover?source=deezer&q=Midge%20Ure%20The%20Man%20Who%20Sold%20the%20World'), {}, {});
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.match(requested, /^https:\/\/api\.deezer\.com\/search\?/);
  assert.equal(data.source, 'deezer');
  assert.equal(data.candidates.length, 1);
  assert.equal(data.candidates[0].artist, 'Midge Ure');
  assert.equal(data.candidates[0].image, 'https://cdn-images.example/cover-xl.jpg');
});

test('cover NetEase proxy normalizes cover URLs to HTTPS', async () => {
  globalThis.fetch = async (url) => {
    assert.match(String(url), /cloudsearch/);
    return new Response(JSON.stringify({ result: { songs: [{
      id: 456,
      name: 'Небо тебя найдёт',
      ar: [{ name: 'Ария' }],
      al: { name: 'Герой асфальта', picUrl: 'http://p1.music.126.net/example.jpg' },
      dt: 300000,
    }] } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const response = await worker.fetch(new Request('https://noipa.test/cover?source=netease&track_name=%D0%9D%D0%B5%D0%B1%D0%BE%20%D1%82%D0%B5%D0%B1%D1%8F%20%D0%BD%D0%B0%D0%B9%D0%B4%D1%91%D1%82&artist_name=%D0%90%D1%80%D0%B8%D1%8F'), {}, {});
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.source, 'netease');
  assert.equal(data.candidates.length, 1);
  assert.equal(data.candidates[0].artist, 'Ария');
  assert.equal(data.candidates[0].image, 'https://p1.music.126.net/example.jpg');
});

test('cover MusicBrainz proxy verifies Cover Art Archive candidates', async () => {
  globalThis.fetch = async (url, options) => {
    const target = String(url);
    if (target.includes('musicbrainz.org')) {
      return new Response(JSON.stringify({ recordings: [{
        title: 'The Man Who Sold the World',
        'artist-credit': [{ name: 'Midge Ure', artist: { name: 'Midge Ure' } }],
        releases: [{ title: 'Party Party', 'release-group': { id: 'mbid-123' } }],
      }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (target.includes('mbid-123/front-500')) {
      assert.equal(options.method, 'HEAD');
      return new Response(null, { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
    }
    return new Response(null, { status: 404 });
  };

  const response = await worker.fetch(new Request('https://noipa.test/cover?source=musicbrainz&title=The%20Man%20Who%20Sold%20the%20World&artist=Midge%20Ure'), {}, {});
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.source, 'musicbrainz');
  assert.equal(data.candidates.length, 1);
  assert.equal(data.candidates[0].id, 'mbid-123');
  assert.match(data.candidates[0].image, /coverartarchive\.org\/release-group\/mbid-123\/front-500$/);
});

test('cover proxy rejects unknown sources and reports upstream failures', async () => {
  const bad = await worker.fetch(new Request('https://noipa.test/cover?source=unknown&q=Numb'), {}, {});
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).candidates.length, 0);

  globalThis.fetch = async () => new Response('no', { status: 503 });
  const failed = await worker.fetch(new Request('https://noipa.test/cover?source=deezer&q=Numb'), {}, {});
  assert.equal(failed.status, 502);
  assert.equal(failed.headers.get('access-control-allow-origin'), '*');
});
