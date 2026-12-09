// Cloudflare Worker: Noipa Music Audio Proxy
// Прокси-сервер для Piped API с фоллбеком на несколько зеркал.

const PIPED_MIRRORS = [
  'https://pipedapi.ducks.party',
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi-libre.kavin.rocks',
  'https://piped-api.leptons.xyz',
  'https://pipedapi.drgns.space',
  'https://pipedapi.orangenet.cc',
  'https://pipedapi.smnicolas.com',
];

const API_TIMEOUT_MS = 15000;

// Ответ в формате Piped API (для Noipa Music)
function jsonpipedResponse(data, options = {}) {
  return new Response(JSON.stringify(data), {
    status: options.status || 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'public, max-age=3600',
      ...(options.headers || {}),
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // GET /stream/{videoId} → JSON в формате Piped API
    const streamMatch = path.match(/^\/stream\/([^\/]+)$/);
    if (streamMatch) {
      const videoId = decodeURIComponent(streamMatch[1]);
      return handlePipedApi(videoId);
    }

    // GET /search?query=... → поиск (опционально)
    if (path === '/search') {
      const query = url.searchParams.get('query') || '';
      if (!query) {
        return jsonpipedResponse({ error: 'query parameter required' }, { status: 400 });
      }
      return handleSearch(query);
    }

    // GET / → health check
    if (path === '/' || path === '') {
      return jsonpipedResponse({
        ok: true,
        service: 'noipa-audio-proxy',
        mirrors: PIPED_MIRRORS.length,
      });
    }

    return jsonpipedResponse({ error: 'Not found' }, { status: 404 });
  },
};

// Прокси для Piped API /streams/{videoId}
async function handlePipedApi(videoId) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  let lastError = null;
  for (const mirror of PIPED_MIRRORS) {
    try {
      const response = await fetch(`${mirror}/streams/${encodeURIComponent(videoId)}`, {
        signal: controller.signal,
      });
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }
      const data = await response.json();
      clearTimeout(timeout);
      return jsonpipedResponse(data);
    } catch (error) {
      if (controller.signal.aborted) break;
      lastError = error;
      continue;
    }
  }

  clearTimeout(timeout);

  return jsonpipedResponse(
    { error: `All Piped mirrors failed: ${lastError?.message || 'unknown'}` },
    { status: 502 },
  );
}

// Поиск через Piped API
async function handleSearch(query) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  let lastError = null;
  for (const mirror of PIPED_MIRRORS) {
    try {
      const searchUrl = `${mirror}/search?query=${encodeURIComponent(query)}`;
      const response = await fetch(searchUrl, {
        signal: controller.signal,
      });
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }
      const data = await response.json();
      clearTimeout(timeout);
      return jsonpipedResponse(data);
    } catch (error) {
      if (controller.signal.aborted) break;
      lastError = error;
      continue;
    }
  }

  clearTimeout(timeout);

  return jsonpipedResponse(
    { error: `Search failed: ${lastError?.message || 'unknown'}` },
    { status: 502 },
  );
}
