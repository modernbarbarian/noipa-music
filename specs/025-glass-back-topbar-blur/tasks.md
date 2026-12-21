# Tasks: Glass Back Navigation and Topbar Blur

**Input**: Design documents from `/specs/025-glass-back-topbar-blur/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Not explicitly requested; validation is manual/browser-based per the quickstart.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Web app**: `index.html`, `styles.css`, `app.js` at repository root

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [x] T001 Confirm the running browser target and current topbar/Songs/Settings DOM states in `index.html`, `styles.css`, and `app.js`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T002 Add a shared glass back-button visual pattern in `styles.css`
- [x] T003 Reuse the existing Settings sub-sheet close/native-back flow in `app.js`; no helper duplication needed
- [x] T004 Strengthen the topbar frosted-glass treatment and fallback in `styles.css`

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Return from Settings Sub-sheets with a Glass Back Button (Priority: P1) 🎯 MVP

**Goal**: Settings sub-sheets show a compact glass back button that returns to the Settings main surface without breaking the active tab or navigation state.

**Independent Test**: Open any Settings sub-sheet and press the new back button. Confirm the app returns to the main Settings screen with no trapped state.

### Implementation for User Story 1

- [x] T005 [US1] Add glass back buttons to Settings sub-sheets in `index.html`
- [x] T006 [US1] Reuse existing Settings sub-sheet close/native-back handlers in `app.js`
- [x] T007 [US1] Style the Settings sub-sheet back controls with the shared glass pattern in `styles.css`

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently

---

## Phase 4: User Story 2 - Replace the Songs Back Control with an Apple-Style Glass Button (Priority: P1)

**Goal**: The Songs view back control becomes a compact glass back button instead of the plain “Медиатека” label.

**Independent Test**: Open the Songs view, confirm the old text control is replaced by a glass back button, and verify it returns to the library overview.

### Implementation for User Story 2

- [x] T008 [US2] Replace the Songs back markup with a glass back button in `index.html`
- [x] T009 [US2] Reuse the existing Songs back handler with the new control in `app.js`
- [x] T010 [US2] Adjust `.songs-back` styling to the shared glass pattern in `styles.css`

**Checkpoint**: At this point, User Stories 1 AND 2 should both work independently

---

## Phase 5: User Story 3 - Stronger Blur Behind the Top Panel (Priority: P2)

**Goal**: The top panel visibly frosts the content behind it while staying readable and layout-stable.

**Independent Test**: Scroll content under the top panel and verify the blur is visible without harming readability.

### Implementation for User Story 3

- [x] T011 [US3] Tune topbar backdrop blur, tint, and fallback for light/dark mode in `styles.css`
- [x] T012 [US3] Verify topbar readability and layout behavior across library and settings views in the browser
- [x] T013 [US1/US2/US3] Re-test all Settings sub-sheets and Songs after reload; confirm header/back glass filters and page/topbar spacing
- [x] T014 [US1/US3] Remove visible bar borders/pseudo masks, add non-overlapping sheet header padding, and unify VMP back control
- [x] T015 [US1] Remove the "Поиск и скачивание" sheet header area from `index.html`
- [x] T016 [US1/US2] Apply compact centered subpage topbar pattern and independent left back control across Settings, Media, VMP, and rename views
- [x] T017 [US1/US2] Browser-test Icon and Songs subpages; verify 180px compact topbar, centered title, 38px independent left glass back, and restored parent title
- [x] T018 [US1] Replace the desktop app icon and icon picker options with a neutral audio-cassette design across all four color variants; remove duplicate Songs heading
- [x] T019 [US3] Remove bottom-nav pseudo strip and hide bottom navigation and mini-player while the expanded now-playing player is open; raise now-playing above app chrome and verify no overlap

**Checkpoint**: All user stories should now be independently functional

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] T013 [P] Polish focus/active states for all glass back controls in `styles.css`
- [ ] T014 [P] Confirm accessibility labels and contrast for the new back buttons in the browser
- [ ] T015 Run the quickstart validation flow for this feature

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phases 3–5)**: Depend on Foundational phase completion
  - User Story 1 and User Story 2 can proceed in priority order after the foundation is ready
  - User Story 3 can be completed after or in parallel with the back-button work, then validated
- **Polish (Phase 6)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 2 (P1)**: Can start after Foundational (Phase 2) - May share the same button style but remains independently testable
- **User Story 3 (P2)**: Can start after Foundational (Phase 2) - Independent visual enhancement to the top panel

### Within Each User Story

- Markup and wiring before styling
- Core navigation behavior before polish
- Story complete before moving to next priority

### Parallel Opportunities

- T002 and T004 touch the same stylesheet area; keep them sequential to avoid merge noise
- T005, T006, and T007 are one story flow; T008, T009, and T010 are another
- T013 and T014 can run in parallel because they target different concerns (visual polish and accessibility verification)

---

## Parallel Example: User Story 1

```text
Task: Add glass back buttons to Settings sub-sheets in index.html
Task: Wire Settings sub-sheet back actions to the existing close/native-back flow in app.js
Task: Style the Settings sub-sheet back controls with the shared glass pattern in styles.css
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Test the Settings sub-sheet back flow independently

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → demo if ready
3. Add User Story 2 → Test independently → demo if ready
4. Add User Story 3 → Test independently → demo if ready
5. Finish with polish and accessibility checks

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Commit after each task or logical group
- Avoid: vague tasks, same-file conflicts, and breaking the existing Settings/Songs navigation flow
