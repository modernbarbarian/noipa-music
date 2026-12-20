# Feature Specification: Rename tracks and automatic cover downloads

**Feature Branch**: `010-track-rename-cover-auto`  
**Created**: 2026-12-21  
**Status**: Draft  
**Input**: User description: "долгое удерживание на песне в медиатеке появляется окошко для переименования песни. изначально название остается в окне переименования, чтобы пользователь мог убрать лишнее в названии; добавь тумблер «Загружать автоматически для новых песен» в раздел «Обложки»"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Rename a track by long press (Priority: P1)

A user holds down a song row in the Library. The app opens a rename dialog for that track. The existing title is selected or placed as editable text so the user can immediately remove unwanted parts and confirm the change.

**Why this priority**: Renaming is the primary requested interaction and lets users clean downloaded names directly in their Library.

**Independent Test**: Long-press any existing track, change the prefilled title, save, and verify that the Library row and player metadata show the new title after reopening the app.

**Acceptance Scenarios**:

1. **Given** a track exists in the Library, **When** the user long-presses its song row, **Then** a rename dialog opens with the current title as editable text.
2. **Given** the rename dialog is open, **When** the user clears part of the title and confirms, **Then** the track title is updated and visible in the Library and player metadata.
3. **Given** the rename dialog is open, **When** the user cancels or confirms an empty title, **Then** the original title remains unchanged.

---

### User Story 2 - Toggle automatic cover downloads (Priority: P1)

A user opens Settings → Covers and sees a toggle labeled "Загружать автоматически для новых песен". Turning it on enables cover lookup for subsequently added tracks; turning it off disables automatic cover lookup only for new tracks.

**Why this priority**: The toggle gives users control over automatic network activity and cover storage for future additions.

**Independent Test**: Toggle the setting off and on, reload the app, and verify the state remains and the setting controls cover lookup behavior for newly added tracks.

**Acceptance Scenarios**:

1. **Given** the Covers settings section is open, **When** the user toggles "Загружать автоматически для новых песен", **Then** the switch changes state and shows a matching confirmation.
2. **Given** the toggle is on, **When** a new track is added, **Then** cover lookup can run automatically for that track.
3. **Given** the toggle is off, **When** a new track is added, **Then** automatic cover lookup does not start for that track.
4. **Given** the toggle was changed, **When** the app reloads, **Then** the chosen state persists.

---

### Edge Cases

- A long press must not trigger playback or duplicate track actions.
- Native page scrolling or a right-edge swipe must not accidentally open the rename dialog.
- A title containing whitespace or only blank characters must be treated as invalid.
- Renaming a track must preserve its audio, ID, artist, cover, duration, and downloaded state.
- Track names can be long; the dialog must keep editing usable and save no more than the existing title length policy.
- Automatic cover lookup must preserve previously downloaded or manually selected covers.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST open a rename dialog when a user performs a long press on a track row in the Library.
- **FR-002**: The rename dialog MUST initially contain the track's current title and place the text in an editable state that allows direct removal or replacement.
- **FR-003**: The dialog MUST provide confirm and cancel actions; cancel or an empty/whitespace-only title MUST leave the existing title unchanged.
- **FR-004**: A successful rename MUST update the track title in the Library and in the player metadata while preserving all other track data.
- **FR-005**: System MUST persist the renamed title across app reloads.
- **FR-006**: System MUST display a toggle labeled exactly "Загружать автоматически для новых песен" in the Covers settings section.
- **FR-007**: The automatic-cover toggle MUST provide a clear on/off visual state and remain keyboard and touch accessible.
- **FR-008**: The toggle state MUST persist across app reloads and determine whether cover lookup runs automatically after a new track is added.
- **FR-009**: Existing tracks and already assigned covers MUST not be changed merely by toggling the setting.
- **FR-010**: Turning the setting off MUST not stop or remove a cover lookup already in progress.

### Key Entities

- **Track**: Local audio record with stable identifier and editable display title.
- **Cover Auto-load Preference**: Persisted user setting controlling cover lookup for newly added tracks.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can open rename mode and save a changed title in under 10 seconds.
- **SC-002**: 100% of saved renames preserve the track ID and audio data and persist after reload.
- **SC-003**: 100% of attempts to save blank titles leave the original title unchanged.
- **SC-004**: The cover auto-load toggle retains its chosen state after app reload in all supported browsers.
- **SC-005**: With the toggle off, no automatic cover lookup starts for newly added tracks; with it on, lookup starts for tracks that lack a cover.

## Assumptions

- Long press means a press held for approximately 500–700 ms without a scrolling gesture.
- The existing cover lookup system and local track database remain unchanged except for the new preference gate.
- Desktop long-press support may be provided by a context-menu action, while touch uses a timer.
- The setting defaults to off to avoid unexpected network activity unless otherwise established by existing app behavior.
