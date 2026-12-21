# Feature Specification: Apple glass navigation

**Feature Branch**: `020-apple-glass-navigation`
**Created**: 2026-12-21
**Status**: Draft

## User Scenarios & Testing

### User Story 1 - Independent floating chrome (Priority: P1)
As a music app user, I want the top bar and bottom navigation to look like independent rounded native containers, with page content visibly blurred behind them.

**Why this priority**: This is the primary visual request and establishes the Apple-like shell.

**Acceptance Scenarios**:
1. **Given** the app is open, **When** the page is scrolled, **Then** the top and bottom chrome remain visually separated from content and retain translucent glass surfaces.
2. **Given** either chrome is rendered, **When** content moves behind it, **Then** the content is blurred and cannot visually merge with the panel.

### User Story 2 - Selected bottom-tab glass state (Priority: P1)
As a user, I want the active bottom navigation section to have a distinct glass capsule so it is immediately recognizable.

**Acceptance Scenarios**:
1. **Given** the user selects another tab, **When** the tab state changes, **Then** the selected glass capsule moves smoothly to that item.
2. **Given** navigation buttons are displayed, **When** one is keyboard-focused or touched, **Then** it has an immediate visible focus/pressed state.

### User Story 3 - Native motion and accessibility (Priority: P2)
As a user, I want transitions to feel continuous and calm, matching Apple-style spring-like motion without flashes or layout jumps.

**Acceptance Scenarios**:
1. **Given** the user switches tabs, **When** motion is enabled, **Then** the active capsule and labels animate using transform/opacity only.
2. **Given** reduced-motion is enabled, **When** switching tabs, **Then** animation is removed and state changes remain immediate.

## Requirements

### Functional Requirements

- **FR-001**: The topbar MUST be inset from viewport edges and rendered as a rounded translucent glass panel.
- **FR-002**: The bottom navigation MUST be inset from viewport edges and rendered as a rounded translucent glass panel, independent from page content.
- **FR-003**: The active bottom-tab state MUST use a separate glass selection capsule that tracks the active item.
- **FR-004**: Tab and panel transitions MUST animate without animating layout dimensions, position, width, or height.
- **FR-005**: The UI MUST preserve keyboard focus visibility and reduced-motion behavior.
- **FR-006**: The implementation MUST preserve existing tab routing and active-section behavior.

### Key Entities

- **ChromePanel**: topbar or bottom navigation glass surface with inset spacing and elevation.
- **TabSelection**: active bottom-tab visual capsule associated with the selected tab target.

## Success Criteria

- **SC-001**: Both chrome panels remain independently rounded and separated from content at all supported viewport sizes.
- **SC-002**: Switching between all four tabs produces a visible active glass capsule move in under 500 ms.
- **SC-003**: Reduced-motion mode completes tab state changes with no visual transition.
- **SC-004**: Existing tab routing remains functional for Home, Search, Library, and Settings.

## Assumptions

- Existing project styles and tokens remain the source of colors and spacing.
- The change is limited to topbar and bottom navigation chrome.
