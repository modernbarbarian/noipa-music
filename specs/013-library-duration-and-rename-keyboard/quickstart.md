# Quickstart: Library Duration and Rename Keyboard

## Prerequisites

- Serve the repository root locally.
- Load at least one Library track with duration metadata.

## Validation

1. Open the Library and verify the header shows track count, total size, and duration.
2. Validate below-hour text, for example `45 мин`.
3. Validate at least 61 minutes, for example `1 час 1 мин`.
4. Open rename on a narrow/mobile viewport.
5. Focus the title or artist input and verify the sheet remains above the keyboard-safe visible area.
6. Verify Save, Cancel, Close, and backdrop dismissal still work.

## Automated Checks

```sh
node --check app.js
git diff --check
```
