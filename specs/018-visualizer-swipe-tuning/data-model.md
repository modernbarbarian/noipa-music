# Data Model: Finer Contrasting Progress Waveform and Faster Swipe Collapse

**Feature**: 018-visualizer-swipe-tuning | **Date**: 2026-12-21

This feature adds no persistent data. All entities are in-memory UI state.

## Entity: ProgressVisualizerConfig

| Field | Type | Rules |
|-------|------|-------|
| `FULL_BARS` | integer | `96`; rendered in `#npWaveform` |
| `MINI_BARS` | integer | `48`; rendered in `#miniWaveform` |
| `ACTIVE_BASE` | number | `0.10`; minimum reactive bar scale |
| `ACTIVE_RANGE` | number | `0.90`; reactive range so max scale is 1.0 |
| `QUIET_FLOOR` | number | `0.06`; raw levels below this shape to 0 |
| `CONTRAST_EXPONENT` | number | `1.75`; nonlinear response for reactive levels |
| `STATIC_BASE` | number | `0.12`; minimum static fallback bar scale |
| `STATIC_RANGE` | number | `0.88`; static fallback range so max scale is 1.0 |
| `STATIC_CONTRAST` | number | `1.6`; nonlinear response for static bars |
| `ATTACK` | number | `0.62`; upward interpolation per animation frame |
| `RELEASE` | number | `0.42`; downward interpolation per animation frame |

### Validation rules
- `shapeWaveformTarget(raw)` clamps raw input to `[0, 1]`, subtracts the quiet floor, normalizes to `[0, 1]`, then raises to the contrast exponent. Output is always in `[0, 1]`.
- `staticWaveformScale(seed, index)` must remain deterministic for the same `seed` and `index`, and always return a scale in `[0.12, 1.0]`.
- `visualizerBarScale(level)` returns `ACTIVE_BASE + clamp01(level) * ACTIVE_RANGE` in `[0.10, 1.0]`.
- Progress playback coloring and `setProgress(ratio)` behavior remain unchanged.

## Entity: SwipeGestureSession

Created on `pointerdown` in the upper allowed region of `#nowPlaying`; destroyed on release/cancel.

| Field | Type | Rules |
|-------|------|-------|
| `x`, `y` | number | Pointer start coordinates in CSS pixels |
| `id` | number | Active pointer ID; events for other pointers ignored |
| `offsetY` | number | Current downward drag offset, clamped to ≥0 for decisions |
| `valid` | boolean | Becomes `false` on horizontal or cancelled gesture |
| `thresholdReached` | boolean | Latches once `offsetY >= viewportHeight * 0.5` |
| `velocityY` | number | Recent smoothed vertical velocity in px/ms |
| `lastY`, `lastAt` | number | Last sampled position and time (ms) for velocity tracking |

### State transitions
1. **Idle → Dragging**: pointerdown in top allowed region, non-excluded target, captures pointer, initializes session with `offsetY=0`, `velocityY=0`.
2. **Dragging update**: pointermove updates offset and visual transform; samples recent velocity; latches `thresholdReached` at 50% viewport; horizontal dominance invalidates and snaps back.
3. **Dragging → Collapse**: pointerup after vertical-dominant gesture with `thresholdReached` OR `offsetY >= viewportHeight * 0.5` OR (`offsetY >= 48px` AND `velocityY >= 0.55 px/ms`).
4. **Dragging → Snap back**: pointerup below midpoint/flick thresholds, or pointercancel/lostpointercapture.
5. **Collapse / Snap back → Idle**: session cleared; existing close/snap animations run.

## Pure function contracts in `player-motion.js`

- `shapeWaveformTarget(rawLevel) -> number` in `[0, 1]`.
- `visualizerBarScale(level) -> number` in `[0.10, 1.0]`.
- `staticWaveformScale(seed, index) -> number` in `[0.12, 1.0]`.
- `sampleSwipeVelocity(session, sampleY, sampleTime) -> SwipeGestureSession` (mutates/returns session with updated `velocityY`, `lastY`, `lastAt`).
- `shouldCollapseSwipe({ offsetY, viewportHeight, velocityY, thresholdReached }) -> { collapse: boolean, pastMidpoint: boolean, fastFlick: boolean }`.
