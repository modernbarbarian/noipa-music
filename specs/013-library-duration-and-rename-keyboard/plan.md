# Implementation Plan: Library Duration and Rename Keyboard

**Branch**: `013-library-duration-and-rename-keyboard` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Add aggregate track duration to the existing Library statistics and make the rename view compact with visual-viewport keyboard-aware positioning.

## Technical Context

**Language/Version**: Vanilla JavaScript (ES2020+) and HTML5/CSS

**Primary Dependencies**: Existing browser APIs, IndexedDB wrapper, visualViewport API with CSS fallback

**Storage**: Track metadata remains in IndexedDB; no new persistence is required

**Testing**: `node --check app.js`, `git diff --check`, browser validation

**Target Platform**: Responsive desktop/mobile browser, including iPhone Safari

**Project Type**: Static progressive web application

**Performance Goals**: Duration summary updates with existing Library renders; no extra network or storage operations

**Constraints**: No new dependencies; preserve rename persistence and closing behavior

**Scale/Scope**: Existing app.js, styles.css, and index.html

## Constitution Check

- PASS — aggregate duration is read from local track metadata.
- PASS — no external-source integration or credential changes.
- PASS — no new persistence.
- PASS — no DRM/download behavior changes.
- PASS — no network fallback changes.

## Project Structure

### Documentation

```text
specs/013-library-duration-and-rename-keyboard/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── tasks.md
```

### Source Code

```text
app.js
styles.css
index.html
```

**Structure Decision**: Keep the static application structure and change only existing source touchpoints.

## Complexity Tracking

No constitution violations or additional architecture layers required.
