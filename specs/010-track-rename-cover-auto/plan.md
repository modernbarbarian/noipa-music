# Implementation Plan: Rename tracks and automatic cover downloads

**Branch**: `010-track-rename-cover-auto` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Add a touch/desktop long-press rename flow to Library track rows, with the current title prefilled and editable, and add a persisted Covers setting that gates automatic cover lookup for newly added tracks.

## Technical Context

**Language/Version**: Vanilla JavaScript, HTML, CSS in a static browser app  
**Primary Dependencies**: Existing IndexedDB wrapper and cover lookup functions; no new dependency  
**Storage**: IndexedDB track records plus localStorage for the cover auto-load preference  
**Testing**: Browser interaction validation, `node --check app.js`, `git diff --check`  
**Target Platform**: Modern desktop and mobile browsers  
**Project Type**: Single-page static web application  
**Performance Goals**: Rename dialog opens within 700 ms of hold; toggle and title update without reload  
**Constraints**: Preserve audio blobs and track metadata; do not launch network work with the setting off  
**Scale/Scope**: Local Library and one settings preference

## Constitution Check

- Local-first storage: track title updates remain in IndexedDB. PASS.
- External source isolation: automatic cover lookup stays behind existing cover functions and source validation. PASS.
- No credentials: no new credential storage. PASS.
- No DRM bypass: no changes to audio sourcing. PASS.
- Resilience: existing cover lookup fallback and timeout behavior remains; off state skips lookup. PASS.

## Project Structure

```text
specs/010-track-rename-cover-auto/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── checklists/requirements.md

app.js
index.html
styles.css
```

**Structure Decision**: Implement as a focused change in the existing static app; reuse existing track rendering, IndexedDB mutation, settings toggle patterns, and cover lookup lifecycle.

## Complexity Tracking

No constitution violations. No complexity exemptions are required.
