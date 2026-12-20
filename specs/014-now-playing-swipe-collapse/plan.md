# Implementation Plan: Now Playing Swipe Collapse

**Branch**: `014-now-playing-swipe-collapse` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/014-now-playing-swipe-collapse/spec.md`

## Summary

Add a direct-manipulation downward swipe to the existing fullscreen Now Playing player. The player follows pointer movement through a runtime transform, snaps back when released short of the threshold, and translates offscreen before hiding when the visual viewport bottom threshold is reached.

## Technical Context

**Language/Version**: Vanilla JavaScript ES2022, HTML5, CSS

**Primary Dependencies**: Browser Pointer Events and Web Animations; no external dependency

**Storage**: N/A

**Testing**: `node --check app.js`, browser gesture validation, `git diff --check`

**Target Platform**: Modern desktop/mobile browsers

**Project Type**: Static PWA

**Performance Goals**: 60 fps tracking; snap-back within 350 ms

**Constraints**: Preserve playback and existing controls; respect reduced-motion preferences

**Scale/Scope**: One gesture handler and one player transition state

## Constitution Check

*GATE: Pass.*

- No media storage or external network behavior changes.
- No credentials or protected content behavior changes.
- Existing close control remains an accessible fallback.

## Project Structure

### Documentation (this feature)

```text
specs/014-now-playing-swipe-collapse/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code (repository root)

```text
app.js                                  # Pointer gesture session and close state
styles.css                              # Player transform and snap/close CSS
index.html                              # Existing Now Playing DOM
specs/014-now-playing-swipe-collapse/  # Feature artifacts
tests/                                  # Existing project tests
```

**Structure Decision**: Enhance the existing static PWA in place; no new service, entity storage, or API is required.

## Complexity Tracking

No constitution violations. No complexity exemptions required.
