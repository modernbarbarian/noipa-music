# Tasks: Hitmo Direct-First Audio

**Input**: Design documents from `/Users/darinka/noipa-music-main/specs/019-hitmo-direct-audio/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/audio-delivery-contract.md

**Tests**: Unit tests are included for the pure helper per plan/quickstart; HTTP/audio integration checks are manual browser checks.

**Organization**: Tasks grouped by user story. US1 (direct-first playback) is MVP; US2 (downloads) follows.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Register the new helper in the page and service worker without changing behavior yet.

- [X] T001 Create `hitmo-audio.js` UMD shell exporting the contract constants and empty/placeholder API from `specs/019-hitmo-direct-audio/contracts/audio-delivery-contract.md`
- [X] T002 [P] Include `./hitmo-audio.js` before `./app.js` in `index.html`
- [X] T003 [P] Bump `CACHE` in `sw.js` from `music-player-v68` to `music-player-v69` and add `./hitmo-audio.js` to `ASSETS`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure URL validation and candidate ordering used by both stories.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 Implement `isAllowedDirectAudioUrl(url)` in `hitmo-audio.js` validating `AudioCandidate.url` and `AudioCandidate.kind` direct-host rules from `specs/019-hitmo-direct-audio/data-model.md` (Hitmo host/path `.mp3`; HitmoX `ru.hitmox.net` / `www.ru.hitmox.net` `/get/music/|/get/cuts/` `.mp3|.flac|.ogg`; `cdn*.deliciousoranges.com` allowed paths ending `.mp3`)
- [X] T005 Implement source detection and URL selection in `hitmo-audio.js`: `isHitmoTrack`, `isHitmoXTrack`, `isHitmoLikeTrack`, `directAudioUrl(track, prefer)`, and `selectWorkerTarget(track, prefer)` using `AudioCandidate.source` / `AudioCandidate.url`
- [X] T006 Implement candidate builders in `hitmo-audio.js`: `buildAudioCandidates` and `buildDownloadCandidates` producing direct-first then `${workerBase}/hitmo-download?url=...` proxy candidates per `contracts/audio-delivery-contract.md`; export `DIRECT_PLAY_TIMEOUT_MS = 4500` and `DIRECT_DOWNLOAD_CONNECT_TIMEOUT_MS = 6000`
- [X] T007 [P] Create `tests/hitmo-audio.test.js` covering allowed/rejected direct URLs, Hitmo/HitmoX candidate ordering, download candidate ordering, missing/invalid URLs, and worker target selection

**Checkpoint**: `node --test tests/hitmo-audio.test.js` passes and helper is loaded by the app.

---

## Phase 3: User Story 1 - Fast Hitmo playback (Priority: P1) 🎯 MVP

**Goal**: Hitmo/HitmoX playback streams from direct URL first and automatically falls back to proxy on error/timeout/stall.

**Independent Test**: Search a Hitmo and HitmoX track and tap Play; direct URL is used first when reachable, and with direct host blocked playback still falls back to proxy without user retry. Visualizer degrades to static fallback without stopping audio.

### Implementation for User Story 1

- [X] T008 [US1] Add async playback candidate resolution and bounded direct-start helper in `app.js` using `NoipaHitmoAudio.buildAudioCandidates`, `DIRECT_PLAY_TIMEOUT_MS`, `play()` promise timeout, and `error`/`waiting` listeners; return ordered playable candidates for Hitmo/HitmoX and existing `fetchUniAudioUrl` results for other sources
- [X] T009 [US1] Refactor `playUniTrack` in `app.js` to try candidates sequentially: direct candidate first, then proxy candidate; on timeout/error pause/reset audio and advance candidate; after HitmoX candidates fail call existing `findUniFallbackAudioUrl`; preserve existing loading/success/error UI messages and `renderPlayer` setup
- [X] T010 [US1] Update `directHitmoAudioUrl` in `app.js` to delegate to `NoipaHitmoAudio.directAudioUrl(track, 'download')` and ensure cross-origin direct playback keeps visualizer static fallback (`isAnalyzableSource` path unchanged)

**Checkpoint**: US1 works independently; playback falls back direct → proxy and existing visualizer/UI behavior is intact.

---

## Phase 4: User Story 2 - Faster Hitmo downloads (Priority: P2)

**Goal**: Downloads try direct fetch first, then proxy without HEAD preflight, preserve validation/persistence, and fall back to browser-native direct download when proxy fails.

**Independent Test**: Download a Hitmo and HitmoX track; no HEAD `/hitmo-download` request is made before proxy GET; direct-fetch failure falls back to proxy; downloaded track is validated, stored in IndexedDB, and appears in library; when proxy fails with a direct URL, browser-native download starts and message is shown.

### Implementation for User Story 2

- [X] T011 [US2] Refactor `downloadUniTrack` in `app.js` to use `NoipaHitmoAudio.buildDownloadCandidates` and `DIRECT_DOWNLOAD_CONNECT_TIMEOUT_MS`: try direct `fetchAudioBlobWithStallTimeout` candidate, then proxy candidate without HEAD preflight; preserve MIME/MP3 signature validation, IndexedDB track/blob persistence, `saveDownloadedFile`, and library update; return `DownloadResult.directDownload` / `DownloadResult.sourceUrl` / `DownloadResult.contentType` semantics per `specs/019-hitmo-direct-audio/data-model.md`
- [X] T012 [US2] Update `fetchUniAudioUrl` in `app.js` to remove the HEAD preflight for Hitmo proxy downloads and keep proxy URL resolution for playback/download while leaving search behavior unchanged
- [X] T013 [US2] Update proxy/blob failure handling in `app.js` (`fetchUniAudioBlob` / `downloadUniTrack` catch path) to trigger `triggerDirectAudioDownload(directUrl)` when a direct URL exists and report the existing "download started in browser" outcome; keep existing HitmoX equivalent-track fallback search for downloads

**Checkpoint**: US2 works independently; direct/proxy download flow preserves validation and library behavior.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Final verification and regression checks.

- [ ] T014 [P] Update `specs/019-hitmo-direct-audio/quickstart.md` if implementation introduces any API/timeout adjustments and add browser verification notes
- [X] T015 Run syntax checks (`node --check hitmo-audio.js`, `node --check app.js`, `node --check sw.js`), full unit suite (`node --test tests/*.test.js`), and `git diff --check`
- [ ] T016 Run manual browser validation from `quickstart.md` for Hitmo/HitmoX playback direct-first + blocked-host fallback, visualizer static fallback, download without HEAD preflight, library persistence, and offline library playback regression

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup; blocks US1 and US2.
- **US1 (Phase 3)**: Depends on Foundational; MVP.
- **US2 (Phase 4)**: Depends on Foundational; can be implemented after or in parallel with US1 only if edits to `app.js` are coordinated (same file, so sequential recommended).
- **Polish (Phase 5)**: Depends on US1 and US2.

### User Story Dependencies

- **US1 (P1)**: Independent after Phase 2.
- **US2 (P2)**: Independent after Phase 2; shares `app.js` with US1, so execute after US1.

### Within Each User Story

- Helper/contract tests before wiring.
- Pure selection logic before app integration.
- Playback flow (US1) before download flow (US2) to minimize `app.js` conflicts.

### Parallel Opportunities

- T002 and T003 can run in parallel with T001.
- T007 can be written in parallel with T004–T006 once the contract is fixed.
- T014 and T015 can run after implementation; T016 requires browser/runtime.

---

## Parallel Example: Setup & Foundational

```bash
Task: "Include ./hitmo-audio.js before ./app.js in index.html"
Task: "Bump cache in sw.js and add ./hitmo-audio.js to ASSETS"
Task: "Create tests/hitmo-audio.test.js for helper contract"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 + Phase 2 (helper + tests).
2. Complete Phase 3 (US1 playback direct-first with fallback).
3. Validate US1 manually and via tests.
4. Then complete Phase 4 (US2 downloads) and Phase 5 polish.

### Incremental Delivery

1. Ship helper + tests.
2. Wire playback direct-first + fallback (MVP).
3. Wire download direct-first + no-HEAD proxy + native fallback.
4. Run full tests and browser validation; update checklists/status.

## Notes

- Direct URLs come only from existing search results and are validated against allowed hosts.
- Search remains worker-based; do not modify worker search behavior.
- Existing IndexedDB schema and offline library playback must remain unchanged.
