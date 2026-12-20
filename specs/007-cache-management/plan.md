# Implementation Plan: Cache and Lyrics Automation

**Branch**: `007-cache-management` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Add a persistent “Load automatically for new songs” toggle and a Cache settings section. Cache usage is reported separately for cover art, lyrics and media-library data, with confirmation-gated category removals. The source picker is anchored inside the player and closes after selection or outside press.

## Technical Context

**Language/Version**: Vanilla JavaScript, HTML, CSS  
**Primary Dependencies**: IndexedDB wrapper already in app.js; browser Storage API  
**Storage**: IndexedDB tracks/blobs/settings; localStorage for preferences  
**Testing**: Browser smoke test and `node --check app.js`  
**Target Platform**: Modern desktop/mobile browser  
**Project Type**: Static PWA  
**Performance Goals**: Cache calculation under 1 second for typical local libraries  
**Constraints**: No new network credentials; category deletions must be isolated  
**Scale/Scope**: One settings page and existing player source picker

## Constitution Check

- PASS: Media library remains local and is not replaced by external services.
- PASS: Destructive operations affect only the selected cache category.
- PASS: No credentials or tokens are stored.
- PASS: Network fallback and timeout behavior remain unchanged.

## Project Structure

```text
specs/007-cache-management/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── checklists/requirements.md

index.html
app.js
styles.css
```

**Structure Decision**: Implement in the existing static PWA files; no backend or framework migration.
