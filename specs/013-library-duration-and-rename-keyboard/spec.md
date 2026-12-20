# Feature Specification: Library Duration and Rename Keyboard

**Feature Branch**: `[013-library-duration-and-rename-keyboard]`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "Добавить суммарное время воспроизведения в статистике медиатеки. Более 60 минут счёт должен идти как 1 час 1 мин. Сделать окно переименования меньше и перемещать его вверх, чтобы оно не попадало в зону экранной клавиатуры iPhone."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Library duration summary (Priority: P1)

The library header shows the track count, total file size, and total playback duration.

**Why this priority**: Users should see a complete summary of the local library without calculating duration manually.

**Independent Test**: Load libraries with durations below and above 60 minutes and verify the displayed total.

**Acceptance Scenarios**:

1. **Given** the library contains tracks, **When** the library summary renders, **Then** it shows track count, total size, and total playback duration.
2. **Given** the total duration is at least 60 minutes, **When** the summary formats it, **Then** it shows whole hours and remaining whole minutes, such as `1 час 1 мин`.
3. **Given** the total duration is below 60 minutes, **When** the summary formats it, **Then** it shows whole minutes without a fractional hour, such as `45 мин`.

---

### User Story 2 - Compact rename view on iPhone (Priority: P1)

The rename dialog is compact and remains above the iPhone software keyboard.

**Why this priority**: Editing track metadata must remain usable when the keyboard reduces the visible viewport.

**Independent Test**: Open rename on a mobile viewport, focus an input, and verify controls remain visible above the keyboard-safe viewport area.

**Acceptance Scenarios**:

1. **Given** rename is opened on a narrow or mobile viewport, **When** the sheet renders, **Then** it is visually smaller and positioned near the top of the usable viewport.
2. **Given** the iPhone software keyboard opens, **When** the visual viewport height changes, **Then** rename moves upward and stays within the keyboard-safe area.
3. **Given** the rename sheet is open, **When** the user closes it or taps Save/Cancel, **Then** it behaves consistently and restores the previous viewport state.

---

### Edge Cases

- A library track has no duration metadata: it contributes zero playback time.
- The total duration contains seconds but no meaningful minute: the summary uses rounded or whole-minute duration consistently.
- Visual viewport data is unavailable in an older browser: the sheet uses safe fallbacks.
- The keyboard is not open: the compact sheet remains centered or positioned by its normal top offset without being clipped.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Library summary MUST include the sum of duration metadata for all tracks.
- **FR-002**: The duration summary MUST be formatted in Russian as hours plus remaining minutes when it reaches 60 minutes or more.
- **FR-003**: The duration summary MUST use whole minutes below 60 minutes and omit hours.
- **FR-004**: Tracks without valid duration metadata MUST contribute zero to the duration total.
- **FR-005**: The rename presentation MUST be compact on narrow/mobile viewports.
- **FR-006**: The rename presentation MUST move upward in response to iPhone visual-viewport height changes while the keyboard is open.
- **FR-007**: Rename Save, Cancel, Close, backdrop behavior, and metadata persistence MUST remain unchanged.

### Key Entities *(include if feature involves data)*

- **Library Summary**: Existing track count and total size plus aggregate playback duration.
- **Track Duration**: Existing per-track duration metadata expressed in seconds.
- **Rename Viewport**: Mobile visual viewport height and keyboard-safe offset used to position the compact rename sheet.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Library statistics show an aggregate duration for 100% of libraries containing at least one valid track duration.
- **SC-002**: A 61-minute aggregate is displayed as `1 час 1 мин`, and an aggregate below 60 minutes is displayed in minutes only.
- **SC-003**: Rename controls remain visible above the software keyboard in tested iPhone-sized viewports.
- **SC-004**: Cancel and Save close the rename view without persisting unintended changes.

## Assumptions

- Track duration metadata is stored in seconds and may be missing or invalid for older records.
- Aggregate duration is rounded to whole minutes for the summary.
- Russian and English duration labels follow the application's existing localization behavior.
- The iPhone workflow uses the browser visual viewport API when available.
