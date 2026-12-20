# Worker Contract: GET /cover

Returns normalized cover-art candidates from open music catalogues.

## Request

```
GET /cover?source=<deezer|netease|musicbrainz>&q=<query>
# NetEase / MusicBrainz may instead send:
GET /cover?source=...&track_name=<title>&artist_name=<artist>
# MusicBrainz alias params:
GET /cover?source=musicbrainz&title=<title>&artist=<artist>
```

- `source` required, lower-case; unknown → 400.
- `q` required for `deezer`/`netease` (or `track_name`); for `musicbrainz` `title`/`track_name` required; infer `q` from `track_name + artist_name` when omitted.
- Non-GET → 405.
- OPTIONS preflight handled by global CORS block.

## Response 200

```json
{
  "source": "deezer",
  "candidates": [
    {
      "source": "deezer",
      "id": "123",
      "title": "The Man Who Sold the World (2010 Remaster)",
      "artist": "Midge Ure",
      "album": "The Man Who Sold the World",
      "duration": 265,
      "image": "https://cdn-images.dzcdn.net/images/cover/.../500x500-000000-80-0-0.jpg"
    }
  ]
}
```

Candidate rules:
- `image` MUST be non-empty `https://` URL.
- NetEase `http://` URLs normalized to `https://`.
- MusicBrainz candidates only returned if Cover Art Archive image responds OK to HEAD (`front-500`); max 4 candidates.
- `duration` seconds number or 0.
- Public headers: `Access-Control-Allow-Origin: *`, `Content-Type: application/json`, `Cache-Control: public, max-age=3600`.

## Errors

| Status | Body | When |
|---|---|---|
| 400 | `{error: "...", candidates: []}` | unknown/missing source or query |
| 405 | `{error: "Method not allowed", candidates: []}` | non-GET |
| 502 | `{error: "<upstream> failed: ...", candidates: []}` | upstream fetch failed after timeout |

Upstream timeout 7000 ms. Worker must not throw on JSON parse failure; return 502 with empty candidates.

## Client behavior

- App tries enabled sources in canonical order: `itunes`, `netease`, `deezer`, `musicbrainz`.
- iTunes: direct `https://itunes.apple.com/search?term=...&media=music&limit=5`.
- Other sources: `${workerBase}/cover?source=...&q=...` (MusicBrainz: `title`, `artist` params) with 7s AbortController timeout.
- Match score: normalized title exact +10 / include +5; artist exact +8 / include +3; threshold 8. Missing artist: title exact +8 or include +4 (threshold 6) accepted.
- First enabled source with a candidate meeting threshold wins; network/timeout/parse failure skips to next source silently.
- No source matched → `''`; `fetchCoverArtAll` reports «Обложки не найдены».
