# Implementation Plan: Дополнительные источники обложек

**Branch**: `main` | **Date**: 2026-12-20 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/006-cover-art-sources/spec.md`

## Summary

Расширить поиск обложек в Noipa Music с одного iTunes на четыре открытых источника: iTunes (напрямую), Deezer, NetEase Cloud Music и MusicBrainz / Cover Art Archive. Последние три получают через новый endpoint Cloudflare Worker `/cover`, возвращающий нормализованных кандидатов. В `app.js` добавить нормализованную оценку совпадения, последовательный fallback по включённым источникам и настройку переключения источников; в `index.html` — строки источников; поднять версию SW кэша.

## Technical Context

**Language/Version**: JavaScript ES2022 (browser), Cloudflare Worker module, Node 22 tests  
**Primary Dependencies**: none new  
**Storage**: `localStorage` key `noipa.coverSources`; IndexedDB `tracks.image` unchanged  
**Testing**: `node --test tests/*.test.js`; worker cover endpoint unit tests; browser verification via Playwright/browser tools  
**Target Platform**: mobile/web PWA + Cloudflare Worker  
**Performance Goals**: iTunes direct lookup < 1s; Worker cover lookup timeout 7s per upstream; sequential fallback only on miss  
**Constraints**: no API keys, open sources only, existing iTunes behavior and “download all covers” flow preserved  
**Scale/Scope**: Worker route `/cover`; app.js cover sourcing (~150 lines); index.html settings rows; sw.js bump

## Constitution Check

| Principle | Gate | Status |
|---|---|---|
| I. Local library first | Only URL stored in existing track.image; library remains local | PASS |
| II. Safe external integration | New cover sources are isolated read-only adapters with timeouts; failures don't modify library | PASS |
| III. No credentials stored | All sources are open keyless APIs | PASS |
| IV. No DRM bypass | Public search metadata only | PASS |
| V. Progressive enhancement / fallback | Sequential fallback across sources; clear failure behavior, empty candidate list | PASS |

No violations.

## Project Structure

```text
specs/006-cover-art-sources/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
├── checklists/
│   └── requirements.md
└── contracts/
    └── worker-cover.md

cloudflare-worker/src/index.js   # GET /cover for deezer, netease, musicbrainz
app.js                           # source list, scoring, sequential search, settings label
index.html                       # source rows + note in coverArtSheet
styles.css                       # reuse existing styles (no change likely)
sw.js                            # bump CACHE
tests/worker-cover.test.js       # worker endpoint tests
```

## Phase 0 — Research

- iTunes Search API: already working directly in browser, no key, `artworkUrl100` → `600x600bb`.
- Deezer API: no key; `GET https://api.deezer.com/search?q=...&limit=5` returns `album.cover_big/cover_xl`; no browser CORS, rate-limited per IP. Proxy through Cloudflare Worker.
- NetEase Cloud Music: existing worker already uses `https://music.163.com/api/cloudsearch/pc?s=...&type=1&limit=5&offset=0` for lyrics; songs include `al.picUrl`; supports Russian (Ария → «Небо тебя найдёт») and English (Midge Ure). Normalize `http:` → `https:`.
- MusicBrainz: open search `https://musicbrainz.org/ws/2/recording/?query=...&limit=4&fmt=json&inc=releases` with required custom User-Agent; returns release-group MBIDs. Cover Art Archive image `https://coverartarchive.org/release-group/{mbid}/front-500`; verify availability with HEAD before returning.
- Alternatives rejected: Last.fm / Fanart.tv / Discogs need API keys or accounts; Wikipedia pageimages has poor album/song coverage and non-free covers missing; Openverse not an album cover catalogue.

## Phase 1 — Design

- `data-model.md`: normalized candidate fields; cover source setting.
- `contracts/worker-cover.md`: `GET /cover?source=deezer|netease|musicbrainz&q=...` response shape and errors.
- `quickstart.md`: deploy Worker, curl checks for all sources, node tests, browser settings check.

## Implementation Notes

1. Worker:
   - Add `coverError`, `trimCoverParam`, `handleDeezerCover`, `handleNeteaseCover`, `handleMusicBrainzCover`, `handleCover`, route in `fetch`, method handling + OPTIONS already generic.
   - `handleNeteaseCover`: query `q` or `track_name + artist_name`, search `cloudsearch/pc`, map `mapNeteaseSong` + `al.picUrl` → https; filter image.
   - `handleDeezerCover`: `https://api.deezer.com/search?q=...&limit=5`, map `title`, `artist.name`, `album.title`, `album.cover_xl || cover_big || cover_medium`.
   - `handleMusicBrainzCover`: search `recording` with Lucene query `recording:"title" AND artist:"artist"` (or `q`); `inc=releases`; collect release-group ids and release titles; check up to 3 unique CAA `front-500` URLs via HEAD with timeout; return verified candidates.
   - Return `{ source, candidates }` or `{ error, candidates: [] }` with status 400/502; timeout 7s.
2. App:
   - `COVER_SOURCES_DEFAULT = ['itunes', 'netease', 'deezer', 'musicbrainz']`
   - `COVER_SOURCE_LABELS = { itunes: 'iTunes', netease: 'NetEase', deezer: 'Deezer', musicbrainz: 'MusicBrainz' }`
   - Normalize text (lowercase, ё→е, strip non letter/digit), scoring candidate title/artist; threshold ≥ 8.
   - `searchCoverArt(track)`: canonical order over enabled; source-specific fetchers:
     - iTunes direct (existing).
     - Worker `/cover` for netease/deezer/musicbrainz via `resolveUniWorkerBase()`, cache base per call; `fetch` with `AbortController` timeout 7000ms.
   - Score all candidates per source, return first with score ≥ 8; otherwise continue; return `''`.
   - Keep `applyCoverArtToTrack`, `fetchCoverArtAll`, auto-fetch on first play unchanged.
3. Settings UI:
   - Add source rows for deezer, netease, musicbrainz in `#coverArtSheet` alongside itunes.
   - Update note to reflect open sources; keep status label logic generic via `COVER_SOURCE_LABELS`.
4. SW: bump `CACHE` to `music-player-v65`.
5. Tests:
   - Add `tests/worker-cover.test.js` mocking `globalThis.fetch`: Deezer mapping, NetEase mapping (including http→https), MusicBrainz+CoverArtArchive availability filtering, unknown source 400, missing query 400, CORS header.
   - Run `node --test tests/*.test.js`.
6. Verify:
   - Deploy Worker (`cd cloudflare-worker && npx wrangler deploy`).
   - curl `/cover` for `Ария Небо` and `Midge Ure The Man Who Sold the World` on each source; confirm non-empty image URLs return 200.
   - Open app in browser; settings shows 4 source rows; toggle persists; “Загрузить все обложки” finds covers via non-iTunes source when only that enabled.
