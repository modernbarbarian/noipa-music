# Research

## Source comparison

| Source | Auth | Coverage (RU/EN) | Browser CORS | Decision |
|---|---|---|---|---|
| iTunes Search API | none | good | works (existing) | keep direct |
| Deezer API | none | very good | no / rate-limited | add via Worker `/cover?source=deezer` |
| NetEase Cloud Music search | none | very good, especially RU→CN catalog | no | add via Worker `/cover?source=netease`; existing lyrics API pattern |
| MusicBrainz + Cover Art Archive | none, User-Agent required | good for albums | MusicBrainz CORS `*`; CAA `*` | add via Worker `/cover?source=musicbrainz` with HEAD verification and cache |
| Last.fm / Fanart.tv / Discogs | API key/token | good | requires key | reject (no credentials policy) |
| Wikipedia pageimages | none | poor album covers | yes | reject (infobox non-free images unavailable) |
| Openverse | none | not album catalogue | yes | reject |

## Deezer status

Direct `curl api.deezer.com` from this machine returned `403 Access Denied` (Akamai) after a few requests; Cloudflare Worker egress is a separate IP and will be verified after deploy. If Worker also reports quota error, app skips Deezer and continues with other sources. Response mapping: `data[].title`, `artist.name`, `album.title`, `album.cover_xl || cover_big || cover_medium`.

## NetEase status

Verified locally with `music.163.com/api/cloudsearch/pc`:
- `Ария Небо` → «Небо тебя найдёт — Ария», cover `http://p1.music.126.net/I-CxWHiZfL1dA6xGlde7tg==/603631883656009.jpg` (HTTPS returns 200).
- `Midge Ure The Man Who Sold the World` → multiple tracks with `p2.music.126.net` covers.
Existing Worker uses the same API and Referer/User-Agent headers for lyrics. Search endpoint: `/api/cloudsearch/pc?s=...&type=1&limit=5&offset=0`.

## MusicBrainz / Cover Art Archive

- Search recording: `https://musicbrainz.org/ws/2/recording/?query=recording:"..."%20AND%20artist:"..."&limit=4&fmt=json&inc=releases`.
- Release group id located at `release.release-group.id`; image: `https://coverartarchive.org/release-group/{mbid}/front-500`.
- Verified CAA returns `307 → 302 → 200 image/jpeg` with `Access-Control-Allow-Origin: *`; 404 when absent.
- MusicBrainz rate limit ~1 req/s per IP; Worker should cache responses (`caches.default` not necessary if app caches found track image) and handle 503 gracefully. Custom User-Agent required.
- Test query for Midge Ure returned release group `e6e42760-ef84-3c44-8a41-e1667d29d6dc` with valid CAA image.

## App architecture notes

- Cover art helpers live in `app.js` around lines 950–1085.
- Worker base resolves via `resolveUniWorkerBase()` (worker-transport.js picks available alternate port).
- Existing cover source settings: `COVER_SOURCES_KEY = 'noipa.coverSources'`, `COVER_SOURCES_DEFAULT`, rows `[data-cover-source]` in `#coverArtSheet`.
- Existing `toggleCoverSource` blocks disabling last enabled source.
- Service worker current cache: `music-player-v64`.
