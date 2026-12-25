# Quickstart: Validate home recommendations

## Prerequisites

- Repository root `/Users/darinka/noipa-music-main`
- Node.js (built-in `node --test` runner)
- Modern browser (Chromium/Safari) or installed iPhone PWA
- HitmoX worker reachable for manual network validation; use mocked responses for deterministic browser QA

## Automated unit tests

```bash
cd /Users/darinka/noipa-music-main
node --test tests/*.test.js
```

Expected: all existing tests plus `tests/recommendations.test.js` pass; 0 failures.

## Static checks

```bash
node --check recommendations.js
node --check app.js
git diff --check
```

Expected: no syntax errors or whitespace errors.

## Browser validation (mock worker)

1. Serve the project locally (for example `python3 -m http.server 8080` in the repo root).
2. Open a fresh profile at a 390 × 844 viewport.
3. Seed IndexedDB `my-music` `tracks` with 4–5 records spanning two artists (e.g. «Кино — Группа крови», «Кино — Звезда по имени Солнце», «Ёлка — Прованс», «Валентин Стрыкало — Наша тайна»).
4. Intercept `**/hitmo-search?**` and return distinct HitmoX `tracks` arrays for each seeded query, including:
   - valid HitmoX rows with `playUrl`/`downloadUrl`,
   - one row matching a library track,
   - one duplicate row across two responses,
   - one malformed row without title or audio URL.
5. Open «Главная»:
   - skeleton appears while requests are pending, then shelves render;
   - «Для вас» and an artist shelf «Потому что вы слушаете …» appear; keyword shelf appears when keyword seeds are generated;
   - no library track, malformed row, or duplicate appears;
   - each shelf has 1–12 tracks and no more than 2 same-artist tracks in mixed shelves;
   - requests observed have `source=hitmox`, max 6 seeds, max 2 in flight.
6. Reload and reopen «Главная» with network intercepted to fail:
   - cached feed renders without any search request;
   - refresh button triggers requests; loading indicator shows; old feed remains until success; success replaces shelf contents.
7. Partial failure: make one seed return HTTP 500; shelves still render with non-blocking partial notice.
8. All queries fail and cache expired: clear localStorage cache, reload; error state with «Повторить» appears, retry sends requests again.
9. Empty library: clear IndexedDB tracks, reload, open «Главная»; empty-library state with CTA to «Медиатека» appears and no search requests are issued.
10. Actions:
    - Press «Слушать» with mocked audio; button shows loading state, player updates, errors produce toast and do not crash;
    - Press «В медиатеку» with mocked worker/audio response; card is removed, track appears in «Медиатека»/IndexedDB; on failure toast shows and track not orphaned.
11. Theme/responsive checks:
    - switch light/dark; text contrast and surfaces remain usable;
    - verify `document.documentElement.scrollWidth <= window.innerWidth` at 390 px and no element overlaps bottom nav/mini player;
    - ensure horizontal shelves scroll internally only.
12. Installed PWA: confirm `sw.js` `CACHE` is `music-player-v72`, `./recommendations.js` in precache list, and updated Home appears after service-worker update; topbar safe-area fix remains intact.

## Acceptance mapping

- User Story 1 / FR-001–007, FR-010, FR-012: steps 5, 10, 11 + unit tests.
- User Story 2 / FR-008: step 6 + cache tests.
- User Story 3 / FR-009: steps 7–9 + unit tests.
- FR-011: step 12 + service-worker diff check.
