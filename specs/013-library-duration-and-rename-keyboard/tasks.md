# Tasks: Library Duration and Rename Keyboard

**Input**: Design documents from `/specs/013-library-duration-and-rename-keyboard/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, quickstart.md

## Phase 1: Setup (Shared Infrastructure)

- [x] T001 Verify existing duration metadata and Library statistics touchpoints in `app.js`
- [x] T002 Verify existing rename view and visual viewport support points in `index.html` and `styles.css`

## Phase 2: Foundational (Blocking Prerequisites)

- [x] T003 Preserve existing track duration metadata and avoid new persistence in `app.js`
- [x] T004 Preserve existing rename save/cancel/close behavior in `app.js`

## Phase 3: User Story 1 - Library duration summary (Priority: P1) 🎯 MVP

**Goal**: Add aggregate playback duration to Library statistics.

**Independent Test**: Verify totals below and above 60 minutes in Library stats.

- [x] T005 [P] [US1] Add whole-minute duration formatting in `app.js` for `Library Summary.TotalDuration`
- [x] T006 [US1] Sum valid positive `Track Duration.durationSeconds` values in `updateStats()` in `app.js`
- [x] T007 [US1] Append localized aggregate duration to stats text in `app.js`
- [x] T008 [US1] Preserve missing-duration tracks as zero in `app.js`

**Checkpoint**: Library statistics show count, size, and aggregate duration.

## Phase 4: User Story 2 - Compact rename view on iPhone (Priority: P1)

**Goal**: Keep rename compact and above the iPhone software keyboard.

**Independent Test**: Open rename in a mobile viewport and focus inputs while the visual viewport height changes.

- [x] T009 [P] [US2] Add compact mobile rename sizing and top-safe positioning in `styles.css`
- [x] T010 [US2] Add visual-viewport resize/offset synchronization in `app.js`
- [x] T011 [US2] Apply keyboard-safe viewport CSS variables to `renameTrackSheet` in `app.js`
- [x] T012 [US2] Reset visual-viewport positioning on rename close in `app.js`
- [x] T013 [US2] Preserve all rename save/cancel/close behavior in `app.js`

**Checkpoint**: Rename remains compact and keyboard-safe on iPhone-sized viewports.

## Phase 5: Polish & Cross-Cutting Concerns

- [x] T014 [P] Run `node --check app.js` and fix syntax errors
- [x] T015 [P] Run `git diff --check`
- [x] T016 Run browser validation from `specs/013-library-duration-and-rename-keyboard/quickstart.md`
- [x] T017 Verify 61-minute and sub-60-minute duration formatting
- [x] T018 Verify compact rename behavior and Save/Cancel persistence
- [x] T019 Mark completed tasks in `specs/013-library-duration-and-rename-keyboard/tasks.md`

## Dependencies & Execution Order

- User Story 1 and User Story 2 both depend on the foundational tasks.
- US1 and US2 can proceed independently after T003-T004.
- Polish depends on both user stories.

## Parallel Example: User Story 1

- T005 and T008 are independent duration formatting and edge-case tasks.

## Parallel Example: User Story 2

- T009 can be implemented independently while T010-T012 update app behavior.

## Implementation Strategy

1. Complete setup and foundational tasks.
2. Implement US1 Library duration summary.
3. Implement US2 compact keyboard-safe rename.
4. Run browser and syntax validation.
