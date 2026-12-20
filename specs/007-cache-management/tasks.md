# Tasks: Cache and Lyrics Automation

**Input**: Design documents from `/specs/007-cache-management/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, quickstart.md

## Phase 1: Setup

- [x] T001 Verify existing IndexedDB stores and track fields in `/Users/darinka/noipa-music-main/app.js` and `/Users/darinka/noipa-music-main/specs/007-cache-management/data-model.md`.
- [x] T002 Verify settings markup in `/Users/darinka/noipa-music-main/index.html` and style variables in `/Users/darinka/noipa-music-main/styles.css`.

## Phase 2: Foundational

- [x] T003 Add persisted cache/lyrics preference keys and helpers in `/Users/darinka/noipa-music-main/app.js`.
- [x] T004 Add reusable size-formatting and confirmation helpers in `/Users/darinka/noipa-music-main/app.js`.

## Phase 3: User Story 1 - Manage cache (Priority: P1)

**Goal**: Add Settings → Cache with separate sizes and isolated deletion controls.

**Independent Test**: Open Cache, clear one category, reload and verify the other categories and media library remain intact.

- [x] T005 [US1] Add Cache settings row and sheet markup in `/Users/darinka/noipa-music-main/index.html`.
- [x] T006 [US1] Style cache rows and destructive actions in `/Users/darinka/noipa-music-main/styles.css`.
- [x] T007 [US1] Implement cover/lyrics/library size calculation from `Track.image`, `Track.lyrics`, track records and blobs in `/Users/darinka/noipa-music-main/app.js` using `/Users/darinka/noipa-music-main/specs/007-cache-management/data-model.md` categories.
- [x] T008 [US1] Implement separate confirmed deletion actions for cover art, lyrics and media library in `/Users/darinka/noipa-music-main/app.js`.
- [x] T009 [US1] Connect cache sheet open/close and refresh behavior in `/Users/darinka/noipa-music-main/app.js`.

## Phase 4: User Story 2 - Automatic lyrics (Priority: P1)

**Goal**: Persist a toggle and fetch lyrics for newly added tracks when enabled.

**Independent Test**: Enable the toggle, add a new track, reload and verify the setting remains on and available lyrics are cached.

- [x] T010 [US2] Add “Загружать автоматически для новых песен” switch near `/Users/darinka/noipa-music-main/index.html` lyrics settings action.
- [x] T011 [US2] Style the switch consistently with existing settings controls in `/Users/darinka/noipa-music-main/styles.css`.
- [x] T012 [US2] Persist preference `noipa.lyricsAutoLoad` in `/Users/darinka/noipa-music-main/app.js`.
- [x] T013 [US2] Trigger one background lyric fetch after a new track is saved when automatic loading is enabled in `/Users/darinka/noipa-music-main/app.js`.
- [x] T014 [US2] Preserve existing-track behavior and do not overwrite existing `Track.lyrics` values in `/Users/darinka/noipa-music-main/app.js`.

## Phase 5: Polish - Player and Verification

- [x] T015 Anchor the source picker over `#npInlineSource`, add scroll containment and close it on selection/outside press in `/Users/darinka/noipa-music-main/styles.css` and `/Users/darinka/noipa-music-main/app.js`.
- [x] T016 Run `node --check app.js` and browser smoke validation from `/Users/darinka/noipa-music-main/specs/007-cache-management/quickstart.md`.

## Dependencies & Execution Order

- Setup and foundational tasks precede both user stories.
- US1 and US2 can proceed independently after foundational work.
- Final player/popover verification follows implementation.

## Implementation Strategy

1. Complete cache management as MVP (US1).
2. Add automatic lyrics (US2).
3. Finish popover positioning and run browser validation.
