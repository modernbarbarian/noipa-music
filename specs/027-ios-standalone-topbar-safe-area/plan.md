# Implementation Plan: Standalone iPhone topbar safe-area layout

## Summary

Reserve the topbar's safe-area offset in normal body flow and use one shared `--topbar-top` token for both `body` padding and the sticky topbar position. Add a fixed, non-interactive theme-colored strip above the topbar so scrolling content cannot appear behind the iPhone status bar. Bump the service-worker shell cache so installed PWAs receive the updated CSS.

## Technical Context

- **Project**: Static browser PWA (`index.html`, `styles.css`, `app.js`, `sw.js`) with no build step.
- **Target**: iOS standalone mode on iPhone 15 with `viewport-fit=cover` and `apple-mobile-web-app-status-bar-style=black-translucent`; must also work in desktop/mobile browser.
- **Testing**: Node built-in test runner, `node --test tests/*.test.js`, plus in-app Chromium geometry check with a simulated `--safe-top: 59px`.
- **Scope**: Topbar layout at the page root, status-bar strip, cache revision. No changes to player, sheets, search, or data storage.

## Constitution Check

- **Offline first**: layout fix is local CSS and cached shell; no network dependency.
- **Safe source integration**: no source integration changes.
- **No credentials**: no credential handling changes.
- **No DRM bypass**: not applicable.
- **Fallback**: `env()` keeps `0px` fallback in browsers without safe-area support.

## Design Decisions

- `--topbar-top: calc(var(--safe-top) + 8px)` is the single source of truth.
- `body { padding-top: var(--topbar-top); }` reserves flow space before the sticky topbar and content.
- `.topbar { top: var(--topbar-top); }` keeps sticky positioning aligned with reserved space.
- `body::before` is fixed, theme-colored, pointer-events none, and `z-index: 31` so content is covered while sheets/overlays above 31 keep their own full-screen safe-area handling.
- `sw.js` cache key advances `music-player-v70` → `music-player-v71`.
- A static regression test checks metadata and layout invariants.

## Project Structure

```text
specs/027-ios-standalone-topbar-safe-area/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/pwa-safe-area-layout.md
└── tasks.md

styles.css
sw.js
tests/pwa-safe-area.test.js
```

## Complexity Tracking

No constitution violations or added dependencies.
