# Feature Specification: Bottom chrome spacing

**Feature Branch**: `022-bottom-chrome-spacing`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "Дай им чуть больше пространства. Это область перекрывают другие объекты. Сделай блюр за bottom nav и всё, что ниже его."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Topbar has safe separation (Priority: P1)

The library header remains visually isolated from nearby content while it stays at the top of the screen. Scrolling content must not overlap or visually crowd the header.

**Why this priority**: A crowded or overlapping top bar makes navigation difficult and visually noisy.

**Independent Test**: Scroll the library and inspect the topbar area at the viewport edges.

**Acceptance Scenarios**:

1. **Given** the library is open, **When** content scrolls beneath the topbar, **Then** the topbar has sufficient separation and remains unobstructed.
2. **Given** the topbar is visible, **When** the screen is opened from a small viewport, **Then** the header controls remain within the available header area.

### User Story 2 - Bottom navigation masks lower content (Priority: P1)

The lower navigation dock visually separates itself from content below and behind it with a strong blur and dimming transition.

**Why this priority**: Prevents track rows and controls from appearing fragmented behind the navigation.

**Independent Test**: Scroll with and without the mini-player and inspect everything below the bottom dock.

**Acceptance Scenarios**:

1. **Given** content is behind the bottom navigation, **When** the dock is visible, **Then** that content is blurred and dimmed beneath the dock instead of remaining crisp.
2. **Given** the mini-player is hidden or visible, **When** the lower chrome renders, **Then** the dock remains readable and does not affect expanded-player behavior.

### Edge Cases

- Reduced-motion mode MUST preserve the static glass effect.
- The expanded now-playing view MUST keep its existing layout and controls.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The application MUST increase the visual separation around the sticky topbar without changing its title or actions.
- **FR-002**: The application MUST apply a continuous background blur beneath the bottom navigation.
- **FR-003**: The application MUST preserve scrolling and interaction within content areas.
- **FR-004**: The bottom navigation blur MUST remain independent from the expanded player.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No track, search, or control row visibly overlaps the topbar text or action button.
- **SC-002**: Content directly beneath and below the bottom dock appears blurred and subdued in browser verification.
- **SC-003**: No horizontal overflow or expanded-player regression is introduced.

## Assumptions

- The existing Apple-style glass design remains the visual baseline.
- Safe-area insets continue to control mobile edge spacing.
