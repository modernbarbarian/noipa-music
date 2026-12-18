import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare-worker/src/index.js';

const originalFetch = globalThis.fetch;
const target = 'https://p123.hitmo.net/audio/track.mp3';
const workerUrl = `https://noipa.test/hitmo-download?url=${encodeURIComponent(target)}`;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('hitmo-download buffers complete range body and recomputes Content-Length', async () => {
  const payload = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]);
  let forwardedRange = '';
  globalThis.fetch = async (_url, opts) => {
    forwardedRange = opts.headers.range || opts.headers.Range || '';
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(payload.slice(0, 2));
        controller.enqueue(payload.slice(2));
        controller.close();
      },
    });
    return new Response(stream, {
      status: 206,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': '999999',
        'Content-Range': 'bytes 0-4/10',
        'Accept-Ranges': 'bytes',
      },
    });
  };

  const response = await worker.fetch(
    new Request(workerUrl, { headers: { Range: 'bytes=0-4' } }),
    {},
    {},
  );
  const body = new Uint8Array(await response.arrayBuffer());

  assert.equal(forwardedRange, 'bytes=0-4');
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-length'), String(payload.byteLength));
  assert.equal(response.headers.get('content-range'), 'bytes 0-4/10');
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(body, payload);
});

test('hitmo-download HEAD returns headers without body', async () => {
  globalThis.fetch = async (_url, opts) => {
    assert.equal(opts.method, 'HEAD');
    return new Response(null, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': '12345',
        'Accept-Ranges': 'bytes',
      },
    });
  };

  const response = await worker.fetch(
    new Request(workerUrl, { method: 'HEAD' }),
    {},
    {},
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-length'), '12345');
  assert.equal((await response.arrayBuffer()).byteLength, 0);
});

test('hitmo-download preserves 416 without body', async () => {
  globalThis.fetch = async () => new Response(null, {
    status: 416,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Range': 'bytes */10',
    },
  });

  const response = await worker.fetch(
    new Request(workerUrl, { headers: { Range: 'bytes=20-30' } }),
    {},
    {},
  );
  assert.equal(response.status, 416);
  assert.equal(response.headers.get('content-range'), 'bytes */10');
  assert.equal((await response.arrayBuffer()).byteLength, 0);
});
