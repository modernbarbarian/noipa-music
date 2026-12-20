# Tasks: Now Playing Interactions

## Phase 1: Setup
- [X] T001 Verify existing now-playing and lyrics implementations in `/Users/darinka/noipa-music-main/app.js`.

## Phase 2: Foundational
- [X] T002 Add track-scoped lyrics source preference helpers in `/Users/darinka/noipa-music-main/app.js`.
- [X] T003 Update lyrics lookup to accept one selected source while preserving global settings fallback in `/Users/darinka/noipa-music-main/app.js`.

## Phase 3: User Story 1 - Long downward swipe collapse (P1)
- [X] T004 [US1] Add pointer/touch gesture tracking to `#nowPlaying` in `/Users/darinka/noipa-music-main/app.js`.
- [X] T005 [US1] Reject short, horizontal, picker and lyrics-scroll gestures in `/Users/darinka/noipa-music-main/app.js`.
- [X] T006 [US1] Close the now-playing view when the gesture exceeds the long-swipe threshold in `/Users/darinka/noipa-music-main/app.js`.

## Phase 4: User Story 2 - Single per-track lyrics source (P2)
- [X] T007 [US2] Render exactly one active source in inline picker in `/Users/darinka/noipa-music-main/app.js`.
- [X] T008 [US2] Replace global toggle behavior with per-track source selection in `/Users/darinka/noipa-music-main/app.js`.
- [X] T009 [US2] Force cache bypass and reload the selected track from the chosen source in `/Users/darinka/noipa-music-main/app.js`.
- [X] T010 [US2] Persist the selected source on the track and prevent stale async responses in `/Users/darinka/noipa-music-main/app.js`.

## Phase 5: Polish
- [X] T011 Run Node syntax validation for `/Users/darinka/noipa-music-main/app.js`.
- [X] T012 Run browser smoke tests for swipe and source refresh in `/Users/darinka/noipa-music-main`.
