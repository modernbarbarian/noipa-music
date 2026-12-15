// Unit test: forces the Hitmo mirror path by making the main/turbo/translate
// hosts fail and returning the saved ru.hitmox.net HTML as the fallback.
//
// Loads the worker source, isolates the top-level constants + helper functions
// that `searchHitmoWorker` uses, and runs it against a stubbed fetch.
import { readFileSync } from 'node:fs';

const src = readFileSync('cloudflare-worker/src/index.js', 'utf8');

// Pull the top-level `const HITMO_*` declarations plus the helper functions
// that searchHitmoWorker + normalizeHitmoTrack + isAllowedHitmoAudioUrl need.
const lines = src.split('\n');
const keep = [];
let inBlock = false;
const wantStart = [
  'const HITMO_BASE_URL',
  'const HITMO_TURBO',
  'const HITMO_TRANSLATE',
  'const HITMO_MIRROR_BASE_URLS',
  'const HITMO_MIRROR_DOWNLOAD_HOST_RE',
  'const HITMO_TIMEOUT_MS',
  'const HITMO_SEARCH_LIMIT',
  'const HITMO_QUERY_MAX_LENGTH',
  'const HITMO_DOWNLOAD_HOST_RE',
  'function hitmoHtmlItems',
  'function parseLegacyHitmoItems',
  'function normalizeHitmoTrack',
  'function isAllowedHitmoAudioUrl',
  'async function searchHitmoWorker',
];
for (const line of lines) {
  if (line.startsWith('function hitmoDelay')) { inBlock = false; continue; }
  if (wantStart.some((s) => line.startsWith(s))) { inBlock = true; keep.push(line); continue; }
  if (line.startsWith('function hitmoStreamHeaders')) { inBlock = false; continue; }
  if (line.startsWith('export default')) { inBlock = false; continue; }
  if (inBlock) keep.push(line);
}
// Trim down to the last closing brace of searchHitmoWorker.
const chunkRaw = keep.join('\n');
const chunk = chunkRaw.slice(0, chunkRaw.lastIndexOf('}') + 1);

// Stub fetch so each call returns the next pre-queued response.
const fetchCalls = [];
const nextResponses = [];
globalThis.fetch = async (url) => {
  fetchCalls.push(String(url));
  const next = nextResponses.shift();
  if (!next) throw new Error('no stub response for ' + url);
  if (next instanceof Error) throw next;
  return next;
};

const makeResponse = (body, ok, status, headers = {}) => ({
  ok,
  status,
  headers: new Headers(headers),
  text: async () => body,
});

// Build the module in an isolated scope so global fetch is used.
const factory = new Function('module', 'exports', `
  function hitmoDelay(ms) { return Promise.resolve(); }
  ${chunk}
  module.exports = { searchHitmoWorker };
`);
const mod = { exports: {} };
factory(mod, mod.exports);
const { searchHitmoWorker } = mod.exports;

// Force the mirror: main + turbo + translate all fail, mirror returns legacy HTML.
// In this run, mirror also fails, to prove the main-host path still works.
const html = readFileSync('/tmp/hitmox_search.html', 'utf8');
nextResponses.push(
  makeResponse('err', false, 502),
  makeResponse('err', false, 502),
  makeResponse('err', false, 502),
  makeResponse(html, true, 200),
);

const tracks = await searchHitmoWorker('kino');
const limit = Number(src.match(/HITMO_SEARCH_LIMIT\s*=\s*(\d+)/)[1]);
console.log('tracks:', tracks.length, '(limit', limit, ')');
if (tracks.length) {
  console.log('first:', JSON.stringify({
    title: tracks[0].title,
    artist: tracks[0].artist,
    bitrate: tracks[0].bitrate,
    duration: tracks[0].duration,
    download: tracks[0].downloadUrl,
    play: tracks[0].playUrl,
    sourceUrl: tracks[0].sourceUrl,
    mirrorSourceUrl: tracks[0].mirrorSourceUrl,
  }).slice(0, 500));
}
console.log('mirror was used:', fetchCalls.some((c) => c.includes('ru.hitmox.net/search?q=')));
console.log('fetch order:');
for (const c of fetchCalls) {
  const short = c.replace('https://translated.turbopages.org/proxy_u/ru-en.en/https/music.hitmo.net', '[turbo]')
                 .replace('https://music.hitmo.net', '[main]')
                 .replace('https://music-hitmo-net.translate.goog', '[translate]')
                 .replace('https://ru.hitmox.net', '[mirror]');
  console.log('  ', short);
}
process.exit(0);
