# Quickstart Validation: Home favorite and Second Chance

## Automated checks

Run from the repository root:

```bash
node --test tests/*.test.js
node --check listening-stats.js
node --check app.js
git diff --check
```

Expected: all existing tests plus new listening stats tests pass; no syntax or whitespace errors.

## Manual browser flow

1. Start a local static server for the project, open the app in a mobile viewport (390×844), and seed the library with at least 3 tracks.
2. Play track A for at least 30 seconds (or to natural end), pause, return to Home:
   - "Ваш любимый трек" shows track A with artwork, artist, play count, and a working play/pause control.
3. Play track B longer/twice and return Home:
   - Favorite switches to track B according to plays, then listening time.
4. Before any meaningful listen, Home shows the undetermined favorite state with an "Открыть медиатеку" action.
5. Open "Дать второй шанс":
   - The least-played/least-listened track starts automatically.
   - Header shows remaining count; card shows art/info/listening context and progress.
   - Swipe right: `ОСТАВИТЬ` stamp darkens, card flies right, next track starts, track remains in library.
   - Swipe left past threshold: `УДАЛИТЬ` stamp darkens, card flies left, current track is removed from Media Library and persisted library, next track starts.
   - Release below threshold or drag vertically: card snaps back, library unchanged.
6. Use bottom "Удалить" / "Оставить" buttons; use ArrowLeft / ArrowRight when overlay focused; press Escape and native back to close. Confirm focus returns to opener and no background scroll occurs.
7. Reduce motions in OS/browser and repeat a swipe: decision commits without long animation.
8. Open a remote HitmoX recommendation from Home while a local track is selected, listen briefly, return to local favorite: remote audio must not alter local play counts.
9. Reload the app: favorite and second-chance ordering reflect persisted stats; simulate corrupted localStorage `noipa.listeningStats.v1 = '{bad'` and confirm app loads with clean stats.
10. Empty the library: Home local sections disappear; Second Chance cannot be opened; no stale track references remain.
11. On iPhone-like standalone PWA (or mobile emulation with safe-area insets), verify overlay header respects top safe area and bottom decision controls remain reachable above bottom safe area.

## API contract verification

See [contracts/listening-stats-api.md](./contracts/listening-stats-api.md) and [data-model.md](./data-model.md). Unit tests in `tests/listening-stats.test.js` cover normalization, persistence corruption, accrual/threshold logic, favorite tie-breaks, queue ordering, pruning, review timestamps, and swipe thresholds.
