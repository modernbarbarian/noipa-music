# Feature Specification: Music-Reactive Player Progress Visualization

**Feature Branch**: `016-music-reactive-progress`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "переделай визуализацию, чтобы она работала в такт музыке"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Full-player waveform reacts to music (Priority: P1)

While a track plays in the full-player view, the progress visualization in the seek bar visibly moves in rhythm with the actual music instead of remaining a static pattern. The played portion uses the app's bright accent and the remaining portion stays subdued, so both musical energy and playback position remain readable.

**Why this priority**: This is the requested behavior and the primary visual experience in the app's main playback view.

**Independent Test**: Start a track, open Now Playing, and confirm the seek-bar bars continuously change height with the music; pause and confirm the bars settle; seek and confirm the played/unplayed split changes immediately.

**Acceptance Scenarios**:

1. **Given** a track is playing, **When** the audible audio contains changing energy or strong beats, **Then** the full-player visualization bars visibly react to that energy within a fraction of a second.
2. **Given** the track is paused or ended, **When** playback stops, **Then** the bars settle to a low resting state and stop animating.
3. **Given** the user seeks to a new position, **When** the position changes, **Then** the played/unplayed split updates immediately at the new thumb position.
4. **Given** playback resumes, **When** audio is audible again, **Then** the visualization resumes reacting without leaving the seek control or requiring a reload.

---

### User Story 2 - Mini-player visualization reacts in sync (Priority: P1)

The mini-player progress line reflects the same music-reactive energy in a compact form so the user still sees the music breathing while the full player is closed.

**Why this priority**: Both progress surfaces were requested as the visualization location, and the mini-player is visible across the rest of the app.

**Independent Test**: Play a track with the full player closed and confirm the compact mini-player progress bar moves with the music and settles on pause.

**Acceptance Scenarios**:

1. **Given** a track is playing and the full player is closed, **When** audio energy changes, **Then** the mini-player progress visualization reacts in time with the same track.
2. **Given** the user pauses playback, **When** audio stops, **Then** the mini-player visualization settles and stops moving.
3. **Given** the track changes or ends, **When** playback switches or stops, **Then** the mini-player visualization reflects the new track or resting state without stale movement from the previous track.

---

### User Story 3 - Graceful fallback and preserved player controls (Priority: P2)

If live audio analysis is unavailable or blocked for a track, the app continues playing and seeking normally and shows the existing static segmented progress styling. Keyboard, pointer, and touch seeking remain fully usable.

**Why this priority**: Music-reactive animation must never break playback, seeking, or the offline local-library experience.

**Independent Test**: Disable or block audio analysis, play and seek a track, and confirm playback works with a static progress visualization. Also verify keyboard and pointer seeking while the reactive visualization is active.

**Acceptance Scenarios**:

1. **Given** live audio analysis cannot start or is unavailable, **When** a track plays, **Then** playback and seeking still work and the progress visualization falls back to a static app-styled segmented line.
2. **Given** the visualization is active, **When** the user drags, clicks, or uses arrow keys on the seek control, **Then** seeking remains responsive and accurate.
3. **Given** the user prefers reduced motion, **When** a track plays, **Then** the visualization keeps a calm static progress state rather than continuous animation.

---

### Edge Cases

- A track with unknown or zero duration must show no overflowing or invalid playback split.
- Starting playback in a browser that requires a user gesture must not throw uncaught audio errors; analysis starts on the first play interaction.
- Rapid track switches, pauses, or seeks must not keep animation running for the previous track or leave stale bar heights.
- The compact mini-player must remain contained at widths down to 320 px without changing button hit areas or title truncation.
- When the app is offline, reactive visualization must work for locally stored tracks without network access or external libraries.
- Seeking while paused must update the played/unplayed split without triggering fake audio motion while paused.
- A failed audio analysis setup must never silence audio playback.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: While a local track is audible, the full-player seek visualization MUST change bar heights in real time in response to the actual track's musical energy and rhythm.
- **FR-002**: The mini-player progress visualization MUST react to the same track's audio energy in a compact form and settle when playback stops.
- **FR-003**: Both visualizations MUST keep playback progress readable through distinct played and unplayed styling, updated immediately on seeking and track changes.
- **FR-004**: The visualization MUST stop continuous motion when playback is paused, ended, or otherwise silent, settling to a low resting state.
- **FR-005**: The visualization MUST preserve existing pointer, touch, and keyboard seek behavior and must not intercept input intended for the seek control.
- **FR-006**: If live audio analysis is unavailable or fails, playback MUST continue and both progress areas MUST display a safe static app-styled segmented fallback.
- **FR-007**: The visualization MUST respect the user's reduced-motion preference by remaining static while retaining the correct progress split.
- **FR-008**: The visualization MUST use the app's existing dark, near-black, and red accent visual language without adding external dependencies or network requests.
- **FR-009**: Analysis and animation MUST be scoped to the currently loaded track and release or reset their state on pause, end, and track switch.

### Key Entities

- **Audio energy frame**: A normalized snapshot of current track energy across a small set of visual bands, derived only from the currently loaded audio.
- **Visualization bar bank**: The fixed set of visual bars rendered for the full-player seek and compact mini-player progress.
- **Playback split**: The 0–100% played/unplayed boundary tied to current playback position and updated by seeking.
- **Analysis state**: Whether the current track has live reactive visualization, static fallback, or settled resting visualization.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: During normal playback, the reactive bars update at least 30 times per second in a supported modern browser while remaining responsive.
- **SC-002**: Within 150 ms after pause, end, or mute, both visualizations settle to their resting state and stop moving.
- **SC-003**: Seek changes update the played/unplayed split within one rendered frame, both while playing and while paused.
- **SC-004**: With live analysis disabled, tracks still play and seek successfully and a static segmented visualization is visible.
- **SC-005**: At widths down to 320 px, both progress visualizations remain fully contained and existing player interactions show no regressions.
- **SC-006**: No new network requests or third-party assets are introduced for the visualization.

## Assumptions

- Tracks played by the app are local or same-origin audio that can be routed to browser audio analysis; if a source cannot be analyzed, the static fallback is acceptable.
- The existing full-player seek input and mini-player progress element remain the interaction and layout anchors.
- Visual energy representation may be stylized frequency bands or bars; an exact scientific spectrum analyzer is not required.
- Reduced-motion users receive a static visualization as an intentional accessibility trade-off.
