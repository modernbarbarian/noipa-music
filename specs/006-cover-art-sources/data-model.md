# Data Model

## CoverSource

| Field | Type | Values / constraints |
|---|---|---|
| id | string | `itunes`, `netease`, `deezer`, `musicbrainz` |
| label | string | iTunes, NetEase, Deezer, MusicBrainz |
| enabled | boolean | derived from localStorage `noipa.coverSources`; at least one `true`; default all `true` |
| order | number | fixed priority `itunes` → `netease` → `deezer` → `musicbrainz` |

## CoverCandidate

| Field | Type | Notes |
|---|---|---|
| source | string | one of CoverSource.id |
| title | string | required, trimmed |
| artist | string | trimmed; may be empty |
| album | string | trimmed; may be empty |
| duration | number | seconds, optional / 0 unknown |
| image | string | required; absolute `https://` URL of cover image |

## Track.image

Existing string field on local library track; set once by `applyCoverArtToTrack` / `fetchCoverArtAll` when empty. Never overwritten.

## Worker `/cover` request

Query: `source` (`deezer` | `netease` | `musicbrainz`), `q` (free query / NetEase search text), `track_name`, `artist_name`, `artist`, `title`, optional `limit` (1..10, default 5).

## Worker `/cover` response

`200`: `{ "source": "<source>", "candidates": CoverCandidate[] }`  
Error: `{ "error": "<message>", "candidates": [] }` with status `400` (bad source/missing q) or `502` (upstream).
CORS: `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=3600` (errors no-store optional).
