# Contract: Worker endpoints

Base: `https://noipa-audio-proxy.tuktarev99danil.workers.dev`

## `GET /`

Health. `200`:

```json
{ "ok": true, "service": "noipa-audio-proxy", "pipedMirrors": 5, "invidiousInstances": 3 }
```

## `GET /hitmo-search?q=<query>`

Searches Hitmo and HitmoX independently and merges both.

- `200`: `{ "tracks": Track[] }` (max 10, at least a third from HitmoX when it answers)
- `400`: query empty or longer than 200 chars
- `502`: both catalogues failed `{ "error": "Hitmo search failed", "tracks": [] }`

Track:

```json
{
  "id": "hitmo-80463586",
  "sourceName": "HitmoX",
  "title": "kino",
  "artist": "Real girl",
  "duration": 0,
  "qualityKbps": 0,
  "image": "https://statcore.hitmcdn.com/cover/8de/560/526863.jpg",
  "downloadUrl": "https://ru.hitmox.net/get/music/...mp3",
  "playUrl": "https://ru.hitmox.net/get/music/...mp3",
  "sourceUrl": "https://ru.hitmox.net/"
}
```

Rules: HitmoX tracks have `sourceName: "HitmoX"`; HitmoX is never described as a mirror; audio URLs pass the allowlist (`ru.hitmox.net`, `*.deliciousoranges.com`, `*.hitmo.net`).

## `GET /hitmo-download?url=<encoded mp3 url>`

Streams a Hitmo/HitmoX MP3 with CORS, `Range` support and `Content-Disposition`. `403` when the URL fails the allowlist.

## `GET /proxy-audio?url=<encoded audio url>`

Streams a YouTube/Piped/Invidious audio stream with CORS. `400` without `url`.

## Errors

All endpoints return JSON errors for 4xx/5xx and include `Access-Control-Allow-Origin: *`.
