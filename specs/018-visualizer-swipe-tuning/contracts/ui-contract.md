# UI Contract: Finer Contrasting Progress Waveform and Faster Swipe Collapse

**Feature**: 018-visualizer-swipe-tuning | **Date**: 2026-12-21

## DOM and script contract

- `index.html` loads `./player-motion.js` (defer) before `./app.js`.
- Existing elements remain unchanged: `#npWaveform`, `#npSeek`, `#miniWaveform`, `#nowPlaying`.
- `#npWaveform` contains 96 `.pv-bar` children; `#miniWaveform` contains 48 `.pv-bar` children after initialization.
- `#npWaveform` and `#miniWaveform` keep `pointer-events: none`; `#npSeek` remains the interactive slider with `aria-label="Перемотка"` and is excluded from swipe capture.

## CSS contract

- `.np-waveform` uses `gap: 1px` (was 2px) with the existing flex 100% width and `scaleY` bars anchored to bottom.
- `.mini-waveform` uses `gap: 1px` (was 2px) while preserving padding and played/unplayed colors.
- Bars remain `min-width: 1px` and `border-radius: 999px`; no horizontal overflow at 320px viewport width.
- Existing `prefers-reduced-motion` rules and `.np-progress.is-settling` transition behavior remain intact.

## Visual response contract

- Reactive bars update with `shapeWaveformTarget(raw)` before attack/release interpolation.
- Bar transform is `scaleY(visualizerBarScale(level))` in `[0.10, 1.0]`.
- Static fallback bars use `staticWaveformScale(seed, index)` and show distinct peaks and lower medium/quiet segments.
- Played bars keep `.is-played`; seek slider clearing/scrubbing behavior and times remain unchanged.

## Gesture contract

- Gesture start remains restricted to the upper gesture-safe region of `#nowPlaying`, excluding `.np-inline-body`, `.np-inline-source-wrap`, `.np-progress`, `.np-art`, `.np-art-wrap`, `button`, `input`.
- While dragging, the sheet follows the pointer with `translate3d(0, offsetY, 0)` and `.np-dragging`; horizontal dominant gestures invalidate and snap back.
- Collapse occurs on release when any is true:
  - `thresholdReached` was latched at ≥50% of visible player height;
  - current `offsetY` ≥50% of visible player height;
  - `offsetY` ≥48px and recent downward velocity `velocityY` ≥0.55 px/ms.
- Collapse invokes existing `collapseNowPlayingAnimated(offsetY)`; below thresholds invokes `snapNowPlayingBack()`.
- `pointercancel` and `lostpointercapture` always clear session and snap back. Protected controls (buttons, seek, lyrics, artwork picker) keep existing behavior.

## Module contract (`player-motion.js`)

Global `NoipaPlayerMotion` (browser) / `module.exports` (Node):

```js
{
  FULL_BARS: 96,
  MINI_BARS: 48,
  SWIPE_MIDPOINT_RATIO: 0.5,
  FLICK_MIN_DISTANCE: 48,
  FLICK_VELOCITY: 0.55,
  shapeWaveformTarget(rawLevel) -> number,
  visualizerBarScale(level) -> number,
  staticWaveformScale(seed, index) -> number,
  sampleSwipeVelocity(session, sampleY, sampleTime) -> session,
  shouldCollapseSwipe(options) -> { collapse, pastMidpoint, fastFlick }
}
```

## Service worker contract

- `sw.js` `CACHE` is bumped to `music-player-v68`.
- `ASSETS` includes `./player-motion.js` so the module works offline.
