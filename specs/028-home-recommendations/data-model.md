# Data Model: Home recommendations from the local library

## LibraryTrack (read-only input)

Existing IndexedDB record shape; recommendation logic only reads:

| Field | Type | Notes |
|---|---|---|
| `id` | string | Local primary key |
| `title` | string | Required for meaningful keywords/exclusion |
| `artist` | string | Optional; absent artists are not used as artist seeds |
| `addedAt` | number (epoch ms) | Optional; used for small recency weight |
| `version` | string | Ignored for base-title keying |

**Validation**: Tracks with blank title and/or blank artist are ignored for seed generation. A track's normalized base title may still participate in library exclusion when artist is missing only if candidate also misses artist; candidates with known artist cannot falsely match.

## RecommendationProfile

Derived in memory; never persisted or uploaded.

```text
{
  libraryCount: number,
  artists: [{ key: string, name: string, weight: number, count: number }],
  keywords: [{ key: string, text: string, weight: number, count: number }]
}
```

**Rules**:
- Artist weight = count × recency factor (recent `addedAt` within 45 days gets 1.25×; missing/invalid date gets 1×).
- Artist display name is the most common original casing for that normalized artist key.
- Keywords come from normalized title tokens length ≥ 3 after stopword and common version-term removal; top 4 keywords by weight, tie-break alphabetically.
- Artists sorted by weight desc, count desc, key asc; keywords similarly.

## SeedQuery

```text
{
  key: "artist:<norm>" | "keyword:<norm>",
  type: "artist" | "keyword",
  query: string,       // display/search text from library (artist name or keyword)
  weight: number,
  shelfLabel: string   // artist display name for artist seeds
}
```

**Rules**:
- Max 6 unique seeds. Up to 4 artist seeds first, then up to 2 keyword seeds; unused slots filled from remaining artists then remaining keywords.
- Normalized query keys must be unique. Blank, too-short (<2/normalized <2), or generic tokens are skipped.
- No full library or track identifiers are sent; only query text and fixed `source=hitmox`/`page=1`.

## SeedBatch

Result of one seed query (success or failure), kept in seed order.

```text
{
  seed: SeedQuery,
  ok: boolean,
  items: HitmoXSearchItem[],  // [] on failure
  hasMore: boolean,
  error?: string             // present only when ok=false
}
```

## HitmoXSearchItem / RecommendationTrack

Normalized from the existing worker response (`searchHitmoX` maps `tracks`). Recommended card/cache shape:

```text
{
  id: string,                    // e.g. hitmo-<sourceId>
  source: "HitmoX",
  sourceName: "HitmoX",
  sourceId: string,
  hitmoTrackId: number|string,
  fileId: number|string,
  title: string,                 // required non-empty
  artist: string,                // fallback "HitmoX" if absent
  version: string,
  duration: number,              // seconds
  qualityKbps: number,
  bitrate: number,
  size: number,
  image: string,
  thumbnail: string,
  downloadUrl: string,
  playUrl: string,
  downloadAvailable: boolean,
  sourceUrl: string,
  artistSlug: string,
  artistUrl: string,
  hitmoXSourceUrl: string,
  origin: SeedQuery,             // in-memory during build; not required in cache
  score: number                  // computed, stripped before cache or kept numeric
}
```

**Validation rules**:
- Must be object, non-empty `title`, and have a non-empty safe string `playUrl` or `downloadUrl` (http(s) or existing worker/direct candidate URL) OR a valid `hitmoTrackId` with audio URLs. Missing/whitespace title or missing both audio URLs is rejected.
- `source`/`sourceName` forced to `"HitmoX"` to guarantee only HitmoX content.
- Strings trimmed and length-capped for cache safety; numeric fields clamped to non-negative finite values.
- Duplicate identity key: `${norm(artist)}:::${baseTitle(title)}` (same identity used for library exclusion). First/highest scoring occurrence wins.
- Extra unknown fields from external items are not copied into cached data.

## RecommendationShelf

```text
{
  id: "for-you" | "artist:<key>" | "keywords",
  kind: "for-you" | "artist" | "keyword",
  title: string,          // Russian display title
  titleEn: string,        // English display title
  artist?: string,        // for artist shelves
  seedKeys: string[],
  tracks: RecommendationTrack[] // 1–12 after filtering
}
```

**Shelf rules**:
- `for-you`: all valid deduped candidates, sorted by score, per-artist cap 2, max 12.
- `artist:<key>`: up to two top artist seeds; items from that seed batch; require candidate artist normalized equals seed query or query appears in candidate artist; fallback to seed batch relevant items if needed; cap 2 per artist (trivially mostly artist itself but prevents all-same repetition? For artist shelf, allow 4 by same artist? Spec says limit same-artist repetition; use MAX_PER_ARTIST_PER_SHELF = 2 for mixed shelves and 4 for artist shelf? Requirement says limit same-artist repetition per shelf; artist shelf by definition same artist, so cap total 12 maybe. To honor simple rule, use 12 for artist shelf but mixed cap 2. Document contract accordingly.)
- `keywords`: combine keyword seed batches; require keyword appears in candidate title/artist; max 12, cap 2 per artist.
- Skip shelves with zero tracks. Feed with no shelves is not cached.

## RecommendationFeed

```text
{
  version: 1,
  generatedAt: number,         // epoch ms
  partial: boolean,            // true if any seed batch failed while others returned usable tracks
  failedQueries: number,
  seedQueries: [{ type, query }], // max 6, for transparency/debug, no library data beyond derived text
  shelves: RecommendationShelf[]
}
```

**Cache lifecycle**:
- Key: `noipa.homeRecommendations.v1`; TTL: 24×60×60×1000 ms.
- `writeCache`: writes only feed with at least one non-empty shelf and valid schema; returns boolean; catches unavailable storage/quota errors.
- `readCache`: returns null on missing/malformed/wrong-version/expired feed (`now - generatedAt > TTL` or generatedAt > now + 5 min); runs `filterFeed` against current library; drops any emptied shelf and returns null if none remain.
- `filterFeed`: deep-copies only shelf/track data, removes tracks whose identity key is in library, removes duplicate identities across a shelf, keeps max 12 per shelf, drops empty shelves.
- Manual refresh ignores cache, aborts/ignores stale in-flight results via generation id, writes replaced feed only on non-empty successful response.

## UI Controller State (app.js, in memory)

```text
{
  feed: RecommendationFeed | null,
  loading: boolean,
  refreshing: boolean,
  error: "network" | "empty" | "no-library" | "module" | null,
  generation: number,
  controller: AbortController | null,
  trackMap: Map<id, RecommendationTrack>,
  savedIds: Set<id>
}
```

Transitions:
- Tab opens with valid cache → `feed`, render immediately, no network.
- No valid cache, non-empty library → `loading`, render skeleton, run seeds (max 2 concurrent), build feed.
- Success with shelves → cache + render; success with no shelves → error/empty state with retry.
- Partial batch failures with usable tracks → render shelves + non-blocking partial notice.
- Refresh while feed exists → keep feed visible, disable/spin refresh, show "Обновляем…" notice; on fail keep old feed + toast; on success replace.
- Empty library → no request, empty-library state with «Перейти в медиатеку» CTA.
- Stale generation/aborted load → ignore result; library mutation → filter current feed against current `state.tracks`, render/cache update or empty state.
