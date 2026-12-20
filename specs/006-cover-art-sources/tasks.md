# Tasks: Дополнительные источники обложек

**Input**: spec/plan in `/specs/006-cover-art-sources/`

## Phase 1: Worker cover sources

- [X] T001 [US2] Add `coverError` / `trimCoverParam` and cover handlers for Deezer, NetEase and MusicBrainz/Cover Art Archive in `cloudflare-worker/src/index.js`
- [X] T002 [US2] Route `GET /cover?source=...` in Worker `fetch` (including OPTIONS/method handling) and return CORS JSON
- [X] T003 [US2] Add `tests/worker-cover.test.js` covering mapping, HTTPS normalization, CAA filtering, errors and CORS

## Phase 2: App cover lookup and settings

- [X] T004 [US1] Update cover source constants/labels in `app.js` and expose all four sources as enabled by default
- [X] T005 [US1] Add Deezer, NetEase and MusicBrainz rows to `#coverArtSheet` in `index.html`
- [X] T006 [US2] Implement normalized cover scoring and Worker-backed source fetchers in `app.js`; sequential fallback in `searchCoverArt`
- [X] T007 [US1] Update settings status rendering for all source labels
- [X] T008 [US2] Add per-source timeout and graceful skip on Worker/network/parse failures
- [X] T009 [US2] Bump service worker cache version in `sw.js`
- [X] T010 [US2] Update `cloudflare-worker/README.md` with `/cover` endpoint docs

## Phase 3: Verification

- [X] T011 Run `node --test tests/*.test.js`
- [X] T012 Deploy Worker and curl-verify Deezer, NetEase and MusicBrainz cover responses for Russian and English test tracks
- [X] T013 Browser-verify settings toggles, single-source lookup (each source) and “Загрузить все обложки”
