# Tasks: Search Mini Player

**Input**: Design documents from `/specs/009-search-mini-player/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, quickstart.md

## Phase 1: Setup (Shared Infrastructure)

- [ ] T001 Verify current search-sheet and mini-player layout state in /Users/darinka/noipa-music-main/styles.css and /Users/darinka/noipa-music-main/app.js

## Phase 2: Foundational (Blocking Prerequisites)

- [ ] T002 Add a body-level search-open state in /Users/darinka/noipa-music-main/app.js so openUni()/closeUni() expose or remove the state
- [ ] T003 Add search-specific stacking and reserved-height rules in /Users/darinka/noipa-music-main/styles.css using existing safe-area variables

**Checkpoint**: Foundation ready; mini player can be safely visible above Search and Download.

## Phase 3: User Story 1 - Keep playback visible while searching (Priority: P1) 🎯 MVP

**Goal**: Display and operate the existing mini player while Search and Download is open.

**Independent Test**: Start a track, open Search and Download, verify the mini player is visible and play/pause/next still work.

- [ ] T004 [US1] Lower Search and Download stacking below the existing bottom nav and mini player in /Users/darinka/noipa-music-main/styles.css
- [ ] T005 [US1] Constrain .search-tab-sheet height when an active mini player is present in /Users/darinka/noipa-music-main/styles.css
- [ ] T006 [US1] Verify openUni()/closeUni() in /Users/darinka/noipa-music-main/app.js keep the body search state synchronized

**Checkpoint**: User Story 1 is functional and testable independently.

## Phase 4: User Story 2 - Redesign Search and Download layout (Priority: P2)

**Goal**: Keep the search input, history, results, and final download actions reachable around the persistent mini player.

**Independent Test**: Open a search with enough results, scroll to the end, and activate the final download action while the mini player is active.

- [ ] T007 [US2] Add bottom reserved padding to the search sheet in /Users/darinka/noipa-music-main/styles.css
- [ ] T008 [US2] Prevent the mini player from covering the search input or primary search action in /Users/darinka/noipa-music-main/styles.css
- [ ] T009 [US2] Verify the now-playing full-screen state suppresses duplicate mini-player overlap in /Users/darinka/noipa-music-main/app.js and /Users/darinka/noipa-music-main/styles.css

**Checkpoint**: Search and Download remains usable with an active mini player.

## Phase 5: Polish & Cross-Cutting Concerns

- [ ] T010 Run node syntax validation for /Users/darinka/noipa-music-main/app.js
- [ ] T011 Run desktop/mobile browser smoke validation against /Users/darinka/noipa-music-main/specs/009-search-mini-player/quickstart.md
- [ ] T012 Mark implementation tasks complete and review final changes in /Users/darinka/noipa-music-main/specs/009-search-mini-player/tasks.md

## Dependencies & Execution Order

- Phase 1 → Phase 2 → User Story 1 → User Story 2 → Polish
- User Story 2 depends on the search shell foundation and can use the existing mini-player state without new data fields.

## Parallel Opportunities

- T004 and T005 can be implemented together in /Users/darinka/noipa-music-main/styles.css.
- T006 and T009 can be reviewed together in /Users/darinka/noipa-music-main/app.js.
- T010 can run independently while browser smoke is prepared.

## Implementation Strategy

### MVP First

Complete T001-T006 first, then validate User Story 1 independently before polishing User Story 2.
