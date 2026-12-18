# Contract: Worker Audio Download

Endpoint: `GET|HEAD /hitmo-download?url=<encoded allowed audio URL>`

## Preconditions

- `url` must pass `isAllowedHitmoAudioUrl` (Hitmo CDN `[pd]\d+.hitmo.net` MP3; HitmoX `ru.hitmox.net` `/get/...` audio; allowed `*.deliciousoranges.com` CDN path).
- Only GET/HEAD allowed; OPTIONS returns 204 CORS preflight.

## Request/response behavior

- Range/conditional headers (`range`, `if-range`, `if-none-match`, `if-modified-since`) forwarded.
- Upstream retries/referrers unchanged; redirects only followed to allowlisted hosts.
- On final success:
  - GET buffers the complete upstream body before responding (no raw `upstream.body` return).
  - `Content-Length` is set to actual buffered byte length.
  - `Content-Type` is audio type, CORS `Access-Control-Allow-Origin: *`, expose `Content-Length, Content-Range, Accept-Ranges, ETag, Last-Modified, Content-Disposition, Content-Type`.
  - Status preserved: 200 full, 206 partial with `Content-Range`, 416 range not satisfiable with no body.
  - HEAD returns no body with headers.
- Unsupported upstream content type or unavailable upstream returns JSON error 502; 400 for invalid URL.

## Verification

- `GET` with `Range: bytes=0-200000` returns 206 and 200001 bytes completely.
- `GET` without range returns full MP3 (Content-Length matches bytes received) within timeout.
- `curl -I` HEAD returns 200/206 headers without body.
