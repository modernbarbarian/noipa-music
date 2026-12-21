# Tasks: Music-Reactive Player Progress Visualization

**Input**: Design documents from `/Users/darinka/noipa-music-main/specs/016-music-reactive-progress/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/progress-visualization.md, quickstart.md

**Organization**: Tasks are grouped by user story so each story has an independently testable increment.

## Phase 1: Setup

**Purpose**: Add fixed visualization hosts and base styling hooks shared by all stories.

- [x] T001 [P] Add `#npWaveform` (`aria-hidden="true"`) inside `.np-progress` before `#npSeek` and `#miniWaveform` inside `.mini-progress`; remove the obsolete `#miniProgress` static span in `index.html`.
- [x] T002 [P] Replace the static `.np-progress::before/::after` and `.mini-progress span` styles with `.np-waveform`, `.mini-waveform`, and `.pv-bar` base styles (transform-origin bottom, muted/played colors, idle transition, pointer-events none) in `styles.css`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Create the reusable bar banks, static pattern, and playback split before any reactive behavior.

- [x] T003 Add DOM refs for the waveform hosts and implement `initProgressVisualizer` bank creation (48 full, 32 mini), deterministic static pattern, `.is-played` split toggle, and `updateSeekUI` integration in `app.js`; cover `Visualization Bar Bank.host`, `Visualization Bar Bank.bars`, `Visualization Bar Bank.lastPlayedCount`, `Visualization Bar Bank.seed`, and `Playback Split` ratio semantics from `data-model.md`; remove the `miniProgress` width reference.
- [x] T004 Implement the companion analyser infrastructure in `app.js`: one hidden `Audio`, lazy `AudioContext`/`AnalyserNode`/zero-gain graph, eligible-source check (`blob:`, `data:`, same-origin), run-token guarded state transitions from `Analysis State`, and cleanup guarantees; cite `Audio Energy Frame.freqData` and the single-RAF/source invariants in `data-model.md`.

**Checkpoint**: Bar banks render statically, progress split follows seeks, and the analyser can be started/stopped safely.

---

## Phase 3: User Story 1 - Full-player waveform reacts to music (Priority: P1) MVP

**Goal**: The full-player seek visualization changes with actual audio energy and settles on pause/end.

**Independent Test**: Play a local track, open Now Playing, confirm bars react in rhythm; pause and confirm settling; seek and confirm split changes immediately.

- [x] T005 [US1] Implement full-player frequency-band mapping and smoothing into `Audio Energy Frame.fullLevels` and `Visualization Bar Bank.levels` (48 bars), update bar transforms per frame using the `Bar visual states` formulas in `data-model.md`, and apply static fallback when data is zero/invalid in `app.js`.
- [x] T006 [US1] Wire play/pause/ended and companion playback start/stop for the full-player bank in `app.js`; ensure pause/end settles within 150 ms, stale async starts cannot render, and seeking does not trigger fake motion while paused.

**Checkpoint**: User Story 1 works end-to-end independently on the full-player progress visualization.

---

## Phase 4: User Story 2 - Mini-player visualization reacts in sync (Priority: P1)

**Goal**: The compact mini-player strip reacts to the same track energy in sync with the full-player bank.

**Independent Test**: Close the full player while a track plays and confirm the mini-player bars move with the music and settle on pause/end/track change.

- [x] T007 [US2] Extend the animation tick to compute `Audio Energy Frame.miniLevels` and render the 32-bar `#miniWaveform` bank in `app.js`, sharing the same analyser frame and play/pause/ended lifecycle so both banks settle together; cite `Audio Energy Frame.miniLevels` in `data-model.md`.
- [x] T008 [US2] Ensure track switch/emptied resets stale mini-player bar heights and split, sync companion time/rate on `seeked` and `ratechange`, and verify mini-player layout does not block its buttons/title at compact widths in `styles.css` and `app.js`.

**Checkpoint**: User Stories 1 and 2 both animate in sync and settle independently.

---

## Phase 5: User Story 3 - Graceful fallback and preserved player controls (Priority: P2)

**Goal**: Playback/seeking never break when analysis is unavailable; reduced motion, mute, and cross-origin tracks fall back cleanly.

**Independent Test**: Disable Web Audio or play a cross-origin source; confirm track still plays/seeks with static segmented bars. Check keyboard/pointer seek and reduced-motion behavior.

- [x] T009 [US3] Complete fallback and edge handling in `app.js`: unavailable/blocked Web Audio, cross-origin source, companion play rejection, and reduced-motion media query all show static pattern without throwing or affecting `audio.play()`; mute/zero volume settles bars; reduced-motion changes stop/resume appropriately.
- [x] T010 [US3] Add reduced-motion and responsive rules in `styles.css` for `.pv-bar` transitions and host sizing down to 320 px; verify native `#npSeek` pointer, touch, and keyboard behavior remains above the waveform (`pointer-events: none`).

**Checkpoint**: All user stories are functional, and failure paths preserve playback and controls.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T011 Run `node --check app.js`, `git diff --check`, and existing JS tests (`node --test tests/*.test.js`) to catch regressions.
- [x] T012 Run browser validation from `quickstart.md`: playback reactivity at full/mini, pause/end settle, seek while playing/paused, fallback simulation, reduced motion, and 320 px layout; inspect console/network for errors or new requests.

---

## Dependencies & Execution Order

- Phase 1 (T001–T002) can run in parallel; both must finish before Phase 2.
- Phase 2 (T003–T004) blocks all stories.
- Phase 3 (T005–T006) is the MVP and can be validated before Phase 4.
- Phase 4 (T007–T008) depends on Phase 3's tick/lifecycle.
- Phase 5 (T009–T010) depends on Phase 4 for complete state coverage; fallback hooks from T004 are hardened here.
- Phase 6 (T011–T012) runs after all implementation tasks.

## Parallel Execution Examples

- **Setup**: T001 (`index.html`) and T002 (`styles.css`) in parallel.
- **Foundational**: T003 bar banks and T004 audio graph touch separate concerns but both edit `app.js`, so apply sequentially.
- **Polish**: T011 static checks can run while preparing browser validation script for T012.

## Implementation Strategy

Deliver the MVP with Phases 1–3 (static banks, analyser infrastructure, full-player reactive waveform), validate in the browser, then extend the same energy frame to the mini-player (Phase 4), then harden fallback/accessibility (Phase 5) and run final checks (Phase 6).
