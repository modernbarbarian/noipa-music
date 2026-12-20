# Tasks: Rename Artist and Move Icon Selection

**Input**: Design documents from `/specs/011-rename-artist-move-icon/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Organization**: Tasks are grouped by user story to enable independent implementation and testing.

## Phase 1: Setup (Shared Infrastructure)

- [x] T001 Verify existing rename sheet, track fields, and icon settings markup in `index.html` and `app.js`
- [x] T002 Verify feature artifacts and constitution constraints are available under `specs/011-rename-artist-move-icon/` and `.specify/memory/constitution.md`

## Phase 2: Foundational (Blocking Prerequisites)

- [x] T003 Add the artist input to the existing rename sheet markup in `index.html`
- [x] T004 Add separate rename title/artist references and validation state in `app.js`

**Checkpoint**: Rename foundation and icon markup location are ready for story implementation.

## Phase 3: User Story 1 - Rename a track artist (Priority: P1) 🎯 MVP

**Goal**: Users can edit prefilled title and artist values in the rename sheet.

**Independent Test**: Long-press a track, change its artist, save, reload, and verify only track title/artist metadata changed.

- [x] T005 [US1] Read `Track.artist` and prefill the artist field alongside title in `app.js`, with `Track.title` and `Track.artist` limits from `specs/011-rename-artist-move-icon/data-model.md`
- [x] T006 [US1] Update `saveTrackRename` in `app.js` to trim and persist title and artist separately according to `data-model.md`, while preserving all unrelated track fields
- [x] T007 [US1] Allow a blank artist to be saved and reject blank or whitespace-only title values in `app.js`
- [x] T008 [US1] Refresh Library/player metadata after saving title or artist in `app.js`
- [x] T009 [US1] Preserve existing cancel, close, backdrop, escape, focus, and 600 ms long-press behavior in `app.js`
- [x] T010 [US1] Label both rename fields as `Название песни` and `Исполнитель` in `index.html`

**Checkpoint**: User Story 1 is complete and independently testable.

## Phase 4: User Story 2 - Move icon selection under Appearance (Priority: P1)

**Goal**: The existing icon-selection control appears inside the Appearance settings card.

**Independent Test**: Open Settings and verify "Выбор иконки" is in "Оформление" and opens the existing icon sheet.

- [x] T011 [P] [US2] Move the existing `iconSettingBtn` markup into the Appearance card in `index.html`
- [x] T012 [P] [US2] Remove the duplicate icon-row markup from the Application card in `index.html`
- [x] T013 [US2] Preserve existing `iconSettingBtn` bindings and icon status updates in `app.js`
- [x] T014 [US2] Verify Appearance layout remains consistent with existing settings-row styles in `styles.css`

**Checkpoint**: User Stories 1 and 2 are both independently functional.

## Phase 5: Polish & Cross-Cutting Concerns

- [x] T015 [P] Run `node --check app.js` and fix syntax errors
- [x] T016 [P] Run `git diff --check`
- [x] T017 Run browser validation scenarios in `specs/011-rename-artist-move-icon/quickstart.md`
- [x] T018 Verify renamed artist persists after reload and unrelated track fields remain unchanged
- [x] T019 Mark completed tasks in this tasks.md after validation

## Dependencies & Execution Order

### Phase Dependencies

- Setup (Phase 1): no dependencies
- Foundational (Phase 2): depends on Setup and blocks both user stories
- User Stories (Phase 3–4): can proceed independently after Foundational
- Polish (Phase 5): depends on both stories

### User Story Dependencies

- US1: independent
- US2: independent

## Implementation Strategy

### MVP First

1. Complete Setup and Foundational phases.
2. Implement US1 and validate artist/title rename independently.
3. Implement US2 and validate icon placement independently.
