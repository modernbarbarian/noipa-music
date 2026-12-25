# Implementation Plan: Home favorite track and Second Chance discovery

**Branch**: `029-home-favorite-second-chance` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/029-home-favorite-second-chance/spec.md`

## Summary

Add two local-library blocks to Home: a "Ваш любимый трек" card derived from persisted listening activity, and a "Дать второй шанс" entry that opens a full-screen Tinder-style review of the least-listened library tracks. A small UMD module owns pure listening statistics, favorite ranking, queue ordering, and swipe threshold logic; `app.js` wires playback events, Home rendering, and the swipe/button overlay; `styles.css` adds responsive glass UI; unit tests and browser checks verify the flows.

## Technical Context

**Language/Version**: Vanilla JavaScript (ES2020 browser + Node 22 for tests), HTML, CSS

**Primary Dependencies**: Existing app modules (`recommendations.js`, `player-motion.js`, `hitmo-audio.js`), IndexedDB media library, localStorage, Service Worker v72 → v73. Feature itself has no new third-party dependency.

**Storage**: `localStorage` key `noipa.listeningStats.v1` stores a sanitized map keyed by local track ID: `{ playCount, listenMs, lastPlayedAt, lastReviewedAt }`. No remote or account storage.

**Testing**: `node --test tests/*.test.js` including new `tests/listening-stats.test.js`; syntax checks; browser validation on mobile viewport.

**Target Platform**: Mobile-first PWA (iPhone 15 viewport 390×844, standalone safe areas) and desktop browsers

**Project Type**: Single-page offline-first web app / PWA

**Performance Goals**: Listening updates debounced and persisted at most every 5 seconds while playing; Home local sections render in one pass (<16 ms); no extra network requests.

**Constraints**: Works offline for saved library tracks; no listening credit for remote HitmoX playback, previews, or seeking; respects reduced motion; no regressions to playback queue, Now Playing, recommendations, or iOS topbar safe area.

**Scale/Scope**: Local libraries from 0 to thousands of tracks; one active listen session; one second-chance queue; two new Home sections and one overlay.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Local library first**: PASS — favorite, queue, statistics, and swipe actions operate entirely on saved library tracks and local playback; remote recommendations remain separate and are never credited.
- **Safe external integration**: PASS — no external source is modified or downloaded by this feature; new module is read-only for tracks except invoking existing deletion flow.
- **No stored credentials**: PASS — only anonymous local listening counters and timestamps are stored; no accounts, tokens, or cookies.
- **No circumvention**: PASS — no new network access, DRM, or scraping.
- **Progressive enhancement / resilience**: PASS — corrupt or missing stats reset cleanly, empty library states are explicit, deletion errors stop progress without silently corrupting the queue, reduced-motion and keyboard alternatives exist.

Post-design re-check: PASS — no additional storage of personal or external credentials; all new state is local and prunable.

## Project Structure

### Documentation (this feature)

```text
specs/029-home-favorite-second-chance/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── listening-stats-api.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source Code

```text
listening-stats.js            # New UMD pure module: stats persistence model, ranking, swipe resolver
app.js                        # Listening session tracker, Home local sections, Second Chance overlay controller
index.html                    # Home local container and Second Chance overlay markup; load module before app.js
styles.css                    # Favorite card, Second Chance section, full-screen swipe overlay, motion/media queries
sw.js                         # Add listening-stats.js; cache bump v72 → v73
tests/listening-stats.test.js # Node unit tests for ranking, persistence sanitization, playback accrual, swipe thresholds
```

**Structure Decision**: Single-project static PWA. Pure logic lives in a standalone UMD module like `recommendations.js` so it is testable in Node and exposed to `app.js` through `globalThis.NoipaListeningStats`; DOM, audio events, and overlay state remain in `app.js`.

## Phase 0 Research Summary

See [research.md](./research.md). Decisions: 30s/half-duration meaningful-listen threshold (natural end always counts); local library playback only, keyed by an explicit library playback id; persisted `listenMs` rather than fractional seconds; least-listened ordering by play count, listen time, review recency, last listen, then stable ID; swipe threshold around 26% of card width; custom overlay above Now Playing rather than native dialog/library to preserve active playback and PWA back integration.

## Phase 1 Design Summary

- Data model and lifecycle: [data-model.md](./data-model.md)
- Module contract and integration points: [contracts/listening-stats-api.md](./contracts/listening-stats-api.md)
- Runnable validation scenarios: [quickstart.md](./quickstart.md)

Key app hooks:
- `playById`, `playUniTrack`, `prepareTrack`, `resetPlayback`, `removeTrack`, `clearMediaLibrary`
- audio `play` / `pause` / `ended` / `timeupdate` / `seeking` events
- `setPlayingUI`, `updateSeekUI`, `renderPlayer`, `loadLibrary`, `renderLibrary`, `setActiveTab`
- native back helpers `pushNativeBack` / `removeNativeBack` / `popNativeBack` and existing keyboard handling

## Complexity Tracking

No constitution violations; no additional complexity table needed.
