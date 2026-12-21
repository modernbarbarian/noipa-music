# Implementation Plan: Hitmo Direct-First Audio

**Branch**: `019-hitmo-direct-audio` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/019-hitmo-direct-audio/spec.md`

## Summary

Make Hitmo/HitmoX playback direct-first with automatic fallback to the existing worker proxy, and make downloads try direct browser transfer before proxy delivery without the extra HEAD preflight. Keep search proxy-based and preserve the existing library validation, fallback search, and offline behavior.

## Technical Context

**Language/Version**: Browser JavaScript (ES2020), existing vanilla app; Node test runner for unit tests.

**Primary Dependencies**: Existing `app.js`, `index.html`, `sw.js`, Cloudflare Worker `cloudflare-worker/src/index.js` (unchanged unless needed); new pure UMD helper `hitmo-audio.js`.

**Storage**: Existing IndexedDB media library (tracks/blobs); no schema change.

**Testing**: `node --test tests/*.test.js` plus new `tests/hitmo-audio.test.js`; syntax checks `node --check`.

**Target Platform**: Modern desktop/mobile browsers (PWA); same-origin service worker cache.

**Project Type**: Single-page web application + existing Cloudflare Worker proxy.

**Performance Goals**: Direct reachable playback starts without waiting for whole-file proxy buffering; fallback starts within a bounded timeout (~4.5s) when direct fails; download skips the old 4s HEAD preflight.

**Constraints**: Search stays through worker. Direct blob download only works if source sends CORS; otherwise proxy fallback and native direct download fallback. Visualizer already degrades to static fallback for cross-origin audio via `isAnalyzableSource`.

**Scale/Scope**: Two audio sources (Hitmo, HitmoX), small pure helper + app wiring + service-worker cache bump.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- Principle 1 (local library first): downloaded tracks remain validated blobs in IndexedDB; offline playback unchanged. PASS.
- Principle 2 (safe source integration): keep MP3 signature validation, MIME validation, isolated pure helper, no mutation of existing library records except standard save path. PASS.
- Principle 3 (no stored credentials): no tokens/cookies introduced. PASS.
- Principle 4 (no bypass): direct playback/download uses only URLs returned by the existing search; no DRM/auth bypass; fallback remains. PASS.
- Principle 5 (progressive/resilient): bounded timeouts, fallback chain direct → proxy → existing catalog fallback, clear existing error messages. PASS.

## Project Structure

### Documentation (this feature)

```text
specs/019-hitmo-direct-audio/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── audio-delivery-contract.md
├── checklists/
│   ├── requirements.md
│   └── ux.md
└── tasks.md
```

### Source Code (repository root)

```text
hitmo-audio.js                 # New pure UMD helper: direct URL validation + candidate ordering
app.js                         # Direct-first playback/download wiring and fallback
index.html                     # Load hitmo-audio.js before app.js
sw.js                          # Cache bump and include hitmo-audio.js
tests/hitmo-audio.test.js      # Unit tests for URL selection and fallback candidate order
```

**Structure Decision**: Keep pure decision logic in `hitmo-audio.js` (like `player-motion.js`) so it is testable in Node without DOM; keep network/audio effects in `app.js`.

## Complexity Tracking

No constitution violations.
