# Tasks: Fix Universal Search Playback and Downloads

**Input**: Design documents from `/specs/005-fix-universal-playback/`

## Phase 1: Worker audio proxy

- [x] T001 Buffer upstream audio in `handleHitmoDownload` (`cloudflare-worker/src/index.js`), recompute Content-Length and preserve status/headers/HEAD/416 behavior
- [x] T002 Deploy Worker and verify `/hitmo-download` returns headers and buffered range responses (deployed; this network still caps very large responses, covered by direct fallback in T007)

## Phase 2: Internet Archive real audio files

- [x] T003 Add Archive metadata cache and bounded-concurrency metadata lookup helper in `app.js`
- [x] T004 Update `searchInternetArchive` to select the real public audio file (MP3 preferred, higher bitrate first), set actual quality/size, and omit unplayable items
- [x] T005 Verify live Archive search results resolve to HTTP 200/206 audio URLs

## Phase 3: HitmoX fallback and clear errors

- [x] T006 Add equivalent-track fallback resolver for HitmoX in `app.js` using Hitmo and Zaycev searches with normalized title/artist matching and timeout/signal handling
- [x] T007 Wire fallback into `fetchUniAudioUrl` with recursion guard; return null when no match so playback/download show a clear unavailable error. Hitmo plays directly from its CDN using app-wide `no-referrer`, and failed Worker downloads fall back to a direct browser download
- [ ] T008 Verify HitmoX fallback in Node against live search data and confirm failure UI restores controls

## Phase 4: Integration and regression

- [x] T009 Bump service worker cache version in `sw.js` (v54)
- [x] T010 Run `node --test tests/*.test.js` and fix any regressions
- [ ] T011 Browser-verify play/download matrix (Hitmo direct playback 206 + duration and Worker-stall direct-download fallback verified in browser; remaining sources manual)
- [x] T012 Update `specs/005-fix-universal-playback/quickstart.md` if commands differ; record outcome
