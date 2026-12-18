# Quickstart: Fix Universal Search Playback and Downloads

## Deploy Worker

```bash
cd cloudflare-worker
npx wrangler deploy
```

Health: `GET https://noipa-audio-proxy.tuktarev99danil.workers.dev/` → `ok: true`.

## Live Worker checks

```bash
# Hitmo search + full/range audio via Node
node --input-type=module - <<'JS'
const base = 'https://noipa-audio-proxy.tuktarev99danil.workers.dev';
const data = await (await fetch(`${base}/hitmo-search?q=nirvana&source=hitmo`)).json();
const track = data.tracks[0];
console.log('track', track.title, track.downloadUrl);
const url = `${base}/hitmo-download?url=${encodeURIComponent(track.downloadUrl)}`;
const r = await fetch(url, { headers: { Range: 'bytes=0-200000' } });
const b = await r.arrayBuffer();
console.log('range', r.status, b.byteLength, r.headers.get('content-range'));
JS
```

Confirm status 206 and 200001 bytes, then no-range full fetch completes with MP3 signature `ID3` or `0xFF 0xFB`.

## Local app

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`, Universal Search: search `nirvana` and `кино`, play and download Hitmo, Zaycev, Internet Archive and Openverse results; confirm HitmoX result falls back or shows an error.

Hitmo playback uses the direct CDN URL from `<audio>`; `index.html` must keep `<meta name="referrer" content="no-referrer">` because the Hitmo CDN returns 403 when a browser sends a Referer. If the Worker stalls while downloading a Hitmo track, the app starts a direct browser download instead of storing the file in the library.

On networks where full Worker responses are throttled, verify the Worker search with `curl --compressed` (the gzipped JSON is small enough to pass where an uncompressed response stalls).

## Tests

```bash
node --test tests/*.test.js
```

## Verification outcome (2026-12-18)

- Worker tests cover buffered range responses: 19/19 tests pass.
- Live Hitmo CDN with `no-referrer`: browser `<audio>` loads metadata (`audio/mpeg`, 206, duration 191.87 s).
- Worker stall fallback verified in the browser: `fetchUniAudioBlob` catches the timeout and selects the direct Hitmo URL for browser download.
- The local network throttles large `workers.dev` responses after about 24 KB per connection; direct CDN playback/download avoids that path.
