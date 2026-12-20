# Implementation Plan: Rename Artist and Move Icon Selection

**Branch**: `011-rename-artist-move-icon` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Extend the existing track rename sheet with an artist field, persist title and artist changes in the existing track record, and move the icon-selection row from the Application settings card into the Appearance card without changing existing icon behavior.

## Technical Context

**Language/Version**: Vanilla JavaScript, HTML, CSS

**Primary Dependencies**: Existing browser APIs, IndexedDB wrapper, settings sheet helpers

**Storage**: Browser IndexedDB track records and localStorage icon preference

**Testing**: Node syntax check, browser interaction validation, IndexedDB reload verification

**Target Platform**: Existing responsive web/PWA target

**Project Type**: Single static web application

**Performance Goals**: Rename save and Library refresh visible within 10 seconds

**Constraints**: Offline-first, preserve unrelated track fields, no external credentials

**Scale/Scope**: One rename sheet and one settings-row relocation

## Constitution Check

- PASS: Track data remains local in IndexedDB.
- PASS: No external source or credential behavior is changed.
- PASS: Rename updates only existing track metadata fields.
- PASS: Icon preference remains client-local; no migration or network dependency is added.

## Project Structure

### Documentation (this feature)

```text
specs/011-rename-artist-move-icon/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code (repository root)

```text
index.html
app.js
styles.css
```

**Structure Decision**: Reuse existing static web-app structure and settings sheets; no new modules or services.

## Complexity Tracking

No constitution violations or extra abstractions are required.
