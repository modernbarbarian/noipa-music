// Force the main-host path: only the main host returns a valid flight/HTML,
// others fail. Verifies we didn't break the original flow.
import { readFileSync } from 'node:fs';

const src = readFileSync('cloudflare-worker/src/index.js', 'utf8');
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
const chunkRaw = keep.join('\n');
const chunk = chunkRaw.slice(0, chunkRaw.lastIndexOf('}') + 1);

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
  ok, status, headers: new Headers(headers), text: async () => body,
});

// A minimal flight-format body so hitmoHtmlItems can parse it.
const flightHtml = (() => {
  const obj = { title: 'Main Song', artist: 'MainArtist', fileId: 999, duration: 120, bitrate: 320, size: 1000000, play: 'https://p1.hitmo.net/x.mp3', download: 'https://d1.hitmo.net/y.mp3', imageInfo: { imageUrl: 'https://s1.hitmo.net/c.jpg' }, artistSlug: 'mainartist' };
  const flight = `"list":[${JSON.stringify(obj)}]`;
  const embedded = flight.replace(/"/g, `\\` + `"`);
  return `<html><script>self.__next_f.push([1,"${embedded}"]` + `);</script></html>`;
})();

nextResponses.push(
  makeResponse(flightHtml, true, 200), // main host succeeds immediately
);

const factory = new Function('module', 'exports', `
  function hitmoDelay(ms) { return Promise.resolve(); }
  ${chunk}
  module.exports = { searchHitmoWorker };
`);
const mod = { exports: {} };
factory(mod, mod.exports);
const { searchHitmoWorker } = mod.exports;

const tracks = await searchHitmoWorker('main');
console.log('tracks:', tracks.length);
if (tracks[0]) {
  console.log('first:', JSON.stringify({
    title: tracks[0].title, artist: tracks[0].artist,
    bitrate: tracks[0].bitrate, duration: tracks[0].duration,
    download: tracks[0].downloadUrl,
    sourceUrl: tracks[0].sourceUrl,
  }).slice(0, 300));
}
console.log('mirror used:', fetchCalls.some((c) => c.includes('ru.hitmox.net')));
console.log('fetch calls:', fetchCalls);
process.exit(0);
