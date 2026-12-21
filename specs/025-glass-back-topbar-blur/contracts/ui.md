# Contracts: Glass Back Navigation and Topbar Blur

## UI Contract

### Settings sub-sheet back

- Surface: each Settings sub-sheet
- Control: compact glass back button
- Action: returns to the previous Settings surface
- Invariants:
  - active tab remains Settings
  - sub-sheet content is hidden on return
  - no duplicated back-stack entries

### Songs back

- Surface: Songs view
- Control: glass back button replacing the plain “Медиатека” affordance
- Action: returns to the library overview
- Invariants:
  - back stack entry is removed cleanly
  - library stats/content update on return

### Top panel

- Surface: persistent top bar
- Visual contract:
  - frosted-glass blur behind the panel
  - readable title and stats
  - no layout overlap with content
- Behavior:
  - remains sticky above scrolling content
  - supports environments without backdrop blur via fallback tint

## Accessibility Contract

- Each back control exposes a clear accessible name.
- Controls are keyboard focusable.
- Focus and active states are visible.
- The Songs back control must not rely on visible text alone for its meaning.

## Non-Goals

- No URL routing changes.
- No persistence changes.
- No new settings pages.
- No changes to bottom tab switching semantics beyond preserving the active tab during back navigation.
