---

description: "Task list for Home recommendations from the local library"
---

# Tasks: Home recommendations from the local library

**Input**: Design documents from `/Users/darinka/noipa-music-main/specs/028-home-recommendations/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/home-recommendations.md

**Tests**: Required by FR-012; Node unit tests and browser validation are included.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label `[US1]`, `[US2]`, `[US3]`
- Exact file paths are included in every task description.

## Phase 1: Setup (shared context)

- [x] T001 Confirm current worktree state and preserve existing uncommitted topbar/service-worker changes in `/Users/darinka/noipa-music-main/styles.css`, `/Users/darinka/noipa-music-main/sw.js`, and `specs/027-ios-standalone-topbar-safe-area/`; verify existing `node --test tests/*.test.js` baseline.

## Phase 2: Foundational (blocking prerequisites for all stories)

- [x] T002 [P] Create `/Users/darinka/noipa-music-main/recommendations.js` UMD module per `contracts/home-recommendations.md` with constants, normalization/base-title identity, `buildLibraryProfile` (`artists`/`keywords`; `LibraryTrack` fields per `data-model.md`), `buildSeedQueries` (max 6), `runSeedQueries` (max 2 concurrent, failure isolation/abort), `buildFeed`, `filterFeed`, `readCache`, `writeCache`, `clearCache`.
- [x] T003 [P] Replace `#homeTab` placeholder in `/Users/darinka/noipa-music-main/index.html` with the `.home-page`/hero/refresh/notice/feed/state contract and add `<script src="./recommendations.js" defer></script>` before `app.js`.
- [x] T004 [P] Add home recommendation styles in `/Users/darinka/noipa-music-main/styles.css` using existing theme variables/glass tokens: hero, refresh spinner, notice, shelf headings/horizontal scrollers, cards, action buttons, skeleton, empty/error states, focus-visible, 390 px-safe layout; no document horizontal overflow.
- [x] T005 Modify `/Users/darinka/noipa-music-main/app.js` `playUniTrack(track, options)` and `downloadUniTrack(track, button, options)` per contract (return boolean/status string, optional silent UI, unchanged existing callers) and ensure `downloadUniTrack` never leaves orphan records on failure.

## Phase 3: User Story 1 — Discover HitmoX tracks based on the library (Priority: P1) — MVP

**Goal**: Non-empty library opens «Главная» → bounded HitmoX searches → valid personalized shelves → play or add.

**Independent test**: Seed library + mocked HitmoX, verify shelves, exclusion, cards, play/add outcomes.

- [x] T006 [P] [US1] Add `/Users/darinka/noipa-music-main/tests/recommendations.test.js` core tests: module API/constants; profile aggregation/recency/stopwords; seed ordering/uniqueness/bounds; feed candidate validation (`RecommendationTrack.title`, audio URLs, forced `source`/`sourceName`), library exclusion via normalized identity, dedupe highest score, shelf titles/order, caps 12 per shelf and 2 same-artist in mixed shelves, library/changed-library `filterFeed`.
- [x] T007 [US1] Implement Home controller in `/Users/darinka/noipa-music-main/app.js`: refs, metadata map, slug/asset-safe rendering, generate profile/seeds, run max 2 concurrent `searchHitmoX` calls with AbortController + generation guard, build/render shelves/cards using `textContent`, safe lazy artwork/fallback, meta line; wire `setActiveTab('home')` and `renderLibrary()` re-filter without unintended fetches.
- [x] T008 [US1] Implement Home delegated actions in `/Users/darinka/noipa-music-main/app.js`: «Слушать» (loading state → `playUniTrack(track,{silent:true})` → toast/error handling), «В медиатеку» (loading/disabled → `downloadUniTrack(track,button,{silent:true})` → remove card on `'saved'`/fallback messages, toast outcomes), ignore clicks while pending.
- [x] T009 [US1] Validate US1 in Chromium at 390×844 with seeded IndexedDB and intercepted HitmoX responses per `quickstart.md` steps 3–5, 10: shelves render, exclusions/caps hold, request source/count/concurrency correct, play/add work, no console errors.

## Phase 4: User Story 2 — Fast repeat visits and controlled refresh (Priority: P2)

**Goal**: Cached feed renders instantly; manual refresh replaces it; expired/failed refresh handled.

**Independent test**: Populate cache, verify zero network on open; force refresh, verify loading indicator + replacement; simulate expiry/failure.

- [x] T010 [P] [US2] Add cache tests in `/Users/darinka/noipa-music-main/tests/recommendations.test.js`: round-trip, TTL expiry, future timestamp guard, wrong version/corrupt JSON rejection, storage getItem/setItem throw returns null/false, read re-filters newly added library track and drops emptied shelves, write rejects empty feed.
- [x] T011 [US2] Integrate cache lifecycle in `/Users/darinka/noipa-music-main/app.js`: on Home open use valid `readCache` immediately without requests; on success `writeCache`; refresh button `force` bypasses cache, shows spinner/disabled state + «Обновляем подборку…», aborts previous request, replaces feed on success, preserves existing feed + toast on refresh failure; expiry triggers fetch on next Home open.
- [x] T012 [US2] Validate US2 in Chromium per `quickstart.md` step 6: cached open issues no `/hitmo-search` calls; refresh shows loading and updates shelf data; failed refresh retains old feed; expired cache triggers request; saved-track cache exclusion works.

## Phase 5: User Story 3 — Graceful empty and partial states (Priority: P3)

**Goal**: Empty library, partial seed failure, all queries failing, or empty results produce usable localized states.

**Independent test**: Render empty library, partial failure, all failures/empty result, retry, verify no crashes/requests where disallowed.

- [x] T013 [US3] Add async/state tests in `/Users/darinka/noipa-music-main/tests/recommendations.test.js`: `runSeedQueries` max concurrency 2, original order, one rejection produces `ok:false` batch while others succeed, abort stops scheduling/throws, empty/malformed results; `buildFeed` partial/failed flags and empty shelves when no usable candidates; error/empty helper behavior.
- [x] T014 [US3] Implement Home states in `/Users/darinka/noipa-music-main/app.js` + `/Users/darinka/noipa-music-main/styles.css`: empty library CTA to library (zero search requests), loading skeleton first load, partial-failure notice, error/empty-results state with «Повторить», stale-response protection when repeatedly retrying/switching tabs, feed→empty transition after saving final card.
- [x] T015 [US3] Validate US3 + responsive polish in Chromium per `quickstart.md` steps 7–11: partial note + shelves, all-fail retry, empty library CTA, light/dark themes, 390 px no horizontal document overflow, no bottom nav/mini-player overlap, keyboard focus visible, no console errors.

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T016 Update `/Users/darinka/noipa-music-main/sw.js`: add `./recommendations.js` to `ASSETS`, bump `CACHE` from `music-player-v71` to `music-player-v72`; verify existing topbar safe-area behavior untouched.
- [x] T017 Run `node --check recommendations.js`, `node --check app.js`, `node --test tests/*.test.js`, `git diff --check`; fix any failures.
- [x] T018 Review contract/spec/quickstart coverage, update `specs/028-home-recommendations/spec.md` status to Implemented, mark all tasks complete, and report created artifacts + code changes; run final `git status --short`/`git diff --stat` integrity check.

## Dependencies

- T001 precedes all; T002–T005 precede US1 tasks.
- T006 and T007 can run in parallel; T008 depends on T005 + T007; T009 depends on T006–T008.
- T010 can run in parallel with T007; T011 depends on T002/T007; T012 depends on T010/T011/T009-equivalent running app.
- T013 can run once T002 stabilizes; T014 depends on T007/T011; T015 depends on T013/T014.
- T016 independent of app logic after T002–T004; T017–T018 follow all implementation edits.

## Parallel execution examples

- US1: T006 (`tests/recommendations.test.js`) and T007 (`app.js` controller) run in parallel after T002–T005.
- Setup/foundation: T002 (`recommendations.js`), T003 (`index.html`), T004 (`styles.css`) touch separate files and can run together; T005 touches `app.js`.
- US2: T010 test additions can run parallel with T011 app cache wiring after T007 structure exists.

## Implementation strategy

Ship MVP as US1 first (module + markup/styles + controller + actions + tests + browser check). Layer caching/refresh (US2), then robust states (US3), then service-worker bump and final full verification. Keep existing uncommitted topbar fix intact.

## Implementation Notes

- All 76 Node tests pass (`node --test tests/*.test.js`), and `node --check`/`git diff --check` are clean.
- Browser validation covered cached-open with zero `/hitmo-search` requests, live partial HitmoX results, shelf dedupe, failed refresh fallback, error/retry, empty-library CTA, and delegated play/add success and failure UI paths. Upstream HitmoX was intermittent during validation, so network failures and successful play/add handlers were also exercised with temporary in-page stubs without mutating the real library.
