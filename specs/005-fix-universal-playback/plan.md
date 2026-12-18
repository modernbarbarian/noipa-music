# Implementation Plan: Fix Universal Search Playback and Downloads

**Branch**: `005-fix-universal-playback` | **Date**: 2026-12-18 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/005-fix-universal-playback/spec.md`

## Summary

Fix the Worker `/hitmo-download` streaming stall by buffering upstream audio before responding, resolve Internet Archive results to their real public audio files via item metadata, and route unreachable HitmoX audio requests through an equivalent-track fallback in working sources. Preserve all existing ranking, batching, validation and CORS behavior.

## Technical Context

**Language/Version**: JavaScript (ES2022) browser app + Cloudflare Worker module; Node 22 for tests
**Primary Dependencies**: none added (vanilla PWA, existing Worker)
**Storage**: IndexedDB library unchanged; in-memory module Map cache for Archive metadata
**Testing**: `node --test tests/*.test.js`; live Worker curl/Node checks; local static server browser verification
**Target Platform**: mobile browsers / TWA, Cloudflare Workers
**Performance Goals**: Worker audio complete; IA metadata resolution within source timeout; fallback resolution within ~5 s
**Constraints**: no credentials, no new third-party proxies, keep existing allowlist/CORS headers and local-first media library
**Scale/Scope**: Worker `handleHitmoDownload`; app.js `searchInternetArchive`, `fetchUniAudioUrl` and related resolution helpers; sw.js cache bump

## Constitution Check

| Principle | Gate | Status |
|---|---|---|
| I. Local library first | Library storage and offline playback untouched | PASS |
| II. Isolated sources | Each source adapter keeps own timeout/error; IA row filtering isolated | PASS |
| III. No stored credentials | No accounts/tokens added | PASS |
| IV. No DRM bypass | Public audio files and existing public catalogues only | PASS |
| V. Resilience/fallback | Worker buffers; IA skips unplayable rows; HitmoX falls back or errors clearly | PASS |

No violations; complexity tracking not needed.

## Project Structure

```text
specs/005-fix-universal-playback/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
├── contracts/
│   ├── worker-audio.md
│   └── client-resolution.md
└── checklists/requirements.md

cloudflare-worker/src/index.js  # buffer upstream in handleHitmoDownload
app.js                         # IA metadata resolution, HitmoX fallback, error handling
sw.js                          # bump cache version
tests/                         # existing ranking tests + optional worker helper test
```

## Phase 0 — Research

See `research.md`: R1 Worker streaming stall; R2 IA `_v2.mp3` 404s; R3 HitmoX host unreachable; R4 Zaycev/Openverse healthy; R5 validation/timeouts.

## Phase 1 — Design

- `data-model.md`: Archive file selection + cached metadata; fallback track matching.
- `contracts/worker-audio.md`: GET/HEAD/OPTIONS `/hitmo-download` semantics after buffering.
- `contracts/client-resolution.md`: `searchInternetArchive` output contract; `fetchUniAudioUrl` fallback behavior.
- `quickstart.md`: deploy, live checks, local browser and tests.
