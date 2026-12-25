# Implementation Plan: Home recommendations from the local library

**Branch**: `main` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/Users/darinka/noipa-music-main/specs/028-home-recommendations/spec.md`

## Summary

Replace the «Главная» placeholder with a recommendation feed built from the user's local library. A new dependency-free UMD module, `recommendations.js`, derives artist and title-keyword seeds from library tracks, runs at most six concurrent-limited HitmoX searches through the existing `/hitmo-search?...&source=hitmox` worker flow, filters/deduplicates/ranks results, and builds up to four scored shelves. The app renders the feed with existing theme tokens, caches it in `localStorage` for 24 hours, reuses the existing stream and download-to-library actions, and ships the new assets through a bumped service-worker cache. Node unit tests cover the pure logic and mocked async query orchestration.

## Technical Context

- **Language/runtime**: Browser JavaScript (ES2020+), static PWA with no build step; Node built-in test runner for unit tests.
- **Frontend**: `index.html`, `styles.css`, vanilla `app.js`; existing `search-ranking.js` and `hitmo-audio.js` UMD helpers; existing `searchHitmoX`, `playUniTrack`, and `downloadUniTrack` in `app.js`.
- **Storage**: Library in IndexedDB (`my-music`); recommendation feed in `localStorage`; browser storage failures must not block network loading.
- **External source**: HitmoX only, via existing worker `/hitmo-search?q=<query>&source=hitmox&page=1`; downloaded/streamed via existing Hitmo audio candidates.
- **Testing**: `node --test tests/*.test.js`; browser geometry and interaction checks in Chromium at a 390 px mobile viewport with mocked worker responses.
- **Target devices**: desktop/mobile browsers and installed iPhone PWA; light and dark themes; existing topbar safe-area fix must remain intact.
- **Constraints**: No builds, no new dependencies, no credentials, no full-library upload, no changes to library storage schema.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Offline-first local library**: PASS — recommendations are an online discovery layer; saved tracks and playback stay in IndexedDB, and cached feeds render without network. No library records are altered by discovery.
- **Isolated source integration & validation**: PASS — module only consumes normalized items returned by existing HitmoX search. Titles/missing URLs/duplicate/library items are rejected before rendering. Only derived seed terms leave the device.
- **No stored credentials / privacy**: PASS — no accounts, API keys, or uploads; cache contains public HitmoX search results and lives only in the user's browser.
- **No DRM bypass**: PASS — only existing public HitmoX endpoints are reused.
- **Graceful fallbacks and resilience**: PASS — bounded timeout-respecting requests, max 2 in flight, abort/stale generation checks, partial-failure notice, empty/error states with retry, corrupted/expired cache handling, storage exceptions caught.
- **Minimal dependencies / consistency**: PASS — one UMD module in the style of `search-ranking.js`, existing glass/theme tokens, existing player/download paths.

No violations. Complexity is justified by explainable source-derived recommendations and testability.

## Phase 0: Research Decisions

See [research.md](./research.md).

- Recommendation strategy: weighted local profile of top artists plus meaningful title keywords (not collaborative filtering or audio analysis).
- Query budget: max 6 seeds, artist/keyword mix, max 2 concurrent requests, unique normalized queries.
- Feed composition: «Для вас» mixed shelf, up to two artist shelves, one keyword shelf; max 12 tracks per shelf, max 2 tracks per artist per shelf.
- Caching: versioned localStorage key with 24-hour TTL, sanitized on read, re-filtered against current library.
- Action reuse: existing `playUniTrack` and `downloadUniTrack`, with small optional return-value/silent UI hooks so home actions can report outcome without exposing the universal-search sheet.
- Delivery: add module to `index.html` and service-worker precache; bump cache `music-player-v71` → `music-player-v72`.

## Phase 1: Design

- Entities, validation, ranking, and cache lifecycle: [data-model.md](./data-model.md)
- Module/UI/integration interface contract: [contracts/home-recommendations.md](./contracts/home-recommendations.md)
- Validation guide: [quickstart.md](./quickstart.md)

## Project Structure

### Documentation (this feature)

```text
specs/028-home-recommendations/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── home-recommendations.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source files

```text
recommendations.js             # New pure UMD recommendation module
index.html                     # Home markup + script include
styles.css                     # Home recommendation layout, light/dark styles
app.js                         # Home controller, caching, actions, small play/download hooks
sw.js                          # Precache module; bump CACHE to music-player-v72
tests/recommendations.test.js  # Node unit tests for pure + async logic
```

## Implementation Architecture

1. **`recommendations.js`** (UMD, attaches `globalThis.NoipaRecommendations`, exports CommonJS):
   - Normalization/title-base helpers, `buildLibraryProfile`, `buildSeedQueries`, `runSeedQueries`, `buildFeed`, `filterFeed`, `readCache`, `writeCache`, `clearCache`.
   - Deterministic given tracks, batch results, `now`, and storage mocks.
2. **Home UI in `index.html` / `styles.css` / `app.js`**:
   - Replace placeholder with header, refresh control, dynamic notice/feed/state containers.
   - Render semantic shelves and cards with safe `textContent`; remote artwork uses `loading="lazy"` + `referrerpolicy="no-referrer"` with a gradient placeholder if unavailable/errored.
   - Use horizontal shelf scroll with `min-width:0`, contained overflow, and 390 px-safe card sizing. All colors from existing theme tokens.
   - Home tab activation triggers cache read/network as needed; refresh forces network. A generation id + `AbortController` prevents stale responses from overwriting newer state.
   - Events are delegated on the home root: play card, add to library, retry, open library, refresh.
   - Library mutations trigger re-filtering/removal of newly saved tracks.
3. **Existing action hooks**:
   - `playUniTrack(track, { silent: true })` returns `true/false`; existing callers keep current behavior.
   - `downloadUniTrack(track, button, { silent: true })` returns `'saved' | 'direct' | 'unavailable' | 'busy' | 'aborted' | 'error'`; existing callers ignore the return and keep behavior.
   - Home shows toasts for outcomes and removes a card after `'saved'`.
4. **Service worker**: add `./recommendations.js` to `ASSETS` and bump `CACHE`.

## Complexity Tracking

No constitution violations. The feature adds one focused module and one test file; no frameworks, build tooling, or new external services.
