# Feature Specification: Native back and icon redraw

**Feature Branch**: `021-native-back-and-icons`
**Created**: 2026-12-21
**Status**: Draft

## User Scenarios & Testing

### User Story 1 - Gesture-like back behavior (Priority: P1)
As a user, I want each page-level item or subitem to have a visible and functional back action so I can return through nested sections without leaving the whole app.

**Acceptance Scenarios**:
1. **Given** a settings subsection or library subview is open, **When** the user presses Back or its close control, **Then** only that subview closes and the previous view remains open.
2. **Given** a top-level tab is open, **When** the user uses Back, **Then** the app returns to the previous top-level tab or existing app history state.

### User Story 2 - No page scrollbar (Priority: P1)
As a user, I want all page and section scrolling without a visible desktop scrollbar.

**Acceptance Scenarios**:
1. **Given** content is taller than the viewport, **When** the user scrolls, **Then** content scrolls normally without a visible track or thumb.
2. **Given** the expanded now-playing player is open, **When** it scrolls or swipes, **Then** its existing behavior remains unchanged.

### User Story 3 - Redrawn desktop icons (Priority: P1)
As a user, I want every bottom navigation icon and relevant desktop-style control to be coherently redrawn in a native vector style.

**Acceptance Scenarios**:
1. **Given** the bottom navigation is shown, **When** the active or inactive state changes, **Then** all icons remain sharp, aligned, and consistent.
2. **Given** the media-library icon is displayed, **When** viewed at 24 px, **Then** it reads as an audio cassette without text or a label.

## Requirements

- **FR-001**: Add Back behavior for nested views and settings subviews.
- **FR-002**: Preserve the expanded now-playing player behavior.
- **FR-003**: Hide visible scrollbar tracks/thumbs across page containers and section lists, except intentionally scrollable controls only when required.
- **FR-004**: Redraw bottom navigation icons and desktop-style controls with consistent stroke geometry and SVG vectors.
- **FR-005**: Implement browser history-aware Back behavior without interrupting music playback.

## Success Criteria

- **SC-001**: Every nested view has a working Back action or close control.
- **SC-002**: No visible scrollbar appears in regular page, settings, library, or search sections.
- **SC-003**: The library icon clearly reads as a cassette at its native rendered size.
- **SC-004**: Expanded now-playing player visual and interaction behavior remains unchanged.
