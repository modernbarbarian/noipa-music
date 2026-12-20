# Feature Specification: Rename Artist and Move Icon Selection

**Feature Branch**: `[011-rename-artist-move-icon]`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "Добавь переименовать исполнителя 'Исполнитель' на манер 'Название песни'; перенеси этот пункт в Оформление"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Rename a track artist (Priority: P1)

The user can long-press a Library track and change both its display title and artist in one rename sheet, where the fields are labeled "Название песни" and "Исполнитель".

**Why this priority**: Artist metadata is as important as the song title for identifying tracks and is the primary requested enhancement.

**Independent Test**: Long-press a track, edit the prefilled artist field, save, reload, and verify that only the artist text is changed.

**Acceptance Scenarios**:

1. **Given** a track with an artist, **When** the user opens rename controls, **Then** the sheet shows both current title and current artist in separate fields.
2. **Given** edited title and artist values, **When** the user saves, **Then** both values are persisted and shown in Library/player metadata.
3. **Given** an artist field left blank or whitespace-only, **When** the user saves, **Then** the app rejects the change and preserves the original artist.

---

### User Story 2 - Organize icon selection under Appearance (Priority: P1)

The user opens Settings and finds the existing icon-selection control within the "Оформление" section rather than another settings section.

**Why this priority**: Moving the control into Appearance improves settings discoverability and matches the application's organization.

**Independent Test**: Open Settings and verify "Выбор иконки" is rendered inside the card headed "Оформление".

**Acceptance Scenarios**:

1. **Given** Settings is open, **When** the user scans the Appearance card, **Then** "Выбор иконки" is visible with its current icon variant.
2. **Given** Settings is open, **When** the user activates "Выбор иконки", **Then** the existing icon picker opens normally.

---

### Edge Cases

- A track has no artist; the artist field is prefilled with an empty value and saving an empty artist preserves or intentionally clears the existing empty state.
- The title remains subject to its existing 180-character limit and non-empty validation.
- The artist text is trimmed and limited to a reasonable display length so malformed or oversized metadata cannot break layout.
- Cancelling or closing the sheet discards unsaved title and artist edits.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The rename sheet MUST provide separate editable fields labeled "Название песни" and "Исполнитель".
- **FR-002**: The title field MUST preserve its existing behavior: trim whitespace, reject blank values, and limit input to 180 characters.
- **FR-003**: The artist field MUST trim whitespace and limit input to 180 characters.
- **FR-004**: Saving MUST update only track title and/or artist metadata in the existing saved record; it MUST NOT modify audio, blob, ID, cover, duration, or other unrelated fields.
- **FR-005**: Cancelling or closing the rename sheet MUST discard unsaved changes.
- **FR-006**: The Library and player views MUST reflect saved title and artist changes immediately.
- **FR-007**: The existing "Выбор иконки" control MUST be located in the "Оформление" settings card.
- **FR-008**: The icon control MUST preserve all existing icon-selection behavior and display the currently selected icon name.
- **FR-009**: Rename controls MUST remain accessible by keyboard and on touch devices.

### Key Entities *(include if feature involves data)*

- **Track**: Existing local record containing title, artist, audio data, cover, duration, and identifier; only title and artist are editable through this feature.
- **Appearance Setting**: Existing icon variant preference displayed in the Appearance section.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can open the rename sheet, edit the prefilled artist, save, and see the updated artist in the Library within 10 seconds.
- **SC-002**: A page reload preserves a renamed artist 100% of the time.
- **SC-003**: 100% of rename saves leave audio, blob, ID, cover, and duration unchanged.
- **SC-004**: "Выбор иконки" is found inside "Оформление" and opens the existing picker without an additional navigation step.

## Assumptions

- The existing rename sheet and track long-press behavior are retained.
- An artist may be empty; this is represented as an empty editable field rather than an error.
- Moving the icon control requires only changing settings layout, not changing icon preference storage or picker behavior.
