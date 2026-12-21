# Tasks: Finer Contrasting Progress Waveform and Faster Swipe Collapse

**Input**: Design documents from `/Users/darinka/noipa-music-main/specs/018-visualizer-swipe-tuning/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/ui-contract.md`, `quickstart.md`

**Tests**: Included because `plan.md` and `quickstart.md` define Node behavioral tests for waveform shaping and swipe decisions.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2)
- Include exact file paths in descriptions

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Wire the new shared helper into the static app shell and offline cache.

- [X] T001 Add `<script src="./player-motion.js" defer></script>` before `./app.js` in `/Users/darinka/noipa-music-main/index.html`
- [X] T002 [P] Add `./player-motion.js` to `ASSETS` and bump `CACHE` from `music-player-v67` to `music-player-v68` in `/Users/darinka/noipa-music-main/sw.js`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Create the UMD module scaffold shared by both stories (following `search-ranking.js` patterns).

- [X] T003 Create `/Users/darinka/noipa-music-main/player-motion.js` as a UMD module exposing `globalThis.NoipaPlayerMotion` in browser and `module.exports` in Node, with `'use strict'`, `clamp01` helper, and initial API object ready for story-specific functions

**Checkpoint**: Module loads in browser and Node; user stories can proceed.

---

## Phase 3: User Story 1 - Finer waveform with clearer peak contrast (Priority: P1) 🎯 MVP

**Goal**: Full-screen progress waveform has 96 thin bars with 1px gaps, mini player has 48 thin bars, and reactive/static heights visibly differentiate strong peaks from medium levels.

**Independent Test**: Open Now Playing and verify DOM bar count/visual thinness and peak contrast; run waveform tests with `node --test tests/player-motion-waveform.test.js`.

### Tests for User Story 1

- [X] T004 [P] [US1] Write `/Users/darinka/noipa-music-main/tests/player-motion-waveform.test.js` covering `shapeWaveformTarget`, `visualizerBarScale`, `staticWaveformScale`, bar count constants (`96`/`48`), monotonic contrast, and strong-peak-vs-medium height ratio ≥35%; confirm tests fail before implementation

### Implementation for User Story 1

- [X] T005 [US1] In `/Users/darinka/noipa-music-main/player-motion.js`, add visualizer constants/functions defined by `data-model.md` (`ProgressVisualizerConfig.FULL_BARS`, `ProgressVisualizerConfig.MINI_BARS`, `ProgressVisualizerConfig.ACTIVE_BASE`, `ProgressVisualizerConfig.ACTIVE_RANGE`, `ProgressVisualizerConfig.QUIET_FLOOR`, `ProgressVisualizerConfig.CONTRAST_EXPONENT`, `ProgressVisualizerConfig.STATIC_BASE`, `ProgressVisualizerConfig.STATIC_RANGE`, `ProgressVisualizerConfig.STATIC_CONTRAST`) and contract functions `shapeWaveformTarget`, `visualizerBarScale`, `staticWaveformScale`
- [X] T006 [US1] Update `/Users/darinka/noipa-music-main/app.js` visualizer: use `NoipaPlayerMotion` constants/functions for bank counts, static bars, shaped reactive targets, bar scaling, and `data-model.md` `ProgressVisualizerConfig.ATTACK`/`ProgressVisualizerConfig.RELEASE`; set analyser smoothing to `0.76` while preserving played/unplayed progress, fallback, and reduced-motion behavior
- [X] T007 [P] [US1] Update `/Users/darinka/noipa-music-main/styles.css` `.np-waveform` and `.mini-waveform` to `gap: 1px` while preserving bar sizing, play shading, and 320px no-overflow layout
- [X] T008 [US1] Validate User Story 1 in the in-app browser per `/Users/darinka/noipa-music-main/specs/018-visualizer-swipe-tuning/quickstart.md` (96/48 bars in DOM, thin bars, visible peak contrast, mini waveform, seek still works)

**Checkpoint**: User Story 1 is independently functional and visually verified.

---

## Phase 4: User Story 2 - Collapse the player by swiping to the middle or flicking quickly (Priority: P1)

**Goal**: A downward drag reaching 50% of visible viewport height collapses Now Playing, a fast downward flick ≥48px with recent velocity ≥0.55 px/ms also collapses below midpoint, and slow short drags snap back.

**Independent Test**: Run `node --test tests/player-motion-swipe.test.js` for velocity/decision thresholds and manually verify midpoint drag, fast flick, slow drag, and protected controls in browser.

### Tests for User Story 2

- [X] T009 [P] [US2] Write `/Users/darinka/noipa-music-main/tests/player-motion-swipe.test.js` covering `sampleSwipeVelocity` (smoothing, stale sample reset) and `shouldCollapseSwipe` (midpoint, flick, slow short drag, threshold latch, zero/negative safety); confirm tests fail before implementation

### Implementation for User Story 2

- [X] T010 [US2] In `/Users/darinka/noipa-music-main/player-motion.js`, add gesture constants/functions per `contracts/ui-contract.md` and `data-model.md` (`SWIPE_MIDPOINT_RATIO=0.5`, `FLICK_MIN_DISTANCE=48`, `FLICK_VELOCITY=0.55`, `sampleSwipeVelocity`, `shouldCollapseSwipe`) updating `SwipeGestureSession.velocityY`, `SwipeGestureSession.lastY`, `SwipeGestureSession.lastAt` with `0.35/0.65` smoothing and >120ms stale reset, and computing collapse from `SwipeGestureSession.offsetY`, `SwipeGestureSession.velocityY`, and `SwipeGestureSession.thresholdReached`
- [X] T011 [US2] Update `/Users/darinka/noipa-music-main/app.js` Now Playing pointer handlers to initialize `SwipeGestureSession.x`, `SwipeGestureSession.y`, `SwipeGestureSession.id`, `SwipeGestureSession.offsetY`, `SwipeGestureSession.valid`, `SwipeGestureSession.thresholdReached`, `SwipeGestureSession.velocityY`, `SwipeGestureSession.lastY`, `SwipeGestureSession.lastAt`; sample velocity on pointermove/pointerup; latch midpoint at 50% viewport; collapse when midpoint or fast flick is met, otherwise snap back; keep protected selectors, horizontal invalidation, pointercancel/lostpointercapture, and existing animations
- [X] T012 [US2] Validate User Story 2 in the in-app browser per `/Users/darinka/noipa-music-main/specs/018-visualizer-swipe-tuning/quickstart.md` (midpoint drag collapses, fast flick collapses below midpoint, slow short drag snaps back, protected controls/lyrics/seek unaffected)

**Checkpoint**: Both user stories work independently and together.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Full regression, offline shell verification, and final checks.

- [X] T013 [P] Run `node --check app.js`, `node --check player-motion.js`, `node --test tests/*.test.js`, `git diff --check`, and verify `/Users/darinka/noipa-music-main/sw.js` cache `music-player-v68` + `./player-motion.js` in `ASSETS`; fix any failures and recheck browser regression per `/Users/darinka/noipa-music-main/specs/018-visualizer-swipe-tuning/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; T001 and T002 can run in parallel.
- **Foundational (Phase 2)**: T003 depends on T001/T002 only for runtime wiring (file itself can be written independently); blocks both stories.
- **User Story 1 (Phase 3)**: Depends on T003; T004 test-first, then T005 → T006, with T007 in parallel with T006; T008 after implementation.
- **User Story 2 (Phase 4)**: Depends on T003; T009 test-first, then T010 → T011; T012 after implementation. US1 and US2 edit separate logical areas of `app.js`/`player-motion.js`; execute US1 first to avoid merge conflicts.
- **Polish (Phase 5)**: T013 depends on T008 and T012.

### Parallel Opportunities

- T001 and T002 (different files)
- T004 and T007 (test/CSS independent)
- T009 and no US1 file overlap during test writing if desired; T009 can start after T003 in parallel with US1 tests, but implementation of `player-motion.js` should be sequential (US1 T005 then US2 T010)
- T013 runs after all implementation/validation tasks

## Parallel Example: User Story 1

```bash
# Test and styling can be prepared in parallel:
node --test tests/player-motion-waveform.test.js
# Edit index.html/sw.js wiring in parallel:
# index.html script include, sw.js asset/cache bump
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Setup + Foundational (T001–T003)
2. Complete User Story 1 (T004–T008)
3. Validate waveform density, contrast, and mini player independently
4. Then implement User Story 2 (T009–T012) and finalize with T013

### Incremental Delivery

1. Add offline module wiring and scaffold → Foundation ready
2. Deliver finer contrasting waveform (US1) → validate in browser
3. Deliver midpoint + fast-flick collapse (US2) → validate gesture independently
4. Run full regression and offline cache verification (T013)

## Notes

- [P] tasks = different files, no dependencies
- [US1] covers spec FR-001–FR-004 and SC-001/SC-002
- [US2] covers spec FR-005–FR-008 and SC-003/SC-004
- Preserve existing no-dependency static PWA architecture and service worker offline behavior.
