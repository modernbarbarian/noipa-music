# Feature Specification: Player Progress Visualization

**Feature Branch**: `main`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "стиль визуализации в стиле приложения; добавь визуализацию песни на элементе перемотки и мини-прогрессе"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Visual song progress (Priority: P1)

The user sees the current song's visual waveform or frequency-style visualization integrated into the full-player seek control and mini-player progress line. The visualization remains visually consistent with the dark red application style and clearly reflects playback progress.

**Why this priority**: This is the primary requested visual enhancement and gives both progress controls a richer, recognizable appearance.

**Independent Test**: Start a track, open Now Playing, and compare the seek bar and mini-player progress line while playback advances and seeking changes the position.

**Acceptance Scenarios**:

1. **Given** a track is playing, **When** playback time advances, **Then** the full-player seek visualization and mini-progress visualization show synchronized progress.
2. **Given** the user seeks with the full-player control, **When** the seek position changes, **Then** both visualizations update to the new position immediately.
3. **Given** the app is stationary or paused, **When** no playback position changes occur, **Then** the visualization remains stable and does not introduce distracting motion.

---

### Edge Cases

- A track with unknown duration must not produce invalid or overflowing visualization dimensions.
- The seek control must remain usable by keyboard and pointer input after the visualization is added.
- Long track titles and compact player sizes must not be affected by the additional progress artwork.
- Reduced-motion mode must disable decorative animation and retain static progress rendering.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The full-player seek control MUST display a song-progress visualization beneath or within the existing range control.
- **FR-002**: The mini-player progress area MUST display the same visual progress state in a compact form.
- **FR-003**: Playback progress and seeking MUST keep both visualizations synchronized.
- **FR-004**: The visualization MUST use the application's existing dark, near-black and red visual language.
- **FR-005**: The seek control and mini-progress visualization MUST preserve all existing accessibility and interaction behavior.
- **FR-006**: The visualization MUST degrade safely when duration or progress metadata is unavailable.

### Key Entities *(include if feature involves data)*

- **Progress visualization**: Filled and remaining visual segments derived from normalized playback progress.
- **Seek control**: Existing range input representing elapsed playback position.
- **Mini progress**: Existing compact progress line representing elapsed playback position.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Both progress elements update within one rendered frame after normal playback position updates.
- **SC-002**: Full-player seeking changes both visual indicators immediately without changing seek-control dimensions or blocking input.
- **SC-003**: Visualization remains readable and visually contained at mobile widths down to 320 px.
- **SC-004**: Existing play, pause, seek, and mini-player interactions retain their behavior with no regressions.

## Assumption

- The visualization is a deterministic, app-styled progress texture inspired by waveform/frequency bands rather than a live microphone or external audio-analyzer dependency.
