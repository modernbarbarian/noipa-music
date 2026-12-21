---
description: "Task list for Newest-First Library and Compact Auto Theme Label"
---

# Tasks: Newest-First Library and Compact Auto Theme Label

**Input**: Design documents from `/specs/017-newest-first-theme-label/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: No new automated test tasks were explicitly requested; validation uses the existing automated checks plus the browser scenarios in quickstart.md.

**Organization**: Tasks are grouped by user story to enable independent implementation and verification.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2)
- Include exact file paths in descriptions

## Path Conventions

- Static PWA at repository root: `index.html`, `styles.css`, `app.js`, `sw.js`

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the existing project baseline before making targeted edits.

- [X] T001 [P] Record baseline checks for `app.js` (`node --check app.js`), formatting (`git diff --check`), and existing Node tests in `tests/`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented.

No foundational work is required: this feature reuses the existing track storage, theme state, and service worker shell.

---

## Phase 3: User Story 1 - Newest tracks appear first in the library (Priority: P1) 🎯 MVP

**Goal**: Display the songs list, quick songs, and library-derived order with the most recently added tracks first, immediately after adding/importing and after reload, without changing stored data or playback.

**Independent Test**: With tracks added at different times, confirm the songs list is newest-first, adding a track places it first immediately, reload keeps the order, and playback state is untouched.

### Implementation for User Story 1

- [X] T002 [US1] Update the library sort in `app.js` (`loadLibrary`) from ascending to descending by `addedAt`, normalizing missing/non-finite values to `0` and relying on stable sort for ties, following [data-model.md](../../specs/017-newest-first-theme-label/data-model.md) `Library Track.addedAt` and `Library Track.id`; do not modify stored records or playback state. Keep existing post-import `loadLibrary()` re-render path so new tracks appear first immediately.
- [X] T003 [US1] Validate US1 in the browser per [quickstart.md](../../specs/017-newest-first-theme-label/quickstart.md) scenarios 1-3: songs list and quick songs order newest-first, new imported track appears first immediately and after reload, equal/missing timestamps sort deterministically with undated last, and current playback/record data remain intact.

**Checkpoint**: User Story 1 works independently and forms the MVP.

---

## Phase 4: User Story 2 - Compact auto theme option fits narrow screens (Priority: P2)

**Goal**: Change the automatic theme option label to "Авто" so it fits on one line inside the segmented button at 320 px while preserving selection, ARIA state, and stored theme preference.

**Independent Test**: Open Settings at 320 px, confirm the theme options read "Дневная", "Ночная", "Авто", the automatic label fits without clipping/wrapping/overflow, and selecting "Авто" persists across reload.

### Implementation for User Story 2

- [X] T004 [US2] Shorten the automatic theme button text to `Авто` in `index.html` (`data-theme-choice="auto"`), preserving `data-theme-choice`, `aria-checked`, and preference handling per [data-model.md](../../specs/017-newest-first-theme-label/data-model.md) `Theme Option.visible label`, `Theme Option.data-theme-choice`, `Theme Option.aria-checked`, and `Theme Option.stored theme preference`.
- [X] T005 [P] [US2] Add single-line label handling (`white-space: nowrap`) to `.theme-segment` in `styles.css` so the labels stay fully visible without wrapping or increasing control height at narrow widths, supporting [data-model.md](../../specs/017-newest-first-theme-label/data-model.md) `Theme Option.visible label` validation rules.
- [X] T006 [US2] Validate US2 in the browser per [quickstart.md](../../specs/017-newest-first-theme-label/quickstart.md) scenario 4: at 320 px the three labels read "Дневная", "Ночная", "Авто" with no clipping, wrapping, or horizontal overflow; selecting "Авто" applies the automatic theme, exposes the selected radio state, and persists after reload.

**Checkpoint**: User Stories 1 and 2 both work independently.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Update offline shell metadata and run final verification.

- [X] T007 [P] Bump the service worker cache version in `sw.js` so installed/PWA clients receive the updated `index.html` and `styles.css`.
- [X] T008 Run automated checks: `node --check app.js`, `git diff --check`, and `node --test tests/*.test.js`; fix any failures.
- [X] T009 Verify the implementation against [contracts/ui-contract.md](../../specs/017-newest-first-theme-label/contracts/ui-contract.md) and [spec.md](../../specs/017-newest-first-theme-label/spec.md), then run convergence/consistency analysis and confirm checklist items remain valid.
- [X] T010 Clean up any temporary local server or headless browser processes started for validation without stopping unrelated user processes.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Can start immediately; baseline check has no code dependency.
- **Foundational (Phase 2)**: None required.
- **User Story 1 (Phase 3)**: No dependency on US2; start after setup. T003 depends on T002.
- **User Story 2 (Phase 4)**: Independent of US1; T006 depends on T004 and T005. T004 and T005 can run in parallel (`index.html` and `styles.css`).
- **Polish (Phase 5)**: T007 can run once T004/T005 are complete; T008–T010 depend on US1 and US2 completion.

### User Story Dependencies

- **User Story 1 (P1)**: Independent; only touches `app.js`.
- **User Story 2 (P2)**: Independent; only touches `index.html` and `styles.css`.

### Within Each User Story

- Implementation precedes browser validation.
- Polish cache bump follows UI file changes and precedes final checks.

### Parallel Opportunities

- T004 (`index.html`) and T005 (`styles.css`) can be done in parallel.
- T007 (`sw.js`) can run in parallel with validation preparation, though it should land after UI changes.
- Different user stories touch disjoint source files and can be staffed in parallel.

---

## Parallel Example: User Story 2

```bash
# Launch both UI edits in parallel:
Task: "Shorten automatic theme button text to Авто in index.html"
Task: "Add white-space: nowrap to .theme-segment in styles.css"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete T001 baseline checks.
2. Complete T002 (newest-first sorting).
3. Validate T003 independently.
4. Stop for MVP review if desired; US2 is independent.

### Incremental Delivery

1. Setup baseline → ready.
2. US1 → newest-first library works → validate.
3. US2 → compact "Авто" label works → validate.
4. Polish (SW cache bump, automated checks, contract/consistency verification, cleanup).

### Parallel Team Strategy

- Workstream A: US1 in `app.js` and browser validation.
- Workstream B: US2 in `index.html`/`styles.css` and browser validation.
- Combine at Polish phase for cache bump and full checks.

---

## Notes

- `[P]` tasks touch different files or are independent.
- `[Story]` labels map each implementation task to its user story.
- Do not change stored `addedAt` values, theme storage keys, or external media logic.
- Follow existing Russian UI conventions; only the automatic theme label changes.
