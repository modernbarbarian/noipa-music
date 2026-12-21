---
description: "Generate implementation tasks"
---

# Tasks: Player Progress Visualization

**Input**: Design documents from `/Users/darinka/noipa-music-main/specs/015-player-progress-visualization`
**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, quickstart.md

**Tests**: No automated test framework; validation is browser-based and syntax/static checks.

## Phase 1: Setup

**Purpose**: Confirm implementation inputs and existing progress markup

- [x] T001 Verify the existing `#npSeek`, `.np-progress`, and `.mini-progress` markup and progress-update code in `/Users/darinka/noipa-music-main/index.html` and `/Users/darinka/noipa-music-main/app.js`

---

## Phase 2: Foundational

**Purpose**: Add shared progress calculation and CSS variables used by all progress views

**⚠️ This phase is required.** All user-story work depends on this foundation.

- [x] T002 Extend the existing seek update path in `/Users/darinka/noipa-music-main/app.js` so `ProgressRatio` is clamped to 0–1 and finite durations produce `ProgressPercent` (data-model.md: ProgressRatio, ProgressPercent)
- [x] T003 Add shared segmented-progress CSS primitives and CSS custom-property defaults in `/Users/darinka/noipa-music-main/styles.css`

---

## Phase 3: User Story 1 - Full-player seek visualization (Priority: P1)

**Goal**: Display an app-styled segmented waveform on `#npSeek` that follows playback and seeking.

**Independent Test**: Open Now Playing, play or seek, and verify the segmented played/remaining areas track the thumb at desktop and 320 px widths.

- [x] T004 [P] [US1] Wrap or annotate `#npSeek` in `/Users/darinka/noipa-music-main/index.html` so it has a dedicated visualization wrapper without removing native range semantics
- [x] T005 [US1] Implement full-player segmented track styling and thumb layering in `/Users/darinka/noipa-music-main/styles.css`
- [x] T006 [US1] Bind `ProgressPercent` to the full-player wrapper’s `--p` property during every existing seek/progress update in `/Users/darinka/noipa-music-main/app.js`

---

## Phase 4: User Story 2 - Mini-player progress visualization (Priority: P1)

**Goal**: Add a compact matching segmented texture to `.mini-progress` while preserving the current mini-player progress width.

**Independent Test**: Hide Now Playing and verify the mini-player line updates in sync with playback and seeking and remains visible at 320 px.

- [x] T007 [P] [US2] Style `.mini-progress` and its fill in `/Users/darinka/noipa-music-main/styles.css` with an app-matched repeating-bar texture
- [x] T008 [US2] Ensure the existing mini-progress width update is clamped and synchronized with `ProgressPercent` in `/Users/darinka/noipa-music-main/app.js`

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Validate accessibility, responsiveness, and visual consistency

- [x] T009 Add mobile/touch and `prefers-reduced-motion` safeguards for both progress visualizations in `/Users/darinka/noipa-music-main/styles.css`
- [x] T010 Run `node --check app.js` and `git diff --check` from `/Users/darinka/noipa-music-main`
- [x] T011 Launch at `http://localhost:4173/` and verify pointer/keyboard seeking, 320 px layout, and mini/full synchronization

---

## Dependencies

- T002–T003 are foundational and must complete before T006 and T008.
- US1 (T004–T006) and US2 (T007–T008) can be implemented in parallel after foundation work.
- T009–T011 follow implementation and validate both stories.

## Parallel Example: Full-player and mini-player progress

- T004 + T007: add the full seek wrapper and style mini progress independently.
- T005 + T008: add full-track CSS and synchronize mini width once shared progress calculation exists.

## Implementation Strategy

### MVP First

Implement the shared progress calculation and full-player seek visualization first (T001–T006), then add the mini-player texture (T007–T008). This delivers the primary requested view before compact matching UI.

### Incremental Delivery

1. Foundation: clamp normalized progress and add CSS primitives.
2. MVP: full-player segmented seek visualization.
3. Parallel compact view: mini-player segmented fill.
4. Polish: accessibility, 320 px validation, syntax checks, browser validation.

---

## Notes

- [P] tasks are parallelizable when they affect different files or have no dependency on incomplete tasks.
- Confirmation of format: All tasks use the required checkbox, sequential ID, optional `[P]` marker, story label in story phases, and exact file paths.
