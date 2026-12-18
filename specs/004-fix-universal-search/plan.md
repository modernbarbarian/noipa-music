# Implementation Plan: Fix Universal Search

**Branch**: `004-fix-universal-search` | **Date**: 2026-12-16 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/004-fix-universal-search/spec.md`

## Summary

Restore the universal search end to end: redeploy the Cloudflare Worker at its original host, make HitmoX reachable from Cloudflare egress through the Yandex Turbo translation path (falling back to direct fetch), fix source contracts (Openverse page size, Internet Archive audio filter), drop browser-unreadable sources or route them through the proxy, reduce request timeouts, keep artist-first intent and infinite 30-track batches, and add visible error/retry when everything fails.

## Technical Context

**Language/Version**: JavaScript (ES2022), browser + Cloudflare Worker runtime, Python 3 (local static server)
**Primary Dependencies**: none at runtime (vanilla HTML/CSS/JS PWA), Cloudflare Worker module, Node 22 `node:test` for unit tests
**Storage**: IndexedDB (library), localStorage (settings), Cache Storage (service worker)
**Testing**: `node --test tests/*.test.js`; browser checks via local `http.server`
**Target Platform**: mobile browsers / TWA, Cloudflare Workers free plan
**Project Type**: single-page web app + edge proxy
**Performance Goals**: first batch < 5 s, no source > 6 s, no infinite loading
**Constraints**: no credentials for sources, no DRM bypass, keep local-first library
**Scale/Scope**: one search screen, six sources, 30-track batches

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|---|---|---|
| I. Local library first | Search only adds items via existing download/import flow | PASS |
| II. Isolated sources | Each source adapter has own timeout, error handling and label | PASS (planned) |
| III. No stored credentials | No accounts/tokens for sources | PASS |
| IV. No DRM bypass | Only public streaming pages and public audio files | PASS |
| V. Resilience | Every source has fallback, timeout and visible error state | PASS (planned) |

No violations. Complexity Tracking not needed.

## Project Structure

### Documentation

```text
specs/004-fix-universal-search/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── worker-endpoints.md
│   └── client-search-flow.md
└── checklists/
    └── requirements.md
```

### Source Code

```text
cloudflare-worker/src/index.js   # /hitmo-search merge, HitmoX reachability, naming
app.js                           # source adapters, timeouts, batch loop, UI states
search-ranking.js                # intent + artist card ranking
search-ranking.test.js / tests/  # scoring and grouping tests
index.html                       # loader/retry markup
styles.css                       # loading/error states
sw.js                            # cache version bump
```

## Phase 0 — Research (research.md)

Resolved unknowns: worker host deletion, HitmoX egress block, Openverse limit, IA media type, SoundCloud/Bandcamp CORS and anti-bot, artist intent thresholds, batch exhaustion.

## Phase 1 — Design

- `data-model.md`: search source state, ranked item, batch session.
- `contracts/worker-endpoints.md`: `/hitmo-search`, existing `/hitmo-download`, `/proxy-audio`.
- `contracts/client-search-flow.md`: adapter contract, batch loop, retry.
- `quickstart.md`: local run, worker deploy, browser and unit checks.
