# Research: Finer Contrasting Progress Waveform and Faster Swipe Collapse

**Feature**: 018-visualizer-swipe-tuning | **Date**: 2026-12-21

## Decision 1: Extract pure visualizer/gesture math into a small UMD helper

- **Decision**: Add `player-motion.js` following the existing `search-ranking.js` pattern: available as `globalThis.NoipaPlayerMotion` in the browser and `module.exports` in Node tests. It owns waveform shaping, static waveform scale, velocity sampling, and collapse decision functions.
- **Rationale**: Existing tests use Node's built-in test runner and pure modules. Keeping math pure makes contrast and gesture thresholds behaviorally testable without a browser DOM, while `app.js` stays focused on DOM/audio wiring.
- **Alternatives considered**: (a) Inline helpers in `app.js` — not loadable in Node without extracting source; (b) browser-only tests — slower and not part of `node --test`; (c) new bundler/module system — unnecessary dependency and violates the static PWA architecture.

## Decision 2: Finer waveform bars

- **Decision**: Increase full-screen bar count from 48 to 96 and mini-player count from 32 to 48. Reduce gaps from 2px to 1px for the progress waveforms, keeping existing 100% width flex distribution.
- **Rationale**: 96 is double the current count and meets SC-001. With 1px gaps, desktop (up to 460px) bars stay ~3.8px wide and 320px mobile bars stay ~2.3px wide, visibly thinner without disappearing.
- **Alternatives considered**: (a) 64 bars — insufficient improvement; (b) canvas drawing — larger change and not needed; (c) 128+ bars — sub-2px bars become noisy on small screens.

## Decision 3: Stronger level contrast while retaining smoothing

- **Decision**: Apply a quiet floor (`0.06`) then nonlinear shaping `pow(normalized, 1.75)` to reactive targets, use active scale `0.10 + level * 0.90`, raise attack interpolation slightly to `0.62` / release `0.42`, and lower analyser smoothing from `0.82` to `0.76`. Static fallback uses `pow(normalized, 1.6)` mapped to `0.12 + shaped * 0.88`.
- **Rationale**: With the old linear scaling, medium raw values around 0.55 and strong values around 0.85 mapped to similar visual heights. The shaped curve maps medium (~0.32) to ~0.39 bar height versus strong (~0.84) to ~0.76 and full peaks to 1.0; strong peaks are ~2x medium in simulation, exceeding the ≥35% SC-002 target. Faster attack and less analyser smoothing keeps peaks responsive while release smoothing prevents jitter.
- **Alternatives considered**: (a) Aggressive peak-hold visualization — visually noisy and changes meaning; (b) disabling smoothing — jittery bars; (c) only reducing base height — insufficient differentiation between medium and high.

## Decision 4: Midpoint collapse threshold

- **Decision**: Set regular collapse threshold to 50% of visible viewport height (`viewportHeight * 0.5`), while keeping the existing upper-region start rule and protected-element exclusions. Latch `thresholdReached` once the drag reaches the midpoint so a pause before release still collapses.
- **Rationale**: Matches the user's "достаточно провести с верха к середине" and SC-003. Preserves existing controlled drag behavior and lets the player follow the finger.
- **Alternatives considered**: (a) 60% — still too long; (b) collapse immediately mid-drag — abrupt and can feel accidental; (c) remove threshold entirely — loses deliberate drag affordance.

## Decision 5: Fast flick recognition

- **Decision**: Track recent vertical velocity in px/ms using exponential smoothing (`0.35 old + 0.65 new`), reset stale velocity when samples are >120ms apart, and collapse when travel ≥48px and recent downward velocity ≥0.55 px/ms even below the midpoint. Keep vertical-dominance and protected-control guards.
- **Rationale**: A 320px/s fast flick is 0.32 px/ms; a deliberate quick flick is commonly 0.6+ px/ms. `0.55` avoids accidental dismissal while recognizing quick flicks; 48px minimum avoids tap/jitter triggers. Recent sampling handles fast gestures with few events and pauses.
- **Alternatives considered**: (a) Average velocity from gesture start — a fast start then slow hold could misfire; (b) pointerdown→up only — misses real moves and timing; (c) very low velocity threshold — accidental collapse.

## Decision 6: Offline and cache consistency

- **Decision**: Include `./player-motion.js` in `index.html` before `app.js`, add it to the service worker `ASSETS`, and bump `CACHE` from `music-player-v67` to `music-player-v68`.
- **Rationale**: Required for offline use and to prevent iPhones/devices retaining old cached app files, matching existing project convention and constitution principle 5.
- **Alternatives considered**: No cache bump — users could keep stale JS/CSS after deploy.
