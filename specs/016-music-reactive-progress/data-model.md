# Data Model: Music-Reactive Player Progress Visualization

## Audio Energy Frame

A transient in-memory snapshot produced each animation frame.

| Field | Type | Description |
|-------|------|-------------|
| `freqData` | `Uint8Array` | Byte frequency magnitudes from the analyser (128 bins for `fftSize = 256`) |
| `fullLevels` | `Float32Array(48)` | Smoothed normalized energy `[0, 1]` for full-player bars |
| `miniLevels` | `Float32Array(32)` | Smoothed normalized energy `[0, 1]` for mini-player bars |

Validation: values are clamped to `[0, 1]`; zero/NaN data resolves to resting baseline.

## Visualization Bar Bank

| Field | Type | Description |
|-------|------|-------------|
| `host` | `HTMLElement` | `#npWaveform` or `#miniWaveform`, marked `aria-hidden="true"` |
| `bars` | `HTMLElement[]` | Fixed `span.pv-bar` elements created once |
| `levels` | `Float32Array` | Current smoothed energies |
| `lastPlayedCount` | `number` | Last applied played-bar boundary to avoid redundant class toggles |
| `seed` | `number` | Deterministic seed for static fallback pattern |

### Bar visual states

- **Played**: `.is-played`, accent text color; applied when `barIndex < round(ratio * barCount)`.
- **Unplayed**: default muted `--seek-track` color.
- **Active height**: `scaleY(0.18 + energy * 0.82)` during reactive playback.
- **Resting height**: low uniform baseline (about 0.16) when not playing.
- **Static fallback height**: deterministic varied pattern between ~0.22 and ~0.9 when analysis is unavailable or reduced motion is active.

## Playback Split

- Source: clamped `ratio = current / duration` with `0` when duration is unknown, invalid or non-positive.
- Applied by `updateSeekUI(current, duration)` via `progressVisualizer.setProgress(ratio)`.
- Updates bar `.is-played` states and keeps native range input synchronized as before.
- Seeking while paused updates only the split, not bar heights.

## Analysis State

States: `idle`, `starting`, `reactive`, `resting`, `static-fallback`.

| State | Trigger | Behavior / Transition |
|-------|---------|-----------------------|
| `idle` | Initial load, new source before play | Static pattern or resting baseline; no animation loop |
| `starting` | `play` on eligible source | Resume context, configure companion, await companion play; guarded by a run token |
| `reactive` | Companion playing and context running | Request animation frame loop, update levels and transforms |
| `resting` | `pause`, `ended`, mute/zero volume, failed start | Cancel RAF, pause companion, settle bars to low baseline |
| `static-fallback` | Web Audio unavailable, cross-origin source, companion error, reduced motion | No RAF, no companion playback; deterministic static pattern |

Invariants:
- Only one RAF loop exists at a time.
- Stale async starts are ignored via incrementing run token.
- Companion is paused whenever state is not `reactive`.
- Native audible `<audio>` is never routed through the analysis graph.
