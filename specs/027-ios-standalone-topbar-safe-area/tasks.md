# Tasks: Standalone iPhone topbar safe-area layout

**Input**: Design documents from `/Users/darinka/noipa-music-main/specs/027-ios-standalone-topbar-safe-area/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/pwa-safe-area-layout.md`

## Phase 1: Setup

- [x] T001 Confirm root cause and existing PWA metadata/layout rules in `/Users/darinka/noipa-music-main/index.html`, `/Users/darinka/noipa-music-main/styles.css`, and `/Users/darinka/noipa-music-main/sw.js`.

## Phase 2: User Story 1 - Topbar no longer overlaps content in installed iPhone PWA (P1)

- [x] T002 [US1] Add shared `--topbar-top` safe-area token and reserve flow space with `body` top padding in `/Users/darinka/noipa-music-main/styles.css`.
- [x] T003 [US1] Align sticky `.topbar` top with `--topbar-top` and add fixed non-interactive `body::before` status-bar strip in `/Users/darinka/noipa-music-main/styles.css`.
- [x] T004 [US1] Add regression test for PWA metadata and safe-area CSS invariants in `/Users/darinka/noipa-music-main/tests/pwa-safe-area.test.js`.
- [x] T005 [US1] Validate initial and scrolled geometry in Chromium with simulated `--safe-top: 59px` and confirm no console errors.

## Phase 3: User Story 2 - Existing iPhone gets the fix after update (P1)

- [x] T006 [US2] Advance service-worker shell cache from `music-player-v70` to `music-player-v71` in `/Users/darinka/noipa-music-main/sw.js`.
- [x] T007 [US2] Run `node --test tests/*.test.js` and `git diff --check`.

## Dependencies

- T001 precedes T002–T004.
- T002 precedes T003.
- T005 depends on T002–T004.
- T006 is independent of CSS edits; T007 follows all implementation edits.
