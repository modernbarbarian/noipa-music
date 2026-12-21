# UI Contract: Progress Visualization

This is an internal browser UI contract for the static app; it has no external API.

## DOM hooks

| Hook | Location | Contract |
|------|----------|----------|
| `#npWaveform` | Inside `.np-progress`, before `#npSeek` | Host for 48 full-player bars; `aria-hidden="true"`, `pointer-events: none`; does not block seek input |
| `#miniWaveform` | Inside `.mini-progress` | Host for 32 mini-player bars; `aria-hidden="true"`, `pointer-events: none` |
| `.pv-bar` | Child of each host | Single reusable bar; height via `transform: scaleY(...)` from bottom; `.is-played` marks played portion |
| `#npSeek` | Existing range input | Remains native interactive control above the waveform; all existing seek listeners unchanged |
| `#miniProgress` | Removed static fill span (logic moved to bar coloring) | Mini progress split is represented by `.is-played` on mini bars |

## App integration contract

- `updateSeekUI(current, duration)` computes the clamped progress ratio and calls the visualizer's progress split update after updating the existing seek value/time labels.
- `play` on `audio` starts/updates reactive analysis when eligible; `pause`, `ended`, `emptied`, `volumechange` and reduced-motion changes stop/reset it.
- `seeked` and `ratechange` synchronize companion playback state.
- No visualizer error may propagate out of audio event handlers or block `audio.play()` / seeking.

## CSS contract

- Active bars: transform scaleY; no layout-affecting height changes per frame.
- Muted/played colors follow existing theme variables (`--seek-track`, `--text`).
- Under `prefers-reduced-motion: reduce`, bars have no transitions/animations and show static pattern.
- Existing 320 px mobile layout must not overflow horizontally.
