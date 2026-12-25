# Contract: Home recommendations module and UI

## 1. `recommendations.js` module contract

UMD module: attaches `globalThis.NoipaRecommendations` in browser and exports object via `module.exports` in Node. No DOM access, no network calls, no browser-only globals required at load time (storage is injected).

### Constants

| Name | Value | Purpose |
|---|---|---|
| `VERSION` | string `"1.0.0"` | Module API version |
| `FEED_VERSION` | `1` | Cached feed schema version |
| `CACHE_KEY` | `"noipa.homeRecommendations.v1"` | localStorage key |
| `CACHE_TTL_MS` | `86400000` (24h) | Cache lifetime |
| `MAX_SEED_QUERIES` | `6` | Max queries per refresh |
| `MAX_CONCURRENCY` | `2` | Max in-flight search requests |
| `MAX_SHELF_TRACKS` | `12` | Max tracks per shelf |
| `MAX_MIXED_ARTIST_REPEAT` | `2` | Max same-artist tracks in mixed shelves |

### Functions

#### `buildLibraryProfile(tracks, options?) -> RecommendationProfile`
- Accepts array of library-like objects; ignores malformed/invalid metadata entries; never mutates input.
- Returns `{ libraryCount, artists, keywords }` with normalized keys, display text, weights, counts.
- `options.now` (epoch ms, default `Date.now()`) controls recency weighting; missing/invalid `addedAt` still contributes.
- Stopwords and version qualifiers do not become keywords; tokens min length 3.

#### `buildSeedQueries(profile, maxQueries?) -> SeedQuery[]`
- Returns ordered unique seeds, length 0..`MAX_SEED_QUERIES`; requested `maxQueries` is clamped to 1..6.
- Artists prioritized first (max 4), then keywords (max 2), filling unused slots from remaining profile entries.
- Each item `{ key, type, query, weight, shelfLabel }`; no duplicates by normalized type/query; no blank queries.

#### `runSeedQueries(seedQueries, fetchPage, options?) -> Promise<SeedBatch[]>`
- `fetchPage(query, seed, signal)` may return `{ items, hasMore }` or throw.
- Runs at most `min(options.concurrency ?? 2, 2)` requests in flight; results returned in original seed order.
- One failure yields `{ seed, ok: false, items: [], hasMore: false, error: message }` and does not stop other seeds.
- If `options.signal.aborted`, throws `AbortError`/DOMException-compatible abort error and issues no further requests.
- Input seeds beyond 6 are truncated to 6.

#### `buildFeed(tracks, batches, options?) -> RecommendationFeed`
- `tracks`: current library tracks (used for exclusion only).
- `batches`: SeedBatch-like entries (successful or failed) from `runSeedQueries`.
- `options.now` (epoch ms) becomes `generatedAt`.
- Never throws on malformed entries; skips invalid candidates.
- Output always has `{ version: 1, generatedAt, partial, failedQueries, seedQueries, shelves }`.
- Enforces source `"HitmoX"`, valid audio/title fields, library exclusion, dedupe, caps per shelf/artist, shelf order (for-you, artist shelves, keyword shelf), skip empty shelves.
- Returns `shelves: []` when no usable candidates.

#### `filterFeed(feed, tracks) -> RecommendationFeed | null`
- Deep-copies feed and removes library/duplicate/invalid tracks and emptied shelves; does not mutate feed.
- Returns null when feed invalid or no shelves remain.

#### `readCache(storage, tracks, now?) -> RecommendationFeed | null`
- Calls `storage.getItem(CACHE_KEY)`; catches parse/schema/storage errors and returns null.
- Rejects wrong version, stale (`now - generatedAt > CACHE_TTL_MS`), future-shifted (`generatedAt > now + 5 min`), malformed shelf/track shape; then returns `filterFeed(...)`.
- Never throws for unavailable/quota/corrupt storage.

#### `writeCache(storage, feed) -> boolean`
- Rejects invalid/empty feed; stores JSON under `CACHE_KEY`; catches storage errors; returns boolean.
- Does not persist duplicate/oversized shelves beyond schema limits.

#### `clearCache(storage) -> boolean`
- Removes cache key safely; returns boolean.

### Tests
`tests/recommendations.test.js` must cover all exported functions and invariants in `data-model.md`.

## 2. DOM contract (`index.html`)

Replace `#homeTab` placeholder with:

```html
<section class="app-tab" id="homeTab" data-tab="home" hidden>
  <div class="home-page" id="homePage">
    <div class="home-hero glass">
      <div class="home-hero-copy">
        <span class="home-eyebrow">Подборка</span>
        <h2>Рекомендации для вас</h2>
        <p class="home-subtitle" id="homeSubtitle">На основе вашей медиатеки · источник HitmoX</p>
      </div>
      <button class="home-refresh-btn" id="homeRefreshBtn" type="button" aria-label="Обновить рекомендации" title="Обновить рекомендации">...</button>
    </div>
    <div class="home-notice" id="homeNotice" role="status" aria-live="polite" hidden></div>
    <div class="home-feed" id="homeFeed"></div>
    <div class="home-state glass" id="homeState" hidden></div>
  </div>
</section>
```

- Script include: `<script src="./recommendations.js" defer></script>` before `app.js`.
- No inline event handlers; all remote strings set via `textContent`/DOM APIs.

## 3. UI behavior contract (`app.js`)

### States
1. **Empty library**: `homeState` shows explanation + «Перейти в медиатеку» button (switches to library tab); no worker request made. Refresh button disabled/hidden or nonfunctional with disabled attr.
2. **Loading (first load)**: skeleton shelves/cards visible (2 shelves × 3 shimmer cards); refresh disabled/spinning.
3. **Loaded**: each shelf has heading + optional subtitle; horizontal scroller with cards. Each card shows artwork/placeholder, title, artist + optional version, meta line (duration · quality), «Слушать» button, «В медиатеку» button.
4. **Partial failure**: loaded shelves render with non-blocking notice (text mentions some queries unavailable) + retry/refresh still available.
5. **No results / error (no feed)**: `homeState` with clear message and «Повторить» button; distinguishes network failures from empty HitmoX result where practical.
6. **Refresh with existing feed**: existing shelves stay visible; refresh button disabled/spinning; notice «Обновляем подборку…». Failure keeps old feed and shows toast; success replaces feed.
7. **Saved card removal**: after successful add, card disappears; if shelf becomes empty remove shelf; if feed becomes empty show empty-results state.

### Actions
- **Refresh button**: forces network bypassing cache; starts new generation, aborts previous controller, ignores stale results.
- **Play button**: calls `playUniTrack(track, { silent: true })`; disabled/`Загружаем…` while awaiting; on failure toast; on success normal player UI updates.
- **Add button**: calls `downloadUniTrack(track, button, { silent: true })`; existing flow saves to IndexedDB + triggers existing file saving behavior; on `'saved'` remove card/toast; `'direct'` toast that browser download started; `'unavailable'`/`'error'` toast; disable while pending.
- **Retry**: clears error and starts fresh load.
- **Open library CTA**: `setActiveTab('library')`.
- **Delegation**: one click listener on `#homePage`/`#homeFeed`; keyboard-accessible native buttons.
- **Lifecycle**: `setActiveTab('home')` calls cache-or-load; `renderLibrary()` triggers feed re-filter/render for current library without unintended network loops. Never refetch solely due to re-render when fresh feed exists.

### Theme / responsive
- Uses existing CSS variables (`--bg`, `--surface`, `--text`, `--muted`, `--accent`, glass tokens); readable in `:root` dark and `:root[data-theme="light"]`.
- At 390 px viewport no document-level horizontal scroll; shelf tracks scroll internally with momentum; card widths fit; bottom nav/mini player unblocked; `touch-action` and safe areas unchanged.
- Focus-visible states for interactive buttons.

## 4. Existing function hooks (`app.js`)

- `playUniTrack(track, options = {})`:
  - Existing behavior unchanged when `options.silent` is falsy (updates `uniState`, closes universal sheet on success).
  - When `silent: true`, does not write hidden uni status or call `closeUni()`; still updates player on success.
  - Returns `Promise<boolean>` (`true` success, `false` failure/unavailable).
- `downloadUniTrack(track, button = null, options = {})`:
  - Existing behavior unchanged when `options.silent` is falsy.
  - Returns `Promise<'saved'|'direct'|'unavailable'|'busy'|'aborted'|'error'>`.
  - In `silent` mode skips `setUniState` calls, still restores passed button label/disabled in `finally` (unless caller owns it).
  - On `'saved'`, track is in IndexedDB and `state.tracks` as before; on failure no orphan track/blob remains.

## 5. Service worker contract (`sw.js`)

- `ASSETS` includes `./recommendations.js`.
- `CACHE` bumped from `music-player-v71` to `music-player-v72`.
- Existing navigation network-first and safe-area behavior remain unchanged.
