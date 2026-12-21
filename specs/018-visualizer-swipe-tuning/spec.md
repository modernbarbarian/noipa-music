# Feature Specification: Finer Contrasting Progress Waveform and Faster Swipe Collapse

**Feature Branch**: `018-visualizer-swipe-tuning`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "сделай больше делений и тоньше. слишком широкие. визуально практически нет отличий от высокий подьемов и средних; жест сварачивания плеера: жест с верху в низ. пусть жест будет считываться не до самого низа области. достаточно провести с верха к середине. отработай быстрое движение пальцем"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Finer waveform with clearer peak contrast (Priority: P1)

A listener watching the full-screen player progress visualization sees many thin vertical bars instead of a few wide columns, and can visually distinguish strong rises from medium ones while music plays or when the static waveform is shown.

**Why this priority**: The current waveform looks too coarse and its medium and high levels look nearly identical, reducing the visual connection to the music.

**Independent Test**: Open the full-screen player with a track loaded, compare the bar count and width in the progress area, and inspect a reactive or static waveform to confirm strong peaks rise clearly above medium bars.

**Acceptance Scenarios**:

1. **Given** the progress visualization in the full-screen player, **When** it is displayed, **Then** it contains substantially more vertical segments than before (at least 80 across the available width) and each segment is visibly thin with narrow gaps.
2. **Given** a playing track with reactive visualization, **When** medium and strong signal levels occur, **Then** strong peaks are visibly taller than medium rises rather than being compressed into a similar height band.
3. **Given** the static/fallback waveform, **When** it is displayed, **Then** its profile also shows clear tall peaks and lower medium/quiet segments.
4. **Given** the mini-player progress visualization, **When** a track is active, **Then** it remains consistent with the finer thin-bar styling and progress indication.

---

### User Story 2 - Collapse the player by swiping to the middle or flicking quickly (Priority: P1)

A listener can dismiss the full-screen player with a downward swipe from the top region without dragging all the way to the bottom edge. Reaching about the middle of the player area is enough, and a quick downward flick also collapses it.

**Why this priority**: The current gesture requires dragging nearly the full screen height, making dismissal slow and tiring on tall phones.

**Independent Test**: Open Now Playing, drag downward from the top region to roughly the vertical midpoint and release; the player collapses. Also perform a short, fast downward flick and observe collapse, while a slow short drag snaps back.

**Acceptance Scenarios**:

1. **Given** the full-screen player is open, **When** the user drags downward from the upper gesture-safe region to at least 50% of the visible viewport height, **Then** the player collapses to the mini player before reaching the bottom edge.
2. **Given** the full-screen player is open, **When** the user performs a quick downward flick of at least a modest distance from the upper region, **Then** the player collapses even if the finger did not reach the midpoint.
3. **Given** the user drags slowly and releases before 50% of the viewport height without a fast flick, **When** the gesture ends, **Then** the player smoothly returns to its original position.
4. **Given** horizontal movement, protected controls, lyrics scrolling, or pointer cancellation, **When** interacting in those areas, **Then** the collapse gesture does not fire and existing controls still work.

---

### Edge Cases

- Very fast flicks with only a few pointer events must still be recognized using recent movement speed.
- A downward drag that reaches the midpoint and pauses before release must still collapse on release.
- A quick flick must require a mostly vertical downward direction and a minimum travel distance to avoid accidental dismissal from taps or tiny jitters.
- Existing playback, seeking, lyrics scrolling, close button, and playback state must remain unaffected by these changes.
- Reduced-motion settings must preserve both the swipe behavior and static waveform fallback.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The full-screen player progress visualization MUST render at least 80 thin bars across its width, with narrower bars and smaller gaps than the previous 48-bar layout.
- **FR-002**: The reactive waveform MUST use a contrasting response so medium rises render clearly lower than strong peaks rather than clustering near the same height.
- **FR-003**: The static/fallback waveform MUST also show distinct high peaks versus medium and quiet segments.
- **FR-004**: The mini-player visualization MUST use the finer bar styling while preserving played/unplayed progress indication.
- **FR-005**: The downward collapse gesture MUST trigger when the downward drag distance reaches 50% of the visible player/viewport height from the upper gesture-safe region.
- **FR-006**: The player MUST collapse on a quick downward flick that exceeds a minimum travel distance and a recent downward velocity threshold, even before 50% of the height is reached.
- **FR-007**: A slow drag released below the collapse distance and below the flick velocity MUST animate back to the original position.
- **FR-008**: The gesture MUST remain restricted to mostly vertical downward movement from the upper region and MUST ignore protected controls, lyrics scrolling, horizontal movement, and pointer cancellation.

### Key Entities

- **Progress Visualization**: The bar-based waveform under the full-screen seek control and in the mini player, including reactive level updates, static fallback pattern, and played/unplayed styling.
- **Collapse Gesture Session**: Pointer-driven downward drag state including start point, elapsed time, recent vertical velocity, current offset, and threshold recognition.
- **Collapse Threshold**: The midpoint distance (50% of visible viewport height) or quick-flick velocity criterion that commits the player to collapse.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The full-screen visualization displays at least 96 thin bar segments across its available width (double the previous 48), with visible gaps and no horizontal overflow at mobile widths down to 320 px.
- **SC-002**: For simulated reactive input, strong peak bars are at least 35% taller than medium-level bars, while quiet levels remain near the baseline.
- **SC-003**: A downward swipe reaching 50% of viewport height collapses the player on release, without requiring travel to the bottom.
- **SC-004**: A fast downward flick meeting the defined velocity and minimum distance thresholds collapses the player even below the 50% distance, while slow short drags snap back.

## Assumptions

- "Middle" means approximately 50% of the visible viewport height, consistent with dragging from the top edge to the center of the player area.
- The full-screen waveform keeps the existing played/unplayed progress coloring, seek overlay, and playback behavior.
- Fast-swiping is an intentional gesture enhancement, not a replacement for the controlled drag-to-midpoint path.
- Existing protected regions (seek control, lyrics body, artwork picker, buttons/inputs) remain non-draggable.
- The implementation continues to avoid new dependencies and keeps the static PWA offline-compatible.
