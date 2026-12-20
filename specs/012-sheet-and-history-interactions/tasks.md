# Tasks: Sheet and History Interactions

**Input**: Design documents from `/specs/012-sheet-and-history-interactions/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Organization**: Tasks are grouped by user story to enable independent implementation and testing.

## Phase 1: Setup (Shared Infrastructure)

- [x] T001 Verify existing player-style presentation classes and rename/history code in `index.html`, `styles.css`, and `app.js`
- [x] T002 Verify feature artifacts and constitution constraints under `specs/012-sheet-and-history-interactions/` and `.specify/memory/constitution.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

- [x] T003 Preserve existing track rename persistence and 600 ms interaction conventions in `app.js`
- [x] T004 Preserve existing localStorage Universal history storage and rerender behavior in `app.js`

**Checkpoint**: Existing presentation and persistence foundations are ready.

---

## Phase 3: User Story 1 - Consistent Rename Sheet Presentation (Priority: P1) 🎯 MVP

**Goal**: Rename opens as a full-screen player-style view and retains existing save/cancel behavior.

**Independent Test**: Open rename, verify prefilled title and artist, cancel without changes, save title/artist, and close by close/backdrop controls.

- [x] T005 [US1] Replace the rename settings-sheet markup in `index.html` with a full-screen player-style rename presentation.
- [x] T006 [P] [US1] Add full-screen rename presentation styles and animation to `styles.css`, referenced against the existing player layout.
- [x] T007 [US1] Update rename open/close functions in `app.js` to toggle the full-screen presentation and body state.
- [x] T008 [US1] Preserve `RenameSheet.Title` and `RenameSheet.Artist` 1–180/0–180 rules from `specs/012-sheet-and-history-interactions/data-model.md` in `app.js`.
- [x] T009 [US1] Preserve Save, Cancel, Close, and backdrop behavior in `app.js` and `index.html`.
- [x] T010 [US1] Preserve unrelated track fields and refresh Library/player metadata after save in `app.js`.

**Checkpoint**: User Story 1 is complete and independently testable.

---

## Phase 4: User Story 2 - Remove Universal Search History by Long Press (Priority: P1)

**Goal**: A 600 ms hold removes only the pressed search-history chip and suppresses the subsequent search click.

**Independent Test**: With multiple history chips, tap one normally and long-press another; verify ordinary tap searches, long press removes only that chip, and no search runs from the long press.

- [x] T011 [P] [US2] Add pointer timer and state handling for a 600 ms history-chip hold in `app.js`.
- [x] T012 [US2] Remove only the selected `SearchHistoryItem.value` from existing localStorage history and rerender in `app.js`.
- [x] T013 [US2] Suppress ordinary click after completed long press and preserve normal tap search behavior in `app.js`.
- [x] T014 [US2] Cancel pending hold and removal on pointer movement/cancel/up-before-600-ms in `app.js`.
- [x] T015 [US2] Add touch-action and held-state styling for history chips in `styles.css`.

**Checkpoint**: User Stories 1 and 2 are both independently functional.

---

## Phase 5: Polish & Cross-Cutting Concerns

- [x] T016 [P] Run `node --check app.js` and fix syntax errors.
- [x] T017 [P] Run `git diff --check`.
- [x] T018 Run browser validation scenarios from `specs/012-sheet-and-history-interactions/quickstart.md`.
- [x] T019 Verify rename cancel/save and history reload behavior in the browser.
- [x] T020 Mark completed tasks in `specs/012-sheet-and-history-interactions/tasks.md` after validation.

---

## Dependencies & Execution Order

### Phase Dependencies

- Setup (Phase 1): no dependencies.
- Foundational (Phase 2): depends on Setup and blocks both user stories.
- User Story 1 (Phase 3): can proceed after Foundational.
- User Story 2 (Phase 4): can proceed after Foundational.
- Polish (Phase 5): depends on both stories.

### Parallel Opportunities

- T006 and T015 affect styles independently but should be coordinated into the same stylesheet.
- T005/T006/T007 can proceed after markup/style assumptions are fixed.
- T011–T015 can be implemented independently from rename presentation tasks.

## Parallel Example: User Story 1

```text
T006 [P] [US1] Add rename player-style styles in styles.css
T005 [US1] Rebuild rename markup in index.html
T007 [US1] Update rename open/close behavior in app.js
```

## Parallel Example: User Story 2

```text
T011 [P] [US2] Add hold timer behavior in app.js
T015 [P] [US2] Add held-state chip styles in styles.css
```

## Implementation Strategy

### MVP First

1. Complete Setup and Foundational phases.
2. Implement and validate User Story 1.
3. Implement and validate User Story 2.
4. Run final browser and syntax validation.
