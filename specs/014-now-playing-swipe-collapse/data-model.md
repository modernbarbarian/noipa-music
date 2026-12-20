# Data Model: Now Playing Swipe Collapse

## GestureSession

- `pointerId`: active pointer identifier
- `startX`, `startY`: pointer origin
- `offsetY`: current downward visual offset
- `horizontal`: whether the gesture is predominantly horizontal
- `thresholdReached`: whether offset crossed the collapse threshold

## RuntimeState

- `nowPlaying.translateY`: non-negative visual translation in pixels
- `nowPlaying.dragging`: gesture in progress
- `nowPlaying.collapsed`: player hidden after close animation

No persisted fields or new storage entities are introduced.
