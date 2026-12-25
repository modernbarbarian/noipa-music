# Research: Home recommendations from the local library

## Decision 1 — Recommendation model

**Decision**: Use an explainable local heuristic profile: aggregate normalized library artists by weighted frequency/recency and derive meaningful title keywords after removing stopwords/common version qualifiers. Generate artist and keyword seed searches against HitmoX.

**Rationale**: The app has no listening-event history, account, or server-side user profile. Library metadata is available offline and gives immediately understandable shelves without audio analysis or personal data upload. It matches the spec's "based on library tracks" constraint and can be tested deterministically.

**Alternatives considered**:
- Collaborative filtering / Spotify-style listen graph: rejected for MVP — requires server, accounts, listening telemetry, and privacy scope not present.
- Last.fm/similar-artist external API: rejected — extra source and credentials/network dependency beyond HitmoX.
- Audio feature similarity: rejected — requires local decoding/ML, heavy on iPhone, and is not feasible within the static PWA architecture.

## Decision 2 — Search budget and concurrency

**Decision**: Up to 6 unique queries per refresh (artists first, then keywords), at most 2 in flight; call existing `searchHitmoX` which already handles worker base resolution, 8-second timeout, and retry. Abort all queries only when superseded/unmounted.

**Rationale**: Prevents bursts against the worker/HitmoX, keeps first load latency reasonable, satisfies FR-004, and reuses tested transport logic. Partial failures do not cancel successful queries.

**Alternatives considered**: Parallel all-six requests (faster but abusive); sequential (slow, up to 48s); prefetch on app boot (network before user visits Home).

## Decision 3 — Shelf construction and ranking

**Decision**:
- Normalize candidate fields, drop missing titles, invalid URLs/candidates, duplicates (artist + base title), and any track whose normalized pair exists in the library.
- Score candidates by seed weight, text match quality, result position, and metadata completeness.
- Build «Для вас» from all valid candidates; artist shelves from artist-seed batches requiring artist relevance; one keyword shelf combining keyword batches requiring keyword relevance.
- Cap shelves at 12 tracks and same-artist repetition at 2 per shelf; prefer cross-seed diversity.
- Return shelf metadata (`id`, `kind`, localized titles, artist/seed, tracks) and `partial`/`failedQueries` flags.

**Rationale**: Mirrors familiar music-service shelf structure without claiming a similarity graph the app does not have. Deterministic dedupe and caps avoid clutter and duplicate songs.

**Alternatives considered**: Unbounded lists (heavy UI/network); random shuffle (less explainable); showing raw HitmoX rows (no personalization, includes library duplicates).

## Decision 4 — Caching

**Decision**: Store the latest non-empty feed in `localStorage` under versioned key `noipa.homeRecommendations.v1` with generation timestamp and 24-hour TTL. Read sanitizes schema/fields and re-filters against current library; manual refresh bypasses read, replaces cache on success, and preserves visible old feed during refresh/after refresh failure.

**Rationale**: Repeat visits are instant and avoid extra requests; versioning supports migration. Re-filtering prevents stale cards after a user adds/removes a track. Keeping old visible data on failed refresh is better UX than a blank screen.

**Alternatives considered**: IndexedDB for feed (overkill, mixes public feed with private library); no cache (network each tab visit); cache in service worker (stale, hard to personalize/filter).

## Decision 5 — Action reuse and UI integration

**Decision**: Reuse `playUniTrack` and `downloadUniTrack`; add small optional behavior: play returns boolean and supports silent UI; download returns result status string and supports silent UI. Home uses toast feedback and removes a card after confirmed save. Cards use delegated event handlers and `textContent` for all remote strings. Styles use existing CSS custom properties in both themes.

**Rationale**: Avoids duplicating complex audio candidate/fallback/download logic and preserves existing search behavior. Silent mode avoids flashing the hidden universal-search status area. Removing confirmed-saved cards provides immediate feedback; cache re-filtering enforces persistent exclusion.

**Alternatives considered**: Separate playback/download code on Home (duplication/risk); auto-opening universal search sheet for actions (jarring, breaks home context); not modifying existing functions (cannot know save outcome or show visible error feedback).

## Decision 6 — PWA delivery

**Decision**: Add `./recommendations.js` to `sw.js` precache `ASSETS` and bump `CACHE` from `music-player-v71` to `music-player-v72`.

**Rationale**: Installed iPhones keep precached shell unless the cache key changes; new script must be available offline as part of shell. Preserves existing topbar safe-area changes.

## Decision 7 — Validation strategy

**Decision**: Add `tests/recommendations.test.js` with Node built-in tests for profile derivation, seed limits/dedupe, concurrency bound and failure isolation, feed filters/ranking/diversity, partial/no-result states, and cache round-trip/TTL/corruption/re-filtering storage errors. Run existing `node --test tests/*.test.js`. Validate browser UI with mocked/monitored requests at 390 px: initial loading, populated shelves, play/add handlers, partial/empty/error states, light/dark, no horizontal document overflow.

**Rationale**: Pure module tests run without network and guard regressions; browser check catches layout/action wiring not visible to Node tests.
