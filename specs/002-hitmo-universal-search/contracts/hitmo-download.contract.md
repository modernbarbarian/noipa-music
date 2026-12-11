# Contract: `GET /hitmo-download`

## Purpose

Proxy an exposed Hitmo MP3 URL to a browser client with CORS, `Content-Type`, `Content-Disposition`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `Range`, `ETag`, `Last-Modified`, streaming. Narrowly scoped allowlist; **not** an open proxy. The app separately validates non-empty MP3 before adding to library.

## Request

```http
GET /hitmo-download?url=<encoded-URL> HTTP/1.1
Range: bytes=0-99
```

- `url`: required absolute `https` URL returned by Hitmo `play` or `download`. 
- `URL` `https://p1.hitmo.net/L3QvMzU5MjQxNy90cmFjay5tcDM=.mp3` sample `play`. 
- `URL` `https://d1.hitmo.net/L3QvMzU5MjQxNy9UZXN0IC0gVGVzdCAoaGl0bW8ubmV0KS5tcDM=.mp3` sample `download`. 
- `Range` optional HTTP byte range; forward unchanged if present. Also `If-Range`, `If-None-Match`, `If-Modified-Since` optional. `Range bytes=0-99` known `206`; `Content-Range=bytes 0-99/4639872`. 
- `OPTIONS` returns `204` + `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods: GET, HEAD, OPTIONS`, `Access-Control-Allow-Headers: Content-Type, Range`, `Access-Control-Expose-Headers`. 
- `HEAD` optional; forwards headers no body. 
- No `POST`. 

## URL validation

Accept only if **all**:

- `protocol === 'https:'`. 
- `hostname` lowercased is `p1.hitmo.net`, `d1.hitmo.net`, `p2.hitmo.net`, `d2.hitmo.net`, or regex `/^[pd]\d+\.hitmo\.net$/`. 
- `pathname` lowercased ends `.mp3`. 
- No `username`, `password`, `hash`. `search` not needed but not a blocker. 
- Host `music.hitmo.net`, `s1.hitmo.net`, `hitmo.net`, `evil.com`, `d1.hitmo.net.evil.com`, `d1.evil...`, `p1.hitmo.net@evil`, `javascript:`, `data:`, `file:`, `http:`, localhost, IP, redirects to disallowed hosts? 

### Redirect policy

Cloudflare `fetch` follows redirects by default. To preserve allowlist, either `redirect:'manual'` + reject `3xx` + revalidate `Location`, or `redirect:'follow'` + validate final URL if runtime exposes `response.url`. Minimum: reject redirect responses (`3xx`) or revalidate `Location`. Never let a validated URL redirect to arbitrary host. No open proxy. Hitmo sample does not require redirects. 

### Content-Type validation

- Reject `Content-Type` `video/*`. 
- Accept `audio/mpeg`, `audio/mp3`, `audio/*`. 
- Accept `application/octet-stream` only if final app verifies MP3 signature; but prefer reject unless Hitmo uses it. 
- Reject `text/html`, `application/json`, `Content-Type=''`, if known `Content-Type` incompatible. 
- Content `Content-Type=audio/mpeg` verified. 
- App verifies MP3 signature `ID3` or `0xFF 0xE0...`, which includes Hitmo `ff fa 94 60`. 

## Upstream request

```http
GET <validated-hitmo-url>
Accept: audio/mpeg,audio/*;q=0.9,*/*;q=0.1
User-Agent: ...
Referer: https://music.hitmo.net/
Range: <client Range if present>
```

- No `Cookie`, `Authorization`, `Next-Action`, `Origin`, `Referer` override from client. `Referer=https://music.hitmo.net/` harmless. 
- `credentials` omitted. 
- `AbortController` + timeout. 
- No `Range: bytes=0-` forced if client range exists; no need for `Range: bytes=0-` at all. 
- No body conversion `arrayBuffer`; stream `response.body`. 

## Success

- Status `200` or `206`; `416` error/status forwarded without audio. 
- `Content-Type: audio/mpeg`. 
- `Content-Disposition` upstream `attachment; filename="Test - Test (hitmo.net).mp3"`; copy. If absent `attachment; filename="<safe title>.mp3"` only if known; not required. 
- `Content-Length` actual upstream value. Full `4639872`; `Range bytes=0-99` `100`. Not hardcoded. 
- `Content-Range` upstream `bytes 0-99/4639872`. 
- `Accept-Ranges: bytes`. 
- `ETag`, `Last-Modified`. 
- `Cache-Control` upstream if present; otherwise `no-store`. 
- `Access-Control-Allow-Origin:*`. 
- `Access-Control-Allow-Methods`. 
- `Access-Control-Expose-Headers`. 
- No video. No empty file insertion app-side. No fabricated audio. 

## Errors

```json
{ "error": "url parameter required" }
{ "error": "URL is not allowed" }
{ "error": "Upstream returned 404" }
{ "error": "Proxy failed: ..." }
```

- `400` missing `url`, invalid `url`, disallowed host/protocol/path/content-type. 
- `403` disallowed host if preferred. 
- `404` `url parameter required`? `400` preferred; `404` not found. 
- `502` upstream `!ok`, timeout, network error. 
- `416` `416`. 
- `500` unexpected. 
- All errors `Content-Type=application/json`, `Access-Control-Allow-Origin:*`, no secrets in message. 
- App shows `Не удалось скачать трек`, creates no record. 

## Frontend `downloadUniTrack` requirements

- `fetch(worker + '/hitmo-download?url=' + encodeURIComponent(targetUrl), {credentials:'omit', signal})`. 
- For Hitmo `fetchUniAudioUrl(track,signal,'download')`. 
- `res.ok`; `Content-Type` check no `video/*`; `Blob` `size>0`; `hasMp3BlobSignature`. 
- `saveDownloadedFile(blob, downloadName, 'uni')`. 
- `saveConvertedAudioRecord` or `db.put` + `renderLibrary`. 
- `STORE_BLOBS` key `record.id`. 
- `renderLibrary`. 
- No broken `STORE_TRACKS`. 
- `UNI_STATE.activeDownloads`. 

## Requirement traceability

- FR-005 listen. 
- FR-006 download. 
- FR-007 local library. 
- FR-008 local track fields. 
- FR-009 offline. 
- FR-010 save/download + share. 
- FR-011 no broken records. 
- FR-012 no DRM / unavailable / restricted. 
- FR-018 no YouTube. 
- Constitution safe external source + no restriction bypass. 
