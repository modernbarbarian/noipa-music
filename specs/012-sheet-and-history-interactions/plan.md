# Implementation Plan: Sheet and History Interactions

**Branch**: `012-sheet-and-history-interactions` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Make rename editing reuse the existing full-screen, animated player presentation model rather than the settings-sheet layout. Add 600 ms long-press removal for individual Universal search-history chips, preserving ordinary click search behavior and preventing the click after a completed long press.

## Technical Context

**Language/Version**: Vanilla JavaScript (ES2020+) and HTML5/CSS

**Primary Dependencies**: Existing browser APIs, localStorage, IndexedDB wrapper

**Storage**: Track metadata remains in IndexedDB; Universal search history remains in localStorage

**Testing**: `node --check app.js`, `git diff --check`, browser interaction validation

**Target Platform**: Responsive desktop/mobile browser with pointer and touch support

**Project Type**: Static progressive web application

**Performance Goals**: Long-press gesture response within 600 ms; no layout shift or unrelated metadata writes

**Constraints**: No new dependencies; preserve existing save semantics and sheet closing behavior

## Constitution Check

- PASS — local media remains IndexedDB-backed.
- PASS — no external-source integration or credentials change.
- PASS — no new persistence outside existing localStorage history and IndexedDB track metadata.
- PASS — no DRM or download-limit behavior changes.
- PASS — no network fallback behavior changes.

## Project Structure

### Documentation

```text
specs/012-sheet-and-history-interactions/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code

```text
index.html  # Rename sheet markup
styles.css  # Rename/player presentation styles
app.js      # Rename sheet and history gesture behavior
```

**Structure Decision**: Keep the static application structure and change only existing markup, styles, and event bindings.

## Complexity Tracking

No constitution violations or additional architecture layers required.
