# Quickstart Validation: Finer Contrasting Progress Waveform and Faster Swipe Collapse

**Feature**: 018-visualizer-swipe-tuning | **Date**: 2026-12-21

## Prerequisites

- Node.js available for `node --test` and syntax checks.
- Run commands from repository root `/Users/darinka/noipa-music-main`.
- Static app served locally (for browser checks): `python3 -m http.server 4173`.

## Automated validation

```bash
node --check app.js
node --check player-motion.js
node --test tests/player-motion.test.js
node --test tests/*.test.js
git diff --check
```

Expected:
- Syntax checks exit 0.
- New `tests/player-motion.test.js` verifies bar counts, reactive contrast (strong peaks ≥35% taller than medium), static contrast, velocity sampling, midpoint collapse, fast flick collapse, and slow short drag snap-back.
- All existing tests pass.
- Service worker cache/asset checks show `music-player-v68` and `./player-motion.js` in `ASSETS`; `index.html` script includes it before `app.js`.

## Manual browser validation

1. Serve the app and open `http://localhost:4173/` in the in-app browser (or mobile viewport ~390×844).
2. Load/play a track and open full-screen Now Playing:
   - Confirm waveform shows many thin bars (96 in DOM, visibly narrow with small gaps, no overflow at 320px).
   - Confirm played/unplayed progress coloring still updates with playback and seeking (`#npSeek` still draggable).
   - Confirm strong peaks visibly exceed medium rises during playback; if paused/static, confirm waveform profile has clear tall peaks and lower mid/quiet segments.
3. Swipe collapse:
   - Start drag in upper gesture-safe area (not on controls/art/seek/lyrics), drag down to ~50% of viewport height and release: sheet collapses without reaching bottom.
   - Open again, perform a short fast downward flick (<50% height but ≥48px, fast): sheet collapses.
   - Open again, drag slowly below midpoint and release: sheet snaps back.
   - Attempt swipe starting inside seek bar, lyrics, artwork, buttons: existing control behavior unaffected.
4. Check mini player after collapse: progress waveform remains thin and colored by played/unplayed ratio.
5. Hard reload/verify service worker cache version `music-player-v68`; confirm offline reload still loads `player-motion.js`.

## Expected contract references

- Module API and DOM/CSS contracts: [contracts/ui-contract.md](../contracts/ui-contract.md)
- Entities and thresholds: [data-model.md](../data-model.md)
- Design rationale: [research.md](../research.md)
