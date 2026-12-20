# Feature Specification: Search Mini Player

**Feature Branch**: `009-search-mini-player`  
**Created**: 2026-12-21  
**Status**: Draft  
**Input**: User description: "мини-плеер должен отображаться в разделе поиск и скачивание. если это невозможно, то переработай раздел поиска"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Keep playback visible while searching (Priority: P1)

As a listener, I can see and control the currently playing track while the Search and Download section is open, so that searching does not interrupt playback context.

**Why this priority**: The mini player is primary persistent playback control and must remain visible across the app sections.

**Independent Test**: Start a track, open Search and Download, and verify that the mini player is visible above the bottom navigation and controls playback.

**Acceptance Scenarios**:

1. **Given** a track is playing or paused, **When** the user opens Search and Download, **Then** the mini player remains visible without covering the search controls or results.
2. **Given** the mini player is visible in Search and Download, **When** the user taps play/pause or next, **Then** playback changes without leaving the search screen.
3. **Given** no track is active, **When** the user opens Search and Download, **Then** no empty mini player is shown.

### User Story 2 - Redesign Search and Download if overlay is not viable (Priority: P2)

As a listener, I can use Search and Download as a usable in-app screen instead of a placeholder or obstructive overlay.

**Why this priority**: The search surface must remain usable when an always-visible player is added.

**Independent Test**: Open Search and Download and verify search, history, results, downloads, and bottom padding remain reachable on a small mobile viewport.

**Acceptance Scenarios**:

1. **Given** Search and Download is open, **When** results exceed the viewport, **Then** results scroll independently and the mini player stays accessible.
2. **Given** the mini player is active, **When** the user scrolls the search results to the bottom, **Then** the final result remains above both the player and bottom navigation.

### Edge Cases

- A mini player must not block the search input or the primary search button.
- Opening the now-playing full screen must suppress or replace the mini player presentation without leaving duplicate controls.
- Small viewport heights must provide enough scrollable content without clipping.
- Search and Download remains usable while a track has no cover image or artist metadata.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The application MUST display the active mini player whenever Search and Download is open and a track is active.
- **FR-002**: The mini player MUST remain above Search and Download content while not covering the search input or primary result actions.
- **FR-003**: Mini-player play/pause and next controls MUST continue to work while Search and Download is open.
- **FR-004**: Search and Download MUST reserve viewport space for the persistent mini player and bottom navigation.
- **FR-005**: The final search result and download actions MUST remain reachable when the mini player is active.
- **FR-006**: When no track is active, the mini player MUST remain hidden.

### Key Entities *(include if feature involves data)*

- **Active track**: track identifier, title, artist, cover, and playback state used by the mini player.
- **Search and Download view**: search input, history, result list, loading state, and available download actions.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of tested desktop and mobile viewport smoke cases with an active track, the mini player is visible in Search and Download.
- **SC-002**: The search input, primary search action, and first result remain unobstructed at all tested viewport widths.
- **SC-003**: The last search result can be reached and its download action activated while the mini player is active.
- **SC-004**: No duplicate mini-player control surface appears when opening the full now-playing view.

## Assumptions

- The existing mini-player implementation can be reused without redesigning playback state.
- Search and Download will be changed in layout only if necessary to prevent overlay collisions.
- The supported mobile layout remains below the fixed bottom navigation area.
