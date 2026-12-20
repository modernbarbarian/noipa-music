# Tasks: Rename tracks and automatic cover downloads

**Input**: Design documents from `/specs/010-track-rename-cover-auto/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, quickstart.md

**Organization**: Tasks are grouped by user story to enable independent implementation and testing.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the existing app structure and feature artifacts

- [x] T001 [P] Verify existing Library row, settings toggle, IndexedDB, and cover lookup entry points in `app.js` and `index.html`
- [x] T002 [P] Verify feature design artifacts are present under `specs/010-track-rename-cover-auto/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Add shared constants and UI primitives used by both stories

- [x] T003 Add the cover auto-load localStorage key and persisted preference helpers in `app.js` (canonical key `noipa.coverAutoLoad`, default false)
- [x] T004 Add or reuse a modal rename sheet with title input, save, and cancel controls in `index.html`
- [x] T005 Style the rename sheet and cover toggle consistently with existing settings sheets in `styles.css`

**Checkpoint**: Foundation ready; user stories can proceed independently

---

## Phase 3: User Story 1 - Rename a track by long press (Priority: P1) 🎯 MVP

**Goal**: Long-pressing a Library track opens an editable rename dialog containing the current title.

**Independent Test**: Long-press a row, edit the prefilled title, save, reload, and verify title persistence without audio or metadata changes.

### Implementation for User Story 1

- [x] T006 [US1] Add a 600 ms long-press/context-menu handler for `.track` rows in `app.js`, preventing ordinary tap or swipe from triggering rename
- [x] T007 [US1] Open the rename sheet with `Track.title || Track.name` prefilled in `app.js`; align `Track.title` validation with `data-model.md` (trimmed, non-empty, max 180 characters)
- [x] T008 [US1] Implement save/cancel behavior in `app.js`; on save update only the IndexedDB `Track.title` field and refresh Library/player metadata
- [x] T009 [US1] Reject blank or whitespace-only names and preserve the original title in `app.js`
- [x] T010 [US1] Add accessible sheet labels, input focus, save/cancel actions, and escape/backdrop behavior in `index.html` and `app.js`

**Checkpoint**: User Story 1 is complete and independently testable

---

## Phase 4: User Story 2 - Toggle automatic cover downloads (Priority: P1)

**Goal**: Settings → Covers provides a persisted toggle for automatic cover lookup on newly added tracks.

**Independent Test**: Change the toggle, reload, add a track, and verify lookup starts only when enabled; existing covers remain unchanged.

### Implementation for User Story 2

- [x] T011 [P] [US2] Add a `role="switch"` row labeled exactly "Загружать автоматически для новых песен" below the source row in the Covers card in `index.html`
- [x] T012 [US2] Initialize and update the toggle from the persisted cover auto-load preference in `app.js`
- [x] T013 [US2] Gate automatic cover lookup for newly saved tracks in `app.js`, preserving existing covers and active lookups
- [x] T014 [US2] Show a clear enabled/disabled confirmation toast and persist the toggle state in `app.js`
- [x] T015 [US2] Verify the toggle remains accessible and visually consistent in `styles.css`

**Checkpoint**: User Stories 1 and 2 are both independently functional

---

## Phase 5: Polish & Cross-Cutting Concerns
- [x] T016 [P] Run `node --check app.js` and fix syntax errors
- [x] T017 [P] Run `git diff --check` and inspect the final diff
- [x] T018 Execute the browser validation scenarios in `specs/010-track-rename-cover-auto/quickstart.md`
- [x] T019 Verify no track audio, blob, ID, artist, cover, or duration fields are modified by rename; preserve existing cover lookup behavior

---

## Dependencies & Execution Order
### Phase Dependencies

- Setup (Phase 1): no dependencies
- Foundational (Phase 2): depends on Phase 1; blocks both stories
- User Stories (Phase 3+): depend on Phase 2 and may be implemented independently
- Polish (Phase 5): depends on both stories

### User Story Dependencies

- **US1**: independent; no dependency on US2
- **US2**: independent; no dependency on US1

### Parallel Opportunities

- T001 and T002 can run in parallel.
- T011 and T015 can proceed in parallel after the shared foundation is ready.
- US1 and US2 implementation can proceed independently after Phase 2.

### Parallel Example: User Story 1

```text
T006 Add long-press handling in app.js
T010 Add rename sheet accessibility markup in index.html
```

### Parallel Example: User Story 2

```text
T011 Add toggle markup in index.html
T015 Style toggle state in styles.css
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phases 1–2.
2. Implement Phase 3.
3. Validate rename flow independently.
4. Add US2 incrementally after MVP validation.

### Incremental Delivery

1. Foundation ready.
2. Add and verify track renaming.
3. Add and verify cover auto-load toggle.
4. Run final browser and syntax validation.
