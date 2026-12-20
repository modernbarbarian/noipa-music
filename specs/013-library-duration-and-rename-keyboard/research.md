# Research: Library Duration and Rename Keyboard

## Decisions

- **Aggregate duration**: Sum `track.duration` values only when finite and positive; round the total seconds to whole minutes for display.
- **Duration labels**: Russian uses `мин`, `час`, and `ч`/`мин` forms as natural compact text; English uses `min` and `hr`/`min`.
- **Visual viewport positioning**: Use `window.visualViewport` offsets and height to set a CSS variable for the compact rename sheet; fall back to the existing viewport layout.
- **Compact presentation**: Apply mobile-only max-width and top-oriented positioning, while preserving desktop behavior.

## Alternatives Considered

- Using `track.duration` only: rejected because missing metadata should not add invalid values.
- Fixed keyboard CSS offset: rejected because iPhone keyboard height varies and visualViewport is more reliable.
