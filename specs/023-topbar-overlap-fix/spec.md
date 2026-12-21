# Feature Specification: Topbar overlap protection

**Feature Branch**: `023-topbar-overlap-fix`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "Вот пример перекрывания других объектов" with a settings screenshot.

## User Scenarios & Testing

### User Story 1 - Sticky header never exposes overlapping content (P1)

When settings or other app sections are scrolled beneath the sticky topbar, content is not visible as overlapping text or controls inside or immediately below the header.

**Acceptance Scenarios**:
1. Given a settings page is scrolled, when content passes under the topbar, then it is covered by a soft blur/fade zone and remains unreadable beneath the header.
2. Given the topbar is visible, when content starts below it, then there is clear breathing space between the header and the first settings group.

### Edge Cases

- The expanded now-playing view remains unchanged.
- Safe-area insets remain respected.

## Requirements

- **FR-001**: Add a continuous blur/fade mask below the sticky topbar.
- **FR-002**: Keep tab content from starting in the topbar overlap area.
- **FR-003**: Preserve bottom navigation behavior and expanded player layout.

## Success Criteria

- **SC-001**: No settings text or controls visibly overlap the topbar area during scrolling.
- **SC-002**: Browser verification shows a blur zone directly below the topbar.
- **SC-003**: No horizontal overflow or player regressions.
