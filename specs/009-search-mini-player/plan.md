# Implementation Plan: Search Mini Player

**Branch**: `009-search-mini-player` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Keep the existing mini player visible and operable while Search and Download is open. Reshape the search sheet as a bounded in-app panel that reserves space for the bottom navigation and mini player, preventing both controls and results from being covered.

## Technical Context

**Language/Version**: Vanilla JavaScript (ES2022), HTML5, CSS  
**Primary Dependencies**: Existing app shell, IndexedDB, Web Audio, fixed search sheet  
**Storage**: No new persisted data  
**Testing**: Browser smoke via desktop and mobile viewport, `node --check app.js`  
**Target Platform**: Mobile PWA and desktop browser  
**Project Type**: Client-side web application  
**Performance Goals**: Search scrolling and player controls remain responsive; no extra network or storage work  
**Constraints**: Preserve safe-area offsets, bottom navigation, and existing external search behavior  
**Scale/Scope**: One layout/class change plus small app-shell state updates

## Constitution Check

- Local playback remains IndexedDB/Web Audio based: PASS.
- External search remains isolated and existing: PASS.
- No credentials or secrets introduced: PASS.
- No download-policy changes: PASS.
- Existing search fallback behavior remains unchanged: PASS.

## Project Structure

### Documentation (this feature)

```text
specs/009-search-mini-player/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── tasks.md
```

### Source Code (repository root)

```text
index.html
styles.css
app.js
```

**Structure Decision**: Reuse the existing fixed mini-player and search-sheet components. No backend or new route is required.

## Complexity Tracking

No constitution violations. No complexity exception required.
