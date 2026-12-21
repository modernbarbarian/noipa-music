# Feature Specification: Newest-First Library and Compact Auto Theme Label

**Feature Branch**: `017-newest-first-theme-label`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "сортировка песен: показывать сначала новые треки; сократи название до Авто (не вмещается в клавише на узких экранах)"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Newest tracks appear first in the library (Priority: P1)

A user who adds or imports music expects the most recently added tracks to appear at the top of the songs list, so new music is immediately easy to find without scrolling past older tracks.

**Why this priority**: The library now stores a growing collection; showing old items first hides newly added tracks and forces manual searching.

**Independent Test**: With several tracks having different addition times, open the library and confirm the newest is first; add another track, confirm it appears first immediately and remains first after reloading the app.

**Acceptance Scenarios**:

1. **Given** a library with several tracks added at different times, **When** the user views the songs list, **Then** tracks are ordered from most recently added to oldest added.
2. **Given** an existing library, **When** the user adds or imports a new track, **Then** the new track appears at the top of the songs list without reloading and remains at the top after reload.
3. **Given** the user reloads the application, **When** the library loads, **Then** the newest-first order is preserved and no track data is lost.
4. **Given** two tracks share the same addition time or have no recorded addition time, **When** the list is displayed, **Then** ordering remains deterministic, with undated legacy tracks placed after dated tracks and existing relative order preserved among ties.

---

### User Story 2 - Compact auto theme option fits narrow screens (Priority: P2)

A user on a narrow phone screen opens theme settings and sees the automatic theme option fully inside its segmented button instead of clipped or cramped text.

**Why this priority**: The current long label overflows its control on narrow screens, reducing readability and making the three-way theme selector look broken.

**Independent Test**: Open the settings page at a narrow mobile width such as 320 px and confirm the third theme option reads "Авто", fits within its button without clipping or wrapping, and still selects the automatic theme.

**Acceptance Scenarios**:

1. **Given** the user opens settings on a narrow screen, **When** the theme selector is visible, **Then** the automatic option is labeled "Авто" and the full label fits inside its button.
2. **Given** the automatic option is displayed as "Авто", **When** the user activates it, **Then** the automatic theme is selected and its selected state is exposed as before.
3. **Given** the automatic theme is active, **When** the user opens settings, **Then** the button shows "Авто" as the selected theme option.

---

### Edge Cases

- A newly added track has the same timestamp as an existing track: the list keeps a stable, predictable relative order.
- Legacy tracks have no addition timestamp: they sort after dated tracks without disappearing.
- Adding tracks while the app is open updates the visible list order immediately.
- The currently playing track must not be interrupted or changed by reordering the library.
- The shortened theme label must not alter the current theme behavior, stored preference, or the accessible grouping of the three choices.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The library songs list MUST display tracks ordered from newest added to oldest added.
- **FR-002**: Newly added or imported tracks MUST appear at the top of the songs list immediately after being added.
- **FR-003**: The newest-first order MUST persist across application reloads without modifying or losing stored track data.
- **FR-004**: Sorting MUST be deterministic for tracks with equal or missing addition timestamps; missing timestamps are treated as older than any dated track.
- **FR-005**: The automatic theme option in the theme selector MUST be labeled "Авто".
- **FR-006**: The "Авто" theme option MUST fit completely inside its segmented button at mobile widths down to 320 px without clipping, overflow, or label wrapping.
- **FR-007**: Shortening the label MUST preserve the existing three-option theme selector behavior, selected-state indication, and stored automatic-theme preference.

### Key Entities

- **Library Track**: A saved audio item; its addition time determines display order, with newer times shown first.
- **Theme Option**: One of three appearance choices (light, dark, automatic); the automatic choice is presented with the compact label "Авто".

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a library with at least three tracks added at distinct times, 100% of rows appear in newest-first order.
- **SC-002**: A newly added track is visible as the first item in the songs list immediately and after a reload.
- **SC-003**: At a 320 px viewport, the automatic theme label displays exactly "Авто" with no text clipping, wrapping, or horizontal overflow in the theme selector.
- **SC-004**: All three theme options remain selectable and the selected automatic theme persists after reload.

## Assumptions

- "New" means most recently added to the local library, using the track's existing addition timestamp rather than release date or file modification date.
- The newest-first order applies to the main songs list and any compact list derived from the same library order.
- Existing localized strings outside the automatic theme label remain unchanged.
- No new sorting controls or user-configurable sort modes are required for this change.
