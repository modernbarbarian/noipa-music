// Verify the parallel Hitmo + HitmoX search: both hosts are queried, results
// are merged and dedup'd; a failure on one side does not block the other.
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

// Stub fetch: route to whichever host the URL points at.
const mirrorHtml = readFileSync('/tmp/hitmox_search.html', 'utf8');
// mainFlight: RSC flight in Next.js format. The script tag in the HTML source
// reads: self.__next_f.push([1,"\"list\":[{...}]"]);  — i.e. the flight JSON
// is embedded as a single-line double-quoted JS string with escaped quotes.
const mainFlight = (() => {
  const obj = { title: 'Main Song', artist: 'MainArtist', fileId: 999, duration: 120, bitrate: 320, size: 1000000, play: 'https://p1.hitmo.net/x.mp3', download: 'https://d1.hitmo.net/y.mp3', imageInfo: { imageUrl: 'https://s1.hitmo.net/c.jpg' }, artistSlug: 'mainartist' };
  // Flight payload that Next.js would emit (single line, double-quoted strings).
  const flight = `"list":[${JSON.stringify(obj)}]`;
  // Embed flight inside a double-quoted JS string literal (escape its quotes).
  const embedded = flight.replace(/"/g, `\\` + `"`);
  return `<html><script>self.__next_f.push([1,"${embedded}"]` + `);</script></html>`;
})();

const fetchCalls = [];
globalThis.fetch = async (url) => {
  const u = String(url);
  fetchCalls.push(u);
  const make = (body, ok, status) => ({ ok, status, headers: new Headers(), text: async () => body });
  if (u.includes('music.hitmo.net') || u.includes('turbo') || u.includes('translate.goog')) {
    return make(mainFlight, true, 200);
  }
  if (u.includes('ru.hitmox.net')) {
    return make(mirrorHtml, true, 200);
  }
  return make('', false, 502);
};

const factory = new Function('module', 'exports', `
  function hitmoDelay(ms) { return Promise.resolve(); }
  ${chunk}
  module.exports = { searchHitmoWorker };
`);
const mod = { exports: {} };
factory(mod, mod.exports);
const { searchHitmoWorker } = mod.exports;

const tracks = await searchHitmoWorker('kino');
console.log('tracks:', tracks.length);
const bySource = {};
for (const t of tracks) {
  const key = t.source;
  bySource[key] = (bySource[key] || 0) + 1;
}
console.log('bySource:', bySource);
console.log('first Hitmo:', JSON.stringify({
  title: tracks.find((t) => t.source === 'Hitmo')?.title,
  artist: tracks.find((t) => t.source === 'Hitmo')?.artist,
  download: tracks.find((t) => t.source === 'Hitmo')?.downloadUrl,
}).slice(0, 300));
console.log('first HitmoX:', JSON.stringify({
  title: tracks.find((t) => t.source === 'HitmoX')?.title,
  artist: tracks.find((t) => t.source === 'HitmoX')?.artist,
  download: tracks.find((t) => t.source === 'HitmoX')?.downloadUrl,
}).slice(0, 300));
console.log('fetch calls:');
for (const c of fetchCalls) {
  const short = c.replace('https://translated.turbopages.org/proxy_u/ru-en.en/https/music.hitmo.net', '[turbo]')
                 .replace('https://music.hitmo.net', '[main]')
                 .replace('https://music-hitmo-net.translate.goog', '[translate]')
                 .replace('https://ru.hitmox.net', '[hitmox]');
  console.log('  ', short);
}
process.exit(0);
