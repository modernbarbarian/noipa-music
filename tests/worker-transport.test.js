const test = require('node:test');
const assert = require('node:assert/strict');

const T = require('../worker-transport.js');

const ORIGIN = 'https://noipa-audio-proxy.example.workers.dev';

function response(ok, body) {
  return {
    ok,
    status: ok ? 200 : 503,
    async json() { return body; },
  };
}

test('buildBases keeps default URL first and adds alternate Cloudflare HTTPS ports', () => {
  assert.deepEqual(T.buildBases(ORIGIN, [null, 8443, 2053]), [
    ORIGIN,
    'https://noipa-audio-proxy.example.workers.dev:8443',
    'https://noipa-audio-proxy.example.workers.dev:2053',
  ]);
  assert.deepEqual(T.buildBases(`${ORIGIN}/`, [null]), [ORIGIN]);
  assert.deepEqual(T.buildBases('', [null, 8443]), []);
});

test('resolver skips a blocked 443 base and picks a responding alternate port', async () => {
  const calls = [];
  const resolver = T.createResolver({
    origin: ORIGIN,
    timeoutMs: 50,
    fetchImpl: async (url) => {
      calls.push(url);
      if (url === `${ORIGIN}/?probe=1`) {
        return new Promise((_, reject) => {
          setTimeout(() => reject(new Error('timeout')), 40);
        });
      }
      return response(true, { ok: true });
    },
  });

  const base = await resolver.resolve();
  assert.equal(base, `${ORIGIN}:8443`);
  assert.equal(resolver.cached, `${ORIGIN}:8443`);
  assert.ok(calls.includes(`${ORIGIN}/?probe=1`));
});

test('resolver caches the healthy base and supports forced re-resolution', async () => {
  let probes = 0;
  let healthy = 8443;
  const resolver = T.createResolver({
    origin: ORIGIN,
    timeoutMs: 30,
    fetchImpl: async (url) => {
      probes += 1;
      if (url === `${ORIGIN}:${healthy}/?probe=1`) return response(true, { ok: true });
      throw new Error('blocked');
    },
  });

  assert.equal(await resolver.resolve(), `${ORIGIN}:8443`);
  const afterFirst = probes;
  assert.equal(await resolver.resolve(), `${ORIGIN}:8443`);
  assert.equal(probes, afterFirst, 'cached base avoids extra probes');

  healthy = 2053;
  resolver.invalidate();
  assert.equal(await resolver.resolve(), `${ORIGIN}:2053`);
});

test('resolver falls back to the default base if every probe fails', async () => {
  const resolver = T.createResolver({
    origin: ORIGIN,
    fetchImpl: async () => { throw new Error('offline'); },
  });
  assert.equal(await resolver.resolve(), ORIGIN);
  assert.equal(resolver.cached, '');
});

test('resolver rejects a non-worker 200 response', async () => {
  const resolver = T.createResolver({
    origin: ORIGIN,
    fetchImpl: async (url) => {
      if (url.includes(':8443')) return response(true, { ok: true, service: 'noipa-audio-proxy' });
      return response(true, { ok: false });
    },
  });
  assert.equal(await resolver.resolve(), `${ORIGIN}:8443`);
});
