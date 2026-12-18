# Research: Fix Universal Search Playback and Downloads

**Date**: 2026-12-18

## R1. Why does Hitmo playback/download hang after ~20 KB?

- **Finding**: `handleHitmoDownload` in `cloudflare-worker/src/index.js` returns `new Response(upstream.body, { status, headers })` with copied `Content-Length`. Direct tests showed HTTP 200/206 headers with correct length but body stops after ~17–22 KB; Node fetch also stalled at ~22 KB. JSON responses >50 KB similarly stall when streaming uncompressed, while buffered small responses complete (`/proxy-audio` already uses `await response.arrayBuffer()` and works).
- **Root cause**: returning an upstream `ReadableStream` directly from a Cloudflare Worker with a copied fixed `Content-Length` stalls at the edge for larger bodies.
- **Decision**: fully buffer the upstream audio (`await upstream.arrayBuffer()`) before constructing the response, recompute `Content-Length` from the buffer and keep all other headers. Audio files are a few MB, well within Worker memory, and this matches the working `/proxy-audio` implementation. Timeouts remain active until the buffer is complete.
- **Alternatives**: `TransformStream` piping / `FixedLengthStream` could stream with lower startup latency, but reintroduce edge-streaming uncertainty; not chosen until proven stable.

## R2. Why do Internet Archive results fail?

- **Finding**: `searchInternetArchive` fabricates `https://archive.org/download/${identifier}/${identifier}_v2.mp3`. Tested identifiers from queries "nirvana" and "kino": every URL redirected to `dn*.archive.org` and returned HTTP 404. Metadata API (`https://archive.org/metadata/<id>`) lists real files such as `Smells Like Teen Spirit... .mp3`, `01.mp3`, `*.ogg`.
- **Decision**: after advancedsearch returns docs, fetch item metadata (bounded concurrency + module cache) and choose a public playable audio file, preferring MP3 and higher bitrate. Build the download URL with the real file name (slash-preserving URI encoding). Skip items with no public audio file. Set actual quality/size where available.

## R3. Why do HitmoX results fail to play/download?

- **Finding**: `/hitmo-search?source=hitmox` returns 48 tracks quickly via Yandex Turbo, with audio URLs rewritten to `https://ru.hitmox.net/get/...`. `ru.hitmox.net` and `hitmon.me` connect to IPs but stall at TLS handshake locally; `/hitmo-download` returns 502 for those URLs. Search still succeeds, so the UI advertises tracks whose audio host is unreachable.
- **Decision**: keep HitmoX in search results, but when its audio is requested, search for an equivalent track in working sources (Hitmo and Zaycev first) and play/download that instead. Matching requires normalized title equality (or strong containment) and normalized artist similarity. If no match, return a readable unavailable error quickly.
- **Alternatives**: removing HitmoX from the source list (regresses feature 004 requirement); proxying via Turbo (Turbo only redirects audio to the unreachable host).

## R4. Do Zaycev and Openverse work?

- **Finding**: Zaycev search, filezmeta, play/download links and CDN stream all work with CORS `*` and return valid MP3. Openverse returns direct audio URLs on CORS-enabled hosts (Wikimedia `*`, Jamendo echo origin) that answer HEAD 200.
- **Decision**: no changes to Zaycev/Openverse URL resolution beyond preserving existing code paths.

## R5. Validation and timeouts

- **Finding**: `downloadUniTrack` already validates blob type and MP3 signature for Hitmo-like sources; playback closes the sheet on success.
- **Decision**: keep validation; ensure fallback resolution respects the active AbortSignal and a short timeout, and that errors re-enable download buttons and clear loaders.
