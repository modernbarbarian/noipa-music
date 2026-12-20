# Feature Specification: Sheet and History Interactions

**Feature Branch**: `[012-sheet-and-history-interactions]`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "Сделай окно переименования как в плеере при нажатии на обложку или выборе источника текста; для удаления конкретного результата из истории поиска нужно долгое нажатие"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consistent rename sheet presentation (Priority: P1)

The user opens track rename and sees a sheet with the same visual and interaction pattern used by player cover-sheet and text-source sheets.

**Why this priority**: A consistent bottom sheet reduces confusion and makes editing metadata feel like part of the existing player workflow.

**Independent Test**: Open the rename sheet and compare opening, layout, closing, backdrop, and cancel behavior with the player cover and text-source sheets.

**Acceptance Scenarios**:

1. **Given** the user is in the Library and opens rename controls, **When** the rename sheet appears, **Then** it follows the existing player-sheet presentation pattern.
2. **Given** the rename sheet is open, **When** the user taps outside the sheet or chooses Cancel/Close, **Then** the sheet closes without saving changes.
3. **Given** the rename sheet is open, **When** the user taps Save, **Then** valid title and artist changes are saved and the sheet closes.

---

### User Story 2 - Remove one Universal search history item (Priority: P1)

The user can remove only the intended search-history chip with a long press, while an ordinary tap keeps the existing search behavior.

**Why this priority**: Specific history cleanup prevents stale or unwanted searches without affecting the rest of the history.

**Independent Test**: Long-press one history chip, verify only that chip is removed and the remaining history and ordinary tap behavior stay unchanged.

**Acceptance Scenarios**:

1. **Given** multiple Universal search history chips exist, **When** the user long-presses one chip, **Then** only that chip is removed immediately.
2. **Given** the user long-presses a history chip, **When** the gesture completes, **Then** the normal search action for that chip does not execute afterward.
3. **Given** a history chip remains after removal, **When** the user taps it normally, **Then** the existing search action executes.

---

### Edge Cases

- A touch or pointer is moved away from the history chip before the long-press threshold: no deletion occurs.
- The long-press threshold is interrupted by scrolling or cancellation: no deletion occurs.
- A history item is already absent: deletion remains safe and does not affect other items.
- Renaming is cancelled while an artist or title field is edited: no metadata changes are persisted.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The rename sheet MUST use the same bottom-sheet visual and interaction pattern as the existing player cover-sheet and text-source sheet experiences.
- **FR-002**: The rename sheet MUST retain title and artist inputs, labels, Save, Cancel, Close, and backdrop dismissal behavior.
- **FR-003**: Renaming MUST continue to save only track title and artist metadata and preserve unrelated track fields.
- **FR-004**: Universal search history chips MUST respond to an ordinary tap with the existing search behavior.
- **FR-005**: Universal search history chips MUST support a long press lasting approximately 600 milliseconds.
- **FR-006**: On a completed long press, the app MUST immediately remove only the pressed history result and preserve every other history result.
- **FR-007**: A completed long press MUST suppress the subsequent ordinary click action for that gesture.
- **FR-008**: The user MUST be able to remove history items in a touch and mouse-context workflow where supported.

### Key Entities *(include if feature involves data)*

- **Search History Item**: A previously submitted Universal search text retained for quick reuse.
- **Rename Sheet**: A modal bottom-sheet view for editing a track title and artist.
- **Track Metadata**: Existing title and artist values plus unrelated audio and media fields.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of rename-sheet openings use the same bottom-sheet pattern and closing controls across tested Library tracks.
- **SC-002**: Ordinary taps on 100% of existing search-history chips retain normal search behavior in browser validation.
- **SC-003**: Long-pressing any of 10 tested history chips removes only that chip and retains the other 9 in the same session.
- **SC-004**: The long-press gesture never triggers an unwanted search for the removed chip in 100% of tested completions.
- **SC-005**: Canceling a rename leaves the original title and artist unchanged in 100% of tested cases.

## Assumptions

- The existing player cover and text-source bottom sheets are the visual reference implementations.
- A 600-millisecond hold is consistent with the application's existing long-press interaction.
- Long-press removal does not require confirmation; the action is immediate.
- Existing history persistence and search behavior remain active.
