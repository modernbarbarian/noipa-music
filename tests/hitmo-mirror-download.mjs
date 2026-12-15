// Force the mirror's download path: the worker should 302-follow ru.hitmox.net
// /get/... to the *.deliciousoranges.com CDN and return audio.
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
  'const HITMO_DOWNLOAD_HOST_RE',
  'const HITMO_CORS_HEADERS',
  'function hitmoStreamHeaders',
  'function hitmoJsonResponse',
  'function jsonResponse',
  'function hitmoOptionsResponse',
  'function isAllowedHitmoAudioUrl',
  'function hitmoContentType',
  'function isHitmoAudioContentType',
  'function isHitmoIncompatibleContentType',
  'async function handleHitmoDownload',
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

// Stub fetch: first call returns 302 to CDN, second returns audio/mpeg 200.
const fetchCalls = [];
globalThis.fetch = async (url, opts) => {
  fetchCalls.push({ url: String(url), method: opts?.method || 'GET' });
  if (String(url).startsWith('https://ru.hitmox.net/get/')) {
    return {
      ok: false, status: 302,
      headers: new Headers({ location: 'https://cdn20.deliciousoranges.com/s1/get/cuts/a4/32/x_b128f0d221.mp3' }),
      body: null,
    };
  }
  // CDN redirect target
  return {
    ok: true, status: 200,
    headers: new Headers({
      'content-type': 'audio/mpeg',
      'content-length': '3892860',
      'accept-ranges': 'bytes',
    }),
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00]));
        controller.close();
      },
    }),
  };
};

const factory = new Function('module', 'exports', `
  function hitmoDelay(ms) { return Promise.resolve(); }
  ${chunk}
  module.exports = { handleHitmoDownload };
`);
const mod = { exports: {} };
factory(mod, mod.exports);
const { handleHitmoDownload } = mod.exports;

// The URL the worker would get from /hitmo-download?url=...
const targetUrl = 'https://ru.hitmox.net/get/cuts/a4/32/a432803e5a899db7d86e64b648414262/76248225/THE_DAWLESS_KASSETA_-_KINO_b128f0d221.mp3';
const req = new Request(`https://noipa.test/hitmo-download?url=${encodeURIComponent(targetUrl)}`, { method: 'GET' });
const res = await handleHitmoDownload(req, new URL(req.url));
const text = await res.text().catch(() => '');
console.log('status:', res.status);
console.log('content-type:', res.headers.get('content-type'));
console.log('body bytes:', text.length, 'preview:', JSON.stringify(text.slice(0, 60)));
console.log('fetch calls:', fetchCalls.map((c) => c.url));
process.exit(0);
