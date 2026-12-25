# Tasks: Home favorite track and Second Chance discovery

**Input**: Design documents from `/specs/029-home-favorite-second-chance/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/listening-stats-api.md, quickstart.md

**Tests**: Included because the feature defines measurable behavior and the project convention is Node unit tests for pure modules (`tests/recommendations.test.js`).

**Organization**: Tasks are grouped by user story to enable independent implementation and verification.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- All paths are repository-relative.

## Phase 1: Setup (Shared Infrastructure)

- [x] T001 [P] Add `./listening-stats.js` to the service-worker precache list in `sw.js` and bump the cache name from v72 to v73, and add `<script defer src="./listening-stats.js"></script>` before `app.js` in `index.html`.
- [x] T002 [P] Add the localStorage key `noipa.listeningStats.v1` and the UMD scaffolding in `listening-stats.js`, exposing `globalThis.NoipaListeningStats` and `module.exports`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core statistics persistence and sanitization required by every story.

- [x] T003 Implement `normalizeStats`, `readStats`, `writeStats`, and `pruneStats` in `listening-stats.js` with the rules in `contracts/listening-stats-api.md`; enforce non-empty `ListeningStats.key` and sanitize `ListeningStats.playCount`, `ListeningStats.listenMs`, `ListeningStats.lastPlayedAt`, and `ListeningStats.lastReviewedAt` per `data-model.md`.
- [x] T004 [P] Add foundational unit tests in `tests/listening-stats.test.js` for storage read/write failure handling, malformed JSON recovery, normalization/clamping, and pruning removed track IDs.
- [x] T005 Load and prune listening statistics during app startup/library load in `app.js`; keep a safe fallback when `window.NoipaListeningStats` is unavailable.

**Checkpoint**: Module and storage ready; listening updates can be wired by story tasks.

---

## Phase 3: User Story 1 - See a favorite track on Home (Priority: P1) MVP

**Goal**: Show a personal favorite card on Home based on persisted local-library listening activity, with an honest empty state and play/pause control.

**Independent Test**: With seeded library stats, Home shows the most-listened track and toggles playback; with no meaningful listens, it shows the undetermined state and opens the library.

- [x] T006 [P] [US1] Implement `getListenThresholdMs`, `applyListening`, `markReviewed`, and `getFavoriteTrack` in `listening-stats.js` using the threshold, timestamp, and tie-break rules in `contracts/listening-stats-api.md` and `data-model.md` (`ListeningStats.playCount`, `ListeningStats.listenMs`, `ListeningStats.lastPlayedAt`, `ListeningStats.lastReviewedAt`).
- [x] T007 [P] [US1] Add unit tests in `tests/listening-stats.test.js` for threshold calculation, meaningful-listen accrual without double counting, favorite tie-breaks, and ignoring tracks with zero plays.
- [x] T008 [US1] Add a `#homeLocal` container to the Home markup in `index.html` and CSS for the "Ваш любимый трек" card in `styles.css`, including undetermined and playing states that match existing glass styles and safe-area layout.
- [x] T009 [US1] Implement the local-library playback session tracker in `app.js` (`ListenSession` in `data-model.md`): set/clear the library playback identity in `playById`, `prepareTrack`, restored playback, `playUniTrack`, and `resetPlayback`; accumulate real playback in `play`, `timeupdate`, `seeking`, `pause`, and `ended`; flush stats at most every 5 seconds and on visibility/pagehide. Do not credit seeking or remote playback.
- [x] T010 [US1] Render the favorite card and undetermined state from `renderHomeLocalSections` in `app.js`, wire its play/pause action to existing playback, sync its button state in `setPlayingUI`, and refresh it after `loadLibrary`, `renderLibrary`, and data changes.
- [x] T011 [US1] Update `removeTrack` and `clearMediaLibrary` in `app.js` to remove or prune listening records (`ListeningStats.key`) and persist the change, including removal from `localStorage` on library clear.

**Checkpoint**: Home favorite card is independently functional and updates from local listening.

---

## Phase 4: User Story 2 - Give tracks a second chance (Priority: P1)

**Goal**: Open a Tinder-like Second Chance overlay, auto-play the least-listened library track, and keep/delete it with swipe or accessible alternatives.

**Independent Test**: Seed stats, open Second Chance, verify order and autoplay, swipe/keep/delete/button/keyboard decisions, queue progression, completion summary, and early close behavior.

- [x] T012 [P] [US2] Implement `rankSecondChance` and `resolveSwipe` in `listening-stats.js` with the exact ordering and threshold rules in `contracts/listening-stats-api.md`; use `ListeningStats.playCount`, `ListeningStats.listenMs`, `ListeningStats.lastReviewedAt`, and `ListeningStats.lastPlayedAt` from `data-model.md`.
- [x] T013 [P] [US2] Add unit tests in `tests/listening-stats.test.js` for queue ordering, stable ties, review rotation, non-mutation, and right/left/below-threshold swipe resolution.
- [x] T014 [US2] Add the Home "Дать второй шанс" entry and the full-screen `#secondChance` overlay markup to `index.html` with header, current-card artwork/info/metadata, decision stamps, progress, play control, Delete/Keep buttons, completion view, and aria labels, and style it responsively in `styles.css` above Now Playing with safe-area padding, decision-stamp intensity variables, drag/fly-out states, and reduced-motion handling.
- [x] T015 [US2] Implement the Second Chance controller in `app.js` (`SecondChanceSession` in `data-model.md`): open from Home, build the ranked queue, start current playback with a one-item queue, keep/delete handlers, completion counts, buttons, ArrowLeft/ArrowRight/Escape, focus management, body scroll lock, native-back registration, and restore the normal playback queue on close.
- [x] T016 [US2] Implement pointer swipe handling for the current card in `app.js`: pointer capture, horizontal-intent detection, adaptive threshold from `resolveSwipe`, transform/rotation and stamp intensity updates, under-threshold snap-back, committed fly-out, and reduced-motion immediate commit; keep drag disabled while a decision is busy or on empty/completion state.
- [x] T017 [US2] Update `removeTrack(id, { skipConfirm = false } = {})` in `app.js` to support direct swipe deletion while preserving confirmation for existing callers, return success/failure without leaving the UI stuck, and roll back/retain the card with a toast on error. Refresh local Home sections and overlay counters after deletion.
- [x] T018 [US2] Wire overlay playback progress and play/pause state into `updateSeekUI` and `setPlayingUI` in `app.js`, and ensure `renderPlayer`/empty player paths keep the overlay controls consistent.

**Checkpoint**: Second Chance flow works end-to-end from Home, including destructive delete and accessible alternatives.

---

## Phase 5: User Story 3 - Guidance, persistence, and accessibility (Priority: P2)

**Goal**: Ensure reliable persistence, graceful edge states, and non-gesture alternatives across reloads and device preferences.

**Independent Test**: Reload with stats, test empty/one-track queues, malformed storage, keyboard/buttons, reduced motion, and cleanup after bulk delete.

- [x] T019 [US3] Harden all removal/cleanup paths in `app.js` (bulk clear, conversion cleanup, current-track deletion, app load pruning) so stale history never survives and favorite/second-chance views refresh immediately; persist listening flushes on `pagehide`, `visibilitychange`, pause, end, and track switch.
- [x] T020 [US3] Add edge-state UI handling in `app.js` for an empty library ("Дать второй шанс" disabled/hidden), a single-track queue, completion summary, failed delete, missing module fallback, and safe focus restoration after close.
- [x] T021 [US3] Add unit tests in `tests/listening-stats.test.js` for corrupt/missing storage round-trips, pruning, timestamp defaults, review timestamps, and stable behavior with negative/NaN/huge values; keep existing `tests/*.test.js` passing.

**Checkpoint**: All three stories pass automated checks and edge-case review.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T022 Run `node --test tests/*.test.js`, `node --check listening-stats.js`, `node --check app.js`, and `git diff --check`; fix any failures.
- [x] T023 Perform quickstart validation in a mobile-sized browser window, including swipe, buttons, keyboard, reload persistence, and iPhone-style safe areas; record results and update `specs/029-home-favorite-second-chance/tasks.md` checkboxes. Validated in OpenCode browser at 434×701 with seeded fixtures (reload/favorite, pointer-cancel reset, swipe keep, ArrowLeft delete, buttons, completion); inspected safe-area CSS rules. Native iPhone inset simulation was unavailable.
- [x] T024 Review final diff for unintended edits to the uncommitted feature 027/028 work, set feature 029 spec status to Implemented, and report changed files and validation results.

---

## Dependencies & Execution Order

- Setup T001–T002 → Foundational T003–T005.
- US1 T006–T011 depends on T003–T005. T007/T008 can run in parallel after T006; T009 depends on T003–T005; T010 depends on T006–T009; T011 depends on T005/T010.
- US2 T012–T018 depends on T003–T005 and benefits from T010's refresh helper. T013/T014 can run in parallel after T012; T015 depends on T012 and existing Home opener; T016 depends on T014/T015; T017–T018 depend on T015.
- US3 T019–T021 depends on US1/US2 hook points.
- Polish T022–T024 depends on all stories.

## Parallel Execution Examples

- US1: T006 (module logic), T007 (unit tests independent file), T008 (HTML/CSS markup) can be prepared in parallel; wiring T009–T011 follows.
- US2: T012 (ranking/swipe module), T013 (tests), and T014 (markup/CSS) can proceed in parallel; controller T015 then gesture T016.
- Cross-cutting: T019 cleanup wiring and T021 tests can proceed in parallel once controller hooks are in place.

## Implementation Strategy

Ship US1 first as the MVP: stats module + favorite card on Home. Then add US2 overlay and swiping using the same stats/ranking module. Finish with US3 edge-case hardening and final quickstart validation. Every story leaves the existing library, recommendations, and Now Playing behavior intact.
