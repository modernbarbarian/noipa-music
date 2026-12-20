/*
 * worker-transport.js — выбор доступного адреса Cloudflare Worker.
 * На части сетей workers.dev на стандартном 443 отвечает таймаутом,
 * хотя тот же Worker доступен на alternate HTTPS портах Cloudflare.
 * Чистый модуль: DOM не нужен, используется в браузере и Node-тестах.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NoipaWorkerTransport = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_PORTS = [null, 8443, 2053, 2083, 2087, 2096];

  function buildBases(origin, ports) {
    const clean = String(origin || '').replace(/\/+$/, '');
    if (!clean) return [];
    const host = clean.replace(/^https?:\/\//, '');
    const list = Array.isArray(ports) && ports.length ? ports : DEFAULT_PORTS;
    return list.map((port) => (port ? `https://${host}:${port}` : clean));
  }

  function createResolver(options) {
    const opts = options || {};
    const bases = buildBases(opts.origin, opts.ports);
    const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 3500;
    const ttlMs = Number(opts.ttlMs) > 0 ? Number(opts.ttlMs) : 5 * 60 * 1000;
    const fetchImpl = typeof opts.fetchImpl === 'function'
      ? opts.fetchImpl
      : ((...args) => fetch(...args));
    const now = typeof opts.now === 'function' ? opts.now : () => Date.now();

    let cached = '';
    let expiresAt = 0;
    let pending = null;

    async function probe(base) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(`${base}/?probe=1`, {
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!data || data.ok !== true) throw new Error('bad worker probe response');
        return base;
      } finally {
        clearTimeout(timer);
      }
    }

    function resolve(force) {
      if (!bases.length) return Promise.resolve('');
      if (!force && cached && expiresAt > now()) return Promise.resolve(cached);
      if (pending) return pending;

      pending = new Promise((resolveBase) => {
        let settled = false;
        let remaining = bases.length;
        bases.forEach((base) => {
          probe(base)
            .then(() => {
              if (settled) return;
              settled = true;
              cached = base;
              expiresAt = now() + ttlMs;
              resolveBase(base);
            })
            .catch(() => {})
            .finally(() => {
              if (settled) return;
              remaining -= 1;
              if (remaining === 0) {
                cached = '';
                expiresAt = 0;
                resolveBase(bases[0] || '');
              }
            });
        });
      }).finally(() => {
        pending = null;
      });
      return pending;
    }

    return {
      resolve,
      invalidate() {
        cached = '';
        expiresAt = 0;
      },
      bases() {
        return bases.slice();
      },
      get cached() {
        return cached;
      },
    };
  }

  return {
    DEFAULT_PORTS,
    buildBases,
    createResolver,
  };
});
