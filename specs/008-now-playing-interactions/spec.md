# Feature Specification: Now Playing Interactions

**Feature Branch**: `008-now-playing-interactions`  
**Created**: 2026-12-21  
**Status**: Draft  

## User Scenarios & Testing

### User Story 1 - Collapse player with downward swipe (Priority: P1)
As a listener, I can collapse the full-screen now-playing player with a long swipe from top to bottom so that I can quickly return to the library or mini player.

**Acceptance Scenarios**:
1. **Given** the now-playing screen is open, **When** the user starts near the top and swipes downward beyond the long-swipe threshold, **Then** the player collapses to the mini player.
2. **Given** the now-playing screen is open, **When** the user only taps or performs a short/vertical scroll gesture, **Then** the player remains open.
3. **Given** the inline lyrics area is scrolling, **When** the user swipes within that area, **Then** the swipe does not accidentally collapse the player unless it is the designated long top-to-bottom gesture.

### User Story 2 - Choose lyrics source for current track (Priority: P2)
As a listener, I can choose one lyrics source for the currently playing track from the inline picker, and the text reloads immediately from that source.

**Acceptance Scenarios**:
1. **Given** the inline picker is open, **When** the user selects LRCLIB or NetEase Cloud Music, **Then** only that source is used for the current track and the text reload starts.
2. **Given** a source is selected, **When** the picker closes and loading finishes, **Then** the inline and full lyrics views show the result and its source label.
3. **Given** the track has a previously loaded result, **When** a different source is selected, **Then** the previous text is ignored and the current track is reloaded from the selected source.

### Edge Cases
- Loading a source for a track that changes before the response arrives must not apply stale lyrics.
- The inline picker must remain closed after outside selection or selection of an option.
- The per-track source choice must not replace the app-wide enabled-source settings used by Settings.

## Requirements

### Functional Requirements
- **FR-001**: The now-playing view MUST detect a long downward touch/pointer gesture beginning in the top region.
- **FR-002**: A short gesture, horizontal gesture, or interaction inside a scrollable lyrics body MUST NOT collapse the player.
- **FR-003**: The inline lyrics source picker MUST allow exactly one selected source for the current track.
- **FR-004**: Selecting a source MUST force a fresh lookup for that source and update the inline text after success or failure.
- **FR-005**: Source selection MUST be scoped to the current track and persisted so changing tracks does not leak the choice.
- **FR-006**: Existing global source settings MUST remain independent from per-track source selection.

### Key Entities
- **Track lyrics source preference**: track ID plus selected source ID.
- **Lyrics result**: source label, synchronization status, lines or not-found state.

## Success Criteria
- The player collapses on one continuous top-to-bottom long swipe without requiring a button tap.
- Normal lyrics scrolling and short gestures do not collapse the player.
- Selecting either source updates the text for the current track within one loading cycle and never applies text to another track.
