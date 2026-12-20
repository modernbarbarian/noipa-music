# Quickstart: Sheet and History Interactions

## Prerequisites

- Serve the repository root locally.
- Load at least one Library track.
- Open Universal search and create at least two history chips.

## Validation

1. Open Settings/Library and long-press or activate a track rename control.
2. Confirm the rename view opens with player-like full-screen presentation and an animated close transition.
3. Confirm title and artist are prefilled, Save/Cancel/close work, and cancel leaves metadata unchanged.
4. In Universal search, tap a history chip and confirm it starts the existing search.
5. Long-press a different history chip for approximately 600 ms.
6. Confirm only that chip disappears immediately and no search starts.
7. Confirm remaining chips still work by tapping normally.
8. Reload Universal search and confirm remaining history entries persist.

## Automated Checks

```sh
node --check app.js
git diff --check
```
