# Implementation Plan: Native back and icon redraw

**Branch**: `021-native-back-and-icons` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Technical Context
- Existing vanilla HTML/CSS/JS app.
- Navigation has top-level tabs and several modal/settings sheets.
- The library has a Songs subview with an existing Back button.
- Expanded now-playing is separate and must not change.

## Implementation
- Add a centralized UI-history stack for nested app views.
- Connect Back gestures/shortcuts/Browser History to only the topmost overlay/subview.
- Hide scrollbars at page and list containers while retaining overflow scrolling.
- Replace bottom navigation SVGs with consistent native-style vector geometry; especially redesign media-library cassette icon.

## Validation
- Verify back closes one level at a time.
- Verify expanded player remains unchanged.
- Verify no scrollbars in major sections.
- Verify icons at 24 px and on active/inactive states.
