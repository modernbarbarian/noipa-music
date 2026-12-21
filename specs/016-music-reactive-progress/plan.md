# Implementation Plan: Music-Reactive Player Progress Visualization

**Branch**: `016-music-reactive-progress` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

## Summary

Replace the static segmented seek/mini-progress patterns with fixed bar banks driven by the live energy of the playing track. A hidden companion audio element feeds a zero-gain Web Audio analyser, so the audible player remains untouched and safe for remote or cross-origin sources. Each animation frame maps frequency-band energy to bar heights on both the full-player seek bar and the mini-player progress line, while `updateSeekUI` keeps the played/unplayed coloring aligned with seeking. Unsupported or reduced-motion environments keep a static app-styled waveform.

## Technical Context

**Language/Version**: Vanilla JavaScript ES2022, HTML5, CSS

**Primary Dependencies**: Browser Web Audio API (`AudioContext`, `AnalyserNode`, `MediaElementAudioSourceNode`); no third-party libraries

**Storage**: N/A (no persisted settings; uses existing local audio blobs/URLs)

**Testing**: `node --check app.js`, `git diff --check`, headless browser validation of playback, pause/seek and visualizer state, plus responsive check at 320 px

**Target Platform**: Modern desktop and mobile browsers; graceful static fallback where Web Audio is unavailable or blocked

**Project Type**: Static PWA

**Performance Goals**: 30–60 fps visual updates with at most 80 transform/class updates per frame; no per-frame DOM creation; no layout thrash

**Constraints**: Must not alter main `<audio>` output; skip analysis for cross-origin sources; offline-only; respect `prefers-reduced-motion`; preserve native seek input and keyboard/touch behavior

**Scale/Scope**: Two visualization hosts (`#npWaveform`, `#miniWaveform`), one visualizer controller, `updateSeekUI`, player event wiring, associated CSS

## Constitution Check

*GATE: Pass (pre-Phase 0 and post-Phase 1).*

- **Local library first**: Analysis runs entirely on-device from the currently playing local audio; no network or external analysis service.
- **Safe external sources**: No media record or external-source behavior changes. Cross-origin streams are not routed through Web Audio and simply use the static fallback, so playback is not muted.
- **No stored credentials**: No credentials or tokens involved.
- **No restriction bypass**: No DRM or access-control behavior added.
- **Progressive enhancement**: Unsupported Web Audio, blocked resume, failed companion playback, and reduced-motion environments all fall back to static progress rendering without breaking playback or seeking.

## Project Structure

### Documentation (this feature)

```text
specs/016-music-reactive-progress/
├── spec.md
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 validation guide
├── contracts/
│   └── progress-visualization.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
index.html   # Add waveform hosts to full-player progress and mini-progress
styles.css   # Replace static segmented pseudo-elements with bar-bank styling
app.js       # Companion analyser audio + bar visualizer + progress split + event wiring
```

## Design

1. **DOM hosts**: `#npWaveform` sits behind the native `#npSeek` range inside `.np-progress`; `#miniWaveform` sits inside `.mini-progress`. Bars are generated once at init (48 full-player, 32 mini-player).
2. **Companion analyser**: On play, if the source is `blob:`/`data:` or same-origin and Web Audio is available, a hidden `Audio` element mirrors `audio.src`, current time, rate, and play state. It feeds `MediaElementAudioSourceNode -> AnalyserNode -> zero-gain GainNode -> destination`. The audible `audio` element is never routed or modified.
3. **Energy mapping**: Each frame reads byte frequency data, maps logarithmically spaced bands to bars with a small high-frequency tilt, and smooths each bar with fast attack and fast release. Bar height is applied as `transform: scaleY(...)`.
4. **Progress split**: `updateSeekUI` passes the clamped ratio to the visualizer, which toggles `.is-played` on each bar; seeks, paused seeking and track resets update the split immediately.
5. **Lifecycle**: `play` starts analysis; `pause`/`ended`/mute stops it and settles bars to a low resting state; `seeked` and `ratechange` resync the companion; source changes stop stale state. Failed or unavailable analysis restores the static pattern.
6. **Reduced motion/fallback**: Static deterministic bar pattern is shown when reduced motion is active or analysis is unavailable; no continuous animation runs.

## Post-Design Constitution Check

*GATE: Pass.* All analysis remains local, no stored credentials, main playback path untouched, fallback guaranteed, and static PWA/offline behavior preserved.
