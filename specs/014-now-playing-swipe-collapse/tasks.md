# Tasks: Now Playing Swipe Collapse

**Input**: Design documents from `/specs/014-now-playing-swipe-collapse/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, quickstart.md

## Phase 1: Setup (Shared Infrastructure)

- [x] T001 Verify existing Now Playing markup and pointer handler touchpoints in `app.js` and `index.html`
- [x] T002 Verify existing player transform and animation styles in `styles.css`

## Phase 2: Foundational (Blocking Prerequisites)

- [x] T003 Preserve existing close button, playback controls, and protected control behavior in `app.js`
- [x] T004 Preserve existing Now Playing opening animation and reduced-motion behavior in `styles.css`

## Phase 3: User Story 1 - Direct downward swipe collapse (Priority: P1) 🎯 MVP

**Goal**: Drag the fullscreen player downward, follow the finger, snap back short drags, and collapse at the bottom.

**Independent Test**: Open Now Playing and perform downward, horizontal, short, and bottom-threshold pointer gestures.

- [x] T005 [P] [US1] Add runtime transform tracking for `GestureSession.offsetY` in `app.js`
- [x] T006 [US1] Add valid upper-area pointer recognition and protected-control exclusions in `app.js`
- [x] T007 [US1] Add 80-percent visual-viewport collapse threshold in `app.js`
- [x] T008 [US1] Add snap-back and animated close transitions in `app.js`
- [x] T009 [US1] Reset gesture state on pointer cancel or lost capture in `app.js`
- [x] T010 [P] [US1] Add dragging transform and snap/close CSS state in `styles.css`
- [x] T011 [US1] Preserve keyboard, button, lyrics, artwork, seek, and scrolling interactions in `app.js`

**Checkpoint**: Player follows valid downward drags and has working snap-back and bottom collapse behavior.

## Phase 4: Polish & Cross-Cutting Concerns

- [x] T012 [P] Run `node --check app.js` and fix syntax errors
- [x] T013 [P] Run `git diff --check`
- [x] T014 Run browser gesture validation from `specs/014-now-playing-swipe-collapse/quickstart.md`
- [x] T015 Verify short drag, bottom drag, horizontal drag, and control protection
- [x] T016 Mark completed tasks in `specs/014-now-playing-swipe-collapse/tasks.md`

## Dependencies & Execution Order

- Phase 2 foundations block User Story 1.
- User Story 1 has no dependency on another story.
- Polish depends on User Story 1 completion.

## Parallel Example: User Story 1

- T005 and T010 can be implemented independently in `app.js` and `styles.css`.
- T006-T009 share gesture state and must be integrated together in `app.js`.

## Implementation Strategy

1. Complete setup and foundational phases.
2. Implement User Story 1 as the MVP.
3. Validate browser behavior and regressions.

## Phase 5: Convergence

- [x] T017 [US1] Disable snap-back and close transitions under `prefers-reduced-motion: reduce` in `styles.css` while preserving gesture movement and threshold behavior (Edge Case: reduced motion; partial)
