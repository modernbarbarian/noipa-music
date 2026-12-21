# Implementation Plan: Finer Contrasting Progress Waveform and Faster Swipe Collapse

**Branch**: `018-visualizer-swipe-tuning` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/018-visualizer-swipe-tuning/spec.md`

## Summary

Increase the full-screen progress waveform from 48 to 96 thin bars (mini player 32→48), narrow the gaps to 1px, and apply a nonlinear contrast curve to both reactive and static waveform levels so medium rises are visibly lower than strong peaks. Replace the current bottom-edge swipe requirement with a midpoint (50% viewport) collapse threshold and add fast downward flick recognition using recent velocity tracking. Extract pure math/gesture helpers into `player-motion.js` for Node tests, include it in the offline asset cache, and bump the service worker cache version.

## Technical Context

**Language/Version**: Vanilla HTML5 / CSS3 / JavaScript (ES2020 browser + Node.js test runner; project uses no build system)

**Primary Dependencies**: None (static PWA; existing Web Audio analyser and Pointer Events APIs only)

**Storage**: None added; existing IndexedDB library/playback data untouched

**Testing**: Node built-in test runner (`node --test tests/*.test.js`) for pure `player-motion.js` helpers + syntax/diff checks; in-app browser verification against `http://localhost:4173/` for DOM/CSS and pointer gesture behavior

**Target Platform**: Mobile and desktop browsers (iOS Safari/PWA, Chrome/Firefox); mobile widths down to 320px; PWA offline via service worker

**Project Type**: Single static web application

**Performance Goals**: Preserve 60fps player rendering while updating 144 waveform bars total (96 full + 48 mini); gesture velocity math O(1) per pointer event

**Constraints**: No new dependencies/build tooling; no network requirements; offline shell asset update required; preserve existing protected controls, seeking, reduced-motion behavior, and all existing tests; service worker cache bump `music-player-v67` → `music-player-v68`

**Scale/Scope**: Small UI/gesture change: `player-motion.js` (new), `app.js`, `styles.css`, `index.html`, `sw.js`, plus feature docs/tests

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Principle 1 — Local library first**: PASS. Changes only affect local playback UI; no IndexedDB schema or track storage behavior changes.
- **Principle 2 — Safe external source integration**: PASS. No external source module or audio validation logic touched.
- **Principle 3 — No stored credentials**: PASS. No credentials/cookies/tokens handled.
- **Principle 4 — No restriction bypass**: PASS. Purely visual/gesture UI change.
- **Principle 5 — Progressive enhancement and resilience**: PASS. Static fallback waveform remains for reduced motion/no analyser; `player-motion.js` is cached by service worker and respects existing fallbacks.

Post-design re-check: No violations; Complexity Tracking not needed.

## Project Structure

### Documentation (this feature)

```text
specs/018-visualizer-swipe-tuning/
├── plan.md              # This file
├── research.md          # Phase 0 decisions
├── data-model.md        # In-memory entities and validation rules
├── quickstart.md        # Validation guide
├── contracts/
│   └── ui-contract.md   # DOM/CSS/module/gesture/PWA contract
└── tasks.md             # Phase 2 task list (created by /speckit.tasks)
```

### Source Code (repository root)

```text
/Users/darinka/noipa-music-main/
├── index.html                  # Load player-motion.js before app.js
├── styles.css                  # Thinner waveform bars/gaps (np + mini)
├── app.js                      # Use NoipaPlayerMotion for bars and swipe gesture
├── player-motion.js            # New pure UMD module for wave shaping + gesture math
├── sw.js                       # Cache v68 + ./player-motion.js asset
└── tests/
    ├── player-motion-waveform.test.js  # Waveform contrast and bar-count tests
    └── player-motion-swipe.test.js     # Swipe velocity and collapse-decision tests
```

**Structure Decision**: Single static web app at repository root. Follow the existing UMD pure-helper pattern from `search-ranking.js` so browser and Node tests share the exact same math without a bundler.

## Implementation Notes

- **Waveform**: `NoipaPlayerMotion` constants `FULL_BARS=96`, `MINI_BARS=48`, `ACTIVE_BASE=0.10`, `ACTIVE_RANGE=0.90`, `QUIET_FLOOR=0.06`, `CONTRAST_EXPONENT=1.75`; `shapeWaveformTarget` normalizes `(raw - floor)/(1 - floor)` and raises to exponent; static scale uses exponent `1.6` and base/range `0.12/0.88`. In `app.js`, analyser smoothing `0.82 → 0.76`, attack `0.55 → 0.62`, release `0.4 → 0.42`; bars use `visualizerBarScale(level)`.
- **CSS**: `.np-waveform` and `.mini-waveform` `gap: 1px`; existing bar shading/mini progress rules unchanged.
- **Swipe**: `NoipaPlayerMotion` constants `SWIPE_MIDPOINT_RATIO=0.5`, `FLICK_MIN_DISTANCE=48`, `FLICK_VELOCITY=0.55`; `sampleSwipeVelocity` smooths recent velocity with weights `0.35/0.65` and resets on samples >120ms apart; `shouldCollapseSwipe` returns `collapse = thresholdReached || offsetY >= viewportHeight*0.5 || (offsetY >= 48 && velocityY >= 0.55)`. `app.js` pointerdown initializes tracking fields, pointermove updates velocity + latches midpoint threshold, pointerup evaluates decision (collapse vs snap back), cancel/lost capture snap back.
- **Offline**: `index.html` `<script src="./player-motion.js" defer></script>` before app.js; `sw.js` `CACHE='music-player-v68'` and `'./player-motion.js'` in `ASSETS`.

## Complexity Tracking

No Constitution Check violations; table intentionally omitted.
