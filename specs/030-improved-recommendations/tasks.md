# Tasks: Improved home recommendations

**Input**: Design documents from `/specs/030-improved-recommendations/`

**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, contracts/recommendation-sources.md

**Tests**: Included — the spec's quickstart explicitly lists unit tests in `tests/recommendation-sources.test.js`; test tasks are generated.

**Organization**: Tasks grouped by user story to enable independent implementation and verification.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- All paths are repository-relative.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project scaffolding for the recommendation source plugin system

- [X] T001 [P] Create `recommendation-sources/` directory and an empty `index.js` source-registry stub (UMD, exports `{ sources: [] }` and `registerSource(mod)`), to be filled by T002/T003.
- [X] T002 [P] Add `<script defer src="./recommendation-sources/index.js"></script>` and the individual source module script tags (before `app.js`) in `index.html`; add the new files to the `sw.js` precache list and bump the cache name from the current version.
- [X] T003 [P] Add `tests/recommendation-sources.test.js` as a skeleton with `describe`/`test` imports from `node:test` and `node:assert`, stubbed test cases that will be filled in per user story phase.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core feed orchestrator logic, dedup, cache, and source interface that all stories depend on.

⚠️ CRITICAL: No user story work can begin until this phase is complete.

- [X] T004 Implement the **seed derivation** function in `app.js` (new function `buildRecommendationSeeds()`): reads `state.tracks`, returns `{ artists: string[] (max 5, most-played first by listening stats), keywords: string[] (max 3 from genre/tags if present), limit: 20 }`. Empty library → `{ artists: [], keywords: [], limit: 20 }`. Cite `data-model.md` → `SeedProfile`.
- [X] T005 Implement the **source registry loader** in `recommendation-sources/index.js`: `loadSources()` returns the array of source module objects (by global name) registered via `registerSource`. Each source MUST conform to `contracts/recommendation-sources.md` → `Module signature`. The orchestrator imports this; sources are listed in source-priority order (HitmoX first, Jamendo second).
- [X] T006 [P] Implement **`fetchSourceWithTimeout(source, seeds, { timeoutMs })`** helper in `app.js`: wraps a single source's `fetchRecommendations` call in an `AbortController` with the given timeout; on timeout or rejection returns `{ items: [], meta: { ok: false, error: 'timeout' } }` rather than throwing. Cite `contracts/recommendation-sources.md` → `Health / failure reporting`.
- [X] T007 [P] Implement the **dedup + merge** function `mergeSourceResults(results: Array<{ items, sourceId, ok }>)` in `app.js` (or a small helper module `recommendation-sources/merge.js` if kept in Node-testable form): dedup by canonical key `normalize(title)||normalize(artist)` per `data-model.md` → `RecommendationItem` rules; on collision prefer higher `quality` → `canDownload` → source priority. Returns `{ items, failedSources: string[] }`.
- [X] T008 [P] Implement the **feed cache** read/write in `app.js`: `readRecFeedCache()` and `writeRecFeedCache(feed)` operating on `localStorage` key `noipa.recommendationsCache.v1`. Corrupt JSON → return `{ items: [], fetchedAt: 0, partial: false, failedSources: [] }`. Cite `data-model.md` → `RecommendationFeedCache`.
- [X] T009 Implement the **progressive render orchestrator** `refreshRecommendationFeed()` in `app.js`: runs `buildRecommendationSeeds()` → for each source in `loadSources()` calls `fetchSourceWithTimeout` in parallel (no `Promise.all` block — use `Promise.allSettled` and merge progressively); as each source resolves, merge into a working set and re-render the Home recommendation section; on all-resolved write to `RecommendationFeedCache`; if any source failed and items exist, set `partial: true` and show the "Не все источники ответили — показана доступная часть." notice.

**Checkpoint**: Foundation ready — source modules, dedup, cache, and orchestrator are testable in isolation before UI work.

---

## Phase 3: User Story 1 - More relevant recommendations (Priority: P1) 🎯 MVP

**Goal**: The Home recommendations section shows personalized, multi-source results instead of a single generic HitmoX list.

**Independent Test**: Seed the library with ≥ 3 tracks by a known artist, open Home, and verify at least one section is titled with that artist and that items from a second source appear.

### Tests for User Story 1 ⚠️

- [X] T010 [P] [US1] Add unit tests in `tests/recommendation-sources.test.js` (filling the T003 skeleton): seed derivation (empty library → trending; ≥ 3 tracks → artist list ordered by playCount from listening stats); `mergeSourceResults` dedup + quality-preference; corrupt cache recovery. Cite `data-model.md` → `SeedProfile`, `RecommendationItem`, `RecommendationFeedCache`.
- [X] T011 [P] [US1] Add unit tests for `fetchSourceWithTimeout` timeout behavior: mock a source that never resolves → expect `{ items: [], meta: { ok: false, error: 'timeout' } }` after the timeout elapses (use a short `timeoutMs` in the test).

### Implementation for User Story 1

- [X] T012 [P] [US1] Create `recommendation-sources/hitmox.js`: UMD source module wrapping the existing HitmoX integration (`hitmo-audio.js` search + download logic). Implements the `Module signature` from `contracts/recommendation-sources.md`; `canStream: true`, `canDownload: true`; `id: 'hitmox'`, `label: 'HitmoX'`. Uses the app's existing worker proxy for audio URLs. On upstream error or timeout resolves with `{ items: [], meta: { ok: false, error: … } }`.
- [X] T013 [P] [US1] Create `recommendation-sources/jamendo.js`: UMD source module for the Jamendo public API. `id: 'jamendo'`, `label: 'Jamendo'`, `canStream: true`, `canDownload: true`. `fetchRecommendations(seeds)` builds a Jamendo search URL using `seeds.artists` / `seeds.keywords` (artist → `music_semi` or `artist_name` param; keywords → `keyword`), parses the response, maps to `RecommendationItem` per `data-model.md`; audio URLs from `audio.jamendo.com` (full MP3 for CC-licensed tracks). No API key baked in: if no key is configured the module returns `{ items: [], meta: { ok: false, error: 'api_key_missing' } }`.
- [X] T014 [US1] Update the source registry in `recommendation-sources/index.js` to `registerSource(hitmox)` and `registerSource(jamendo)` in priority order (HitmoX first).
- [X] T015 [US1] Update the Home recommendation section in `index.html`: replace the single HitmoX-only section markup with a container that renders **multiple named sections** (e.g., "Потому что вы слушаете {artist}", "Больше в ваш вкус", "Открытия"). Each section heading is populated dynamically. The existing `recommendations.js` feed renderer is replaced or extended to render these sections.
- [X] T016 [US1] In `app.js`, wire `refreshRecommendationFeed()` into the Home tab activation (replace or extend the existing HitmoX-only fetch call). Each card renders: title, artist, duration, source label, artwork (via `applyArt`), a **Play** button (id `recPlay{item.id}`), and an **Add to library** button (id `recAdd{item.id}`). Cite `contracts/recommendation-sources.md` → `Orchestrator responsibilities` for section grouping.

**Checkpoint**: US1 is fully testable — Home shows personalized multi-source recommendations; existing library / now-playing / settings tabs are unaffected.

---

## Phase 4: User Story 2 - Play and download recommendations (Priority: P2)

**Goal**: Each recommendation card supports inline streaming playback and download/add-to-library.

**Independent Test**: Tap Play on a card → audio streams without a library entry. Tap Add to library → track appears in the library and plays offline.

### Tests for User Story 2

- [X] T017 [P] [US2] Add unit tests in `tests/recommendation-sources.test.js`: `downloadRecommendationItem(item)` calls `saveConvertedAudioRecord` with the correct `source` label and `origin: 'recommendation'`; duplicate detection (same title+artist already in library → skip download and return `'duplicate'`). Cite `contracts/recommendation-sources.md` → `Download routing` and `data-model.md` → `RecommendationItem`.

### Implementation for User Story 2

- [X] T018 [US2] Implement `downloadRecommendationItem(item)` in `app.js` per `contracts/recommendation-sources.md` → `Download routing`: fetch `item.downloadUrl || item.audioUrl` via the existing `fetchSafe` helper, validate the blob (MIME + signature — existing `validateAudioBlob`), call `saveConvertedAudioRecord(meta, blob)` with `meta.source = item.sourceLabel` and `meta.origin = 'recommendation'`. On success show toast "Добавлено в медиатеку"; on duplicate show "Уже в медиатеке"; on validation failure show an error toast and do not write to the library.
- [X] T019 [US2] Implement `playRecommendationItem(item)` in `app.js`: calls the existing remote-playback path (set `audio.src = item.audioUrl` via the `useRemoteSource` logic in `prepareTrack` or a new `playRemoteRecommendation` function); the now-playing bar shows the title/artist; does NOT create a LibraryTrack record; does NOT write to listening stats (remote playback is excluded per feature 029).
- [X] T020 [US2] Wire the Play and Add-to-library button event handlers in `app.js` (event delegation on the recommendation feed container): `recPlay{id}` → `playRecommendationItem`, `recAdd{id}` → `downloadRecommendationItem`. On successful download, update the button label to "В медиатеке" and disable it; on duplicate, update to "Уже в медиатеке".

**Checkpoint**: US1 + US2 functional — user can discover, stream, and save recommended tracks from Home.

---

## Phase 5: User Story 3 - Multiple public sources and resilience (Priority: P3)

**Goal**: The system uses ≥ 2 sources, degrades gracefully on per-source failure, caches the last successful feed for offline use, and renders progressively.

**Independent Test**: Block one source's domain in DevTools, open Home: remaining source's items appear, partial-failure notice is shown, no crash.

### Tests for User Story 3

- [X] T021 [P] [US3] Add unit tests in `tests/recommendation-sources.test.js`: progressive merge — a fast source resolves first and its items appear in the merged set before the slow source resolves; all-sources-fail + empty cache → orchestrator returns an empty feed with a user-visible "no data" flag. Cite `data-model.md` → `RecommendationFeedCache`.
- [X] T022 [P] [US3] Add unit tests for the offline/corrupt-cache path: `readRecFeedCache` with `localStorage` containing `{bad` → returns empty cache; `refreshRecommendationFeed` with no network and a valid cache → renders the cached feed without calling any source.

### Implementation for User Story 3

- [X] T023 [US3] In `refreshRecommendationFeed()` (implemented in T009), on Home tab activation: first render the cached feed (from `readRecFeedCache`) immediately, then kick off the background refresh. If all sources fail and cache is empty, render a "Не удалось загрузить рекомендации" state with a retry button. If all sources fail but cache exists, show the cached feed + an "Офлайн — показаны последние рекомендации" notice.
- [X] T024 [US3] Ensure the partial-failure notice element ("Не все источники ответили…") and the offline notice element are present in `index.html` and toggled by `refreshRecommendationFeed`. The notice MUST NOT block or re-render the now-playing, library, or settings tabs.
- [X] T025 [US3] Add a `retryRecommendations` button handler that calls `refreshRecommendationFeed()` again with a fresh seed derivation.

**Checkpoint**: All three user stories independently functional; the Home tab is resilient to source failures and offline.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final verification and cleanup.

- [X] T026 Run `node --check recommendation-sources/*.js`, `node --check app.js`, `node --test tests/recommendation-sources.test.js`, `node --test tests/recommendations.test.js`, and `git diff --check`; fix any failures.
- [X] T027 [P] Run the quickstart validation in a mobile-sized browser: progressive rendering, Play/Download on a card, partial-source failure, offline cached feed, corrupt cache recovery; record results and update the checkboxes in `specs/030-improved-recommendations/tasks.md`.
- [X] T028 [P] Remove any debug `console.log` statements added during implementation; verify no new third-party runtime dependencies were introduced.
- [X] T029 Review final diff for unintended edits to feature 027/028/029 work, set feature 030 spec status to Implemented, and report changed files and validation results.

---

## Dependencies & Execution Order

- Setup T001–T003 → Foundational T004–T009.
- US1 T010–T016 depends on T004–T009. T010/T011 can run in parallel; T012/T013 in parallel after T005; T014 depends on T012+T013; T015 depends on T009; T016 depends on T014+T015.
- US2 T017–T020 depends on T016 (US1 card markup). T017 can run in parallel with T018.
- US3 T021–T025 depends on T009 (orchestrator) and T023 extends it; T021/T022 can run in parallel.
- Polish T026–T029 depends on all stories.

## Parallel Execution Examples

- US1: T012 (HitmoX module) and T013 (Jamendo module) can be written in parallel; T010 (tests) can be written alongside.
- US2: T017 (tests) and T018 (download function) in parallel.
- US3: T021 and T022 (tests) in parallel; T023–T025 sequential.

## Implementation Strategy

Ship US1 first as the MVP: source modules + orchestrator + multi-section Home feed with Play buttons. Then add US2 (download/add-to-library). Finish with US3 (resilience, offline cache, partial-failure UX) and polish. Every story leaves the existing library, now-playing, and feature 029 Home sections intact.
