# Tasks: Apple glass navigation

**Input**: Design documents from `/specs/020-apple-glass-navigation/`

## Phase 1: Setup

- [ ] T001 Inspect existing topbar, bottom-nav, and setActiveTab implementation in `styles.css` and `app.js`.

## Phase 2: Foundational

- [ ] T002 Extend the existing CSS token layer with glass chrome elevation and inset values in `styles.css`.

## Phase 3: User Story 1 - Independent floating chrome (Priority: P1)

- [ ] T003 [US1] Convert `#topbar` to an inset rounded translucent glass panel in `styles.css`.
- [ ] T004 [US1] Convert `#bottomNav` to an independent inset floating glass panel in `styles.css`.

## Phase 4: User Story 2 - Selected bottom-tab glass state (Priority: P1)

- [ ] T005 [US2] Add one active-selection element inside `#bottomNav` in `index.html`.
- [ ] T006 [US2] Synchronize the selection element to the active tab in `app.js`.
- [ ] T007 [US2] Add pressed and keyboard-focus states for every bottom-nav item in `styles.css`.

## Phase 5: User Story 3 - Native motion (Priority: P2)

- [ ] T008 [US2] Use transform/opacity-only transitions for glass states in `styles.css`.
- [ ] T009 [US3] Add `prefers-reduced-motion` fallback for chrome and active selection in `styles.css`.

## Phase 6: Polish and Verification

- [ ] T010 Verify topbar and bottom nav at desktop/mobile widths with browser screenshots.
- [ ] T011 Verify all four tabs preserve existing routing and active state.
- [ ] T012 Verify reduced-motion behavior and keyboard focus.

## Dependencies

- T002 blocks T003-T009.
- T005 and T006 cooperate through `setActiveTab()`.
- T010-T012 follow implementation tasks.

## Implementation Strategy

Deliver P1 chrome and active capsule first, then P2 motion/accessibility verification.
