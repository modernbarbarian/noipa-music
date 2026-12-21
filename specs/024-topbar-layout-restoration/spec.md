# Feature Specification: Topbar Layout Restoration

**Feature Branch**: `024-topbar-layout-restoration`
**Created**: 2026-12-21
**Status**: Draft

## User Scenarios & Testing

### User Story 1 - Restore topbar appearance (Priority: P1)
The user returns to the previous compact topbar form. The topbar has no added pseudo-element or enlarged vertical padding, and keeps its existing title/actions behavior.

**Acceptance Scenarios**:
1. **Given** any app tab, **When** the page renders, **Then** the topbar uses its compact prior form and no visual veil or pseudo-element.
2. **Given** the library tab, **When** the page scrolls, **Then** content remains clear of the sticky topbar.

### User Story 2 - Protect every app page (Priority: P1)
All app tabs use consistent scroll spacing so sticky chrome never overlays the first content or focused content.

**Acceptance Scenarios**:
1. **Given** settings, search, home, or library, **When** the page is scrolled to the beginning, **Then** the first content element is fully below the topbar.
2. **Given** long content, **When** it scrolls, **Then** no content is permanently covered at the top edge.

## Requirements

- The topbar must use the prior compact padding and have no pseudo-element.
- Added tab-specific top padding and bottom/topbar masking must not remain.
- Every app tab must expose scroll spacing beneath the sticky topbar.
- The change must not alter bottom navigation behavior.

## Success Criteria

- The topbar DOM has no pseudo-element rendering or added mask gradient.
- Settings, library, search, and home show no overlap in browser geometry checks.
- Existing bottom navigation remains unchanged.
