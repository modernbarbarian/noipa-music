# Feature Specification: Standalone iPhone topbar safe-area layout

**Feature Branch**: `main`
**Created**: 2026-12-25
**Status**: Implemented

## User Scenarios & Testing

### User Story 1 - Topbar no longer overlaps content in installed iPhone PWA (Priority: P1)

A user opens «Медиатека» from the iPhone 15 Home Screen (standalone PWA, `black-translucent` status bar). The floating topbar sits below the status bar without covering page content, and the same layout still works in a regular browser tab.

**Why this priority**: In standalone mode `env(safe-area-inset-top)` is about 59 px while the topbar was still laid out at the top of the document and only visually shifted down by its sticky offset, leaving it over the page content.

**Independent Test**: Emulate a 59 px top safe area, inspect the topbar and content rectangles at scroll 0 and after scrolling, and confirm the topbar follows the safe area while the content begins below it and nothing shows in the status-bar strip.

### User Story 2 - Existing iPhone gets the fix after update (Priority: P1)

A user who already installed the web app reloads it and receives the updated stylesheet instead of the cached old shell.

**Why this priority**: The service worker caches the app shell, so without a cache revision the visual fix is not delivered.

**Independent Test**: Inspect `sw.js` cache key and verify it differs from `music-player-v70`.

## Functional Requirements

- **FR-001**: The document MUST reserve flow space equal to the sticky topbar offset, including `env(safe-area-inset-top)`.
- **FR-002**: The topbar MUST use the same safe-area offset token as the reserved space so normal layout and sticky position cannot drift apart.
- **FR-003**: Scrolled page content MUST NOT show in the status-bar area above the topbar.
- **FR-004**: The fix MUST apply in both standalone PWA and ordinary browser modes without breaking existing sheets or controls.
- **FR-005**: The service-worker shell cache MUST be bumped for the changed stylesheet.

## Success Criteria

- With `--safe-top: 59px`, topbar top is 67 px, body padding-top is 67 px, and content starts at or below the topbar bottom.
- The fixed strip above the topbar is 67 px tall, uses the active theme background, and does not intercept pointer events.
- After scrolling, the topbar stays at 67 px while page content passes beneath the covered strip.
- Existing Node tests and new layout regression tests pass; no console errors in Chromium.
