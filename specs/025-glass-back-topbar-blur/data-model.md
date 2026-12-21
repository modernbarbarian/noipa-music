# Data Model: Glass Back Navigation and Topbar Blur

## Entities

### Settings sub-sheet

- **Purpose**: Secondary settings surface shown from the main Settings list.
- **State**:
  - visible/hidden
  - linked to a specific Settings sheet ID
  - associated close/back action
- **Relationships**:
  - belongs to the Settings tab
  - pushes a native back entry when opened
  - returns to the Settings list when closed

### Songs view

- **Purpose**: Media-library detail view listing saved songs.
- **State**:
  - active library view mode (`overview` vs `songs`)
  - back destination (`library overview`)
  - back stack entry ID (`library-songs`)
- **Relationships**:
  - entered from the library overview
  - returns to library overview via back button

### Top panel

- **Purpose**: Persistent top bar with title, stats, and actions.
- **State**:
  - sticky positioning
  - frosted-glass visual treatment
  - visible above scrolling content
- **Relationships**:
  - overlays content behind it via backdrop blur
  - remains readable across light/dark themes

### Glass back control

- **Purpose**: Compact translucent back affordance.
- **State**:
  - chevron or back glyph
  - accessible name
  - focus/active/hover presentation
  - target back action
- **Relationships**:
  - appears in Settings sub-sheets and the Songs view
  - triggers the same navigation path as the existing close/back behavior

## Validation Rules

- Settings sub-sheet back must not change the active bottom tab away from Settings.
- Songs back must return to the appropriate previous view, not a hard-coded unrelated screen.
- Topbar blur must keep title/stats readable.
- All back controls must be keyboard-focusable and screen-reader labeled.
- If backdrop blur is unavailable, controls and topbar must still be usable.

## State Transitions

- Settings main list → Settings sub-sheet:
  - open sub-sheet
  - push native back entry
- Settings sub-sheet → Settings main list:
  - press glass back button
  - close sub-sheet
  - remove/pops native back entry if applicable
- Library overview → Songs:
  - open Songs
  - push `library-songs`
- Songs → Library overview:
  - press glass back button
  - set library view back to overview
  - remove `library-songs`
