# Implementation Plan: Newest-First Library and Compact Auto Theme Label

**Branch**: `017-newest-first-theme-label` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/017-newest-first-theme-label/spec.md`

## Summary

Change the library display order so the most recently added tracks appear first, and shorten the automatic theme option label to "Авто" so it fits narrow segmented buttons. Both are small UI changes that preserve stored library data, playback behavior, and theme preference semantics.

## Technical Context

**Language/Version**: Vanilla JavaScript ES2022, HTML5, CSS

**Primary Dependencies**: None (static PWA, existing IndexedDB and localStorage usage)

**Storage**: Existing track records in IndexedDB (`addedAt` timestamp) and existing theme preference in localStorage; no schema or data migration

**Testing**: `node --check app.js`, `git diff --check`, `node --test tests/*.test.js`, headless browser validation of list order and 320 px theme controls

**Target Platform**: Modern desktop and mobile browsers; offline PWA

**Project Type**: Static web application / PWA

**Performance Goals**: Library ordering adds negligible work on load; no additional network requests or animations

**Constraints**: Preserve existing track data and playback state; no new dependencies; keep theme selector behavior and accessibility intact; bump the service worker cache version for updated HTML/CSS

**Scale/Scope**: Local music libraries of hundreds to thousands of tracks; two UI adjustments in library overview/songs list and settings theme selector

## Constitution Check

*GATE: Pass (pre-Phase 0 and post-Phase 1).*

- **Local library first**: Sorting remains local and works offline; theme label stays client-side with no network dependency.
- **Safe external sources**: No changes to external search, download, or track-save validation paths.
- **No stored credentials**: No credentials or tokens involved.
- **No restriction bypass**: No DRM, scraping, or access-control changes.
- **Progressive enhancement / fallback**: Both changes are presentational; playback, library loading, and theme fallback behavior remain unchanged when optional capabilities are unavailable.

## Project Structure

### Documentation (this feature)

```text
specs/017-newest-first-theme-label/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 validation guide
├── contracts/
│   └── ui-contract.md   # Phase 1 UI contract
└── checklists/
    └── requirements.md
```

### Source Code (repository root)

```text
index.html   # Shorten automatic theme button label to "Авто"
styles.css   # Keep segmented theme label on one line within narrow buttons
app.js       # Sort library tracks newest-first when loading
sw.js        # Bump shell cache version after markup/style update
```

**Structure Decision**: Single static PWA at repository root; no new modules or dependencies are needed.

## Design

1. **Library ordering**: Sort the loaded `state.tracks` array by `addedAt` descending in `loadLibrary()`. Coerce missing/invalid timestamps to `0` so legacy undated tracks fall after dated ones; rely on the language's stable sort to preserve relative order for equal timestamps. Because the songs list, quick songs cards, and play queue derive from `state.tracks`, this single canonical order covers all library-derived views. No records are rewritten.
2. **Immediate visibility**: Existing add/import paths call `loadLibrary()` after saving, so new records are sorted to the top and re-rendered without a reload while keeping the current track ID/playback intact.
3. **Compact theme label**: Change the automatic theme segment text in `index.html` from "Автоматическая" to "Авто". Add non-wrapping text behavior to `.theme-segment` so labels stay on one line inside the three-column segmented control down to 320 px. `data-theme-choice="auto"`, ARIA radio semantics, selection logic, and stored preference are unchanged.
4. **Cache refresh**: Increment `CACHE` in `sw.js` so installed/PWA clients receive the updated HTML and CSS.

## Complexity Tracking

No constitution violations or added complexity.
