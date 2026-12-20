# Feature Specification: Now Playing Swipe Collapse

**Feature Branch**: `014-now-playing-swipe-collapse`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "добавь плавную анимацию сварачивания плеера жестом сверху вниз. верх будет синхронизирован с пальцем и будет двигаться в направлении свайпа. когда свайп дойдет до низу, то он свернется"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Swipe down the fullscreen player (Priority: P1)

The user holds and drags downward from the upper part of the fullscreen Now Playing view. The player follows the finger smoothly; when the swipe reaches the bottom of the screen, the player collapses to the mini player.

**Why this priority**: This is the primary mobile gesture for returning from the fullscreen player.

**Independent Test**: Open Now Playing, start a downward drag in the upper area, move the finger across the viewport, and verify that the player follows and collapses upon reaching the bottom.

**Acceptance Scenarios**:

1. **Given** the fullscreen player is open, **When** the user starts a downward drag in the upper 28 percent, **Then** the player moves downward by the same distance without visual delay.
2. **Given** an active downward drag, **When** the finger releases before reaching the bottom threshold, **Then** the player animates smoothly back to its original position.
3. **Given** an active downward drag, **When** the top or dragged edge reaches the bottom threshold, **Then** the player collapses and the mini player remains visible.

---

### Edge Cases

- Horizontal or mostly horizontal gestures must not move or collapse the player.
- Interactions with controls, the seek bar, lyrics, and the artwork picker must not initiate the collapse gesture.
- Pointer cancellation or lost pointer capture must restore the player to its original position without hiding it.
- Rapid swipe termination must use a spring-like close or snap-back animation rather than a jump.
- The reduced-motion accessibility setting must preserve gesture functionality while reducing decorative animation.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Now Playing view MUST follow a valid downward pointer gesture with direct 1:1 top-to-finger movement during the drag.
- **FR-002**: The gesture recognizer MUST only start in the upper interactive-safe area and must ignore horizontal gestures and protected controls.
- **FR-003**: The system MUST collapse the player when its dragged top reaches the bottom threshold, defined as the lower edge of the viewport minus a small gesture tolerance.
- **FR-004**: If the gesture is released below the threshold, the player MUST collapse smoothly instead of remaining partially translated.
- **FR-005**: If the gesture is released before the threshold, the player MUST animate back to zero translation.
- **FR-006**: The player MUST return to its original state and preserve playback on pointer cancellation or lost capture.
- **FR-007**: The gesture MUST not block existing controls or scrolling in protected Now Playing regions.

## Key Entities *(include if feature involves data)*

- **Player gesture session**: Pointer identifier, start position, drag distance, threshold state, and active cancellation state.
- **Now Playing translation**: Runtime visual offset from the top position of the fullscreen player.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A valid downward drag maps player movement to finger movement with no more than one visible frame of lag in normal browser rendering.
- **SC-002**: A 80 percent or greater downward drag to the bottom collapses the player in the same gesture, without requiring release distance.
- **SC-003**: An incomplete drag released by the user restores the player to its original position in no more than 350 ms.
- **SC-004**: Existing close-button and Now Playing controls continue to work with no regressions.

## Assumptions

- Modern browsers expose pointer events and visual viewport dimensions.
- The upper 28 percent of the Now Playing view is the gesture-safe drag area.
- Protected controls include lyrics, seek controls, the artwork area, and other buttons or inputs.
- The collapse threshold is reached when the player top has moved to the bottom edge of the visual viewport.
