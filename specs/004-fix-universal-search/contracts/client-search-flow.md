# Contract: Client search flow

## Source adapter

```js
async fetchPage(query, page, signal) -> { items: NormalizedItem[], hasMore: boolean }
```

- `page` starts at 1 and grows per batch.
- Must throw on network/HTTP/parse failure; the orchestrator catches it.
- Must honour `signal` (abort on new query/close).
- `hasMore: false` means the source is exhausted for this query.

## Batch orchestrator

```text
startUniSearch(query):
  resetUi(); abort prev; seq++
  state = { query, intent, rounds: 0, pool: [], shownKeys, artists, exhausted: false }
  await loadNextUniBatch()

loadNextUniBatch():
  if loading || exhausted: return
  loading = true; rounds = 0
  results = await Promise.allSettled(sources.map((s) => s.fetchPage(query, page, signal)))
  mark each source ok/failed/exhausted; update pool/artists
  if stale seq: return
  ranked = rankResults({ query, intent, items: pool.filter(not shown), artists, limit: 30 })
  if ranked.items empty:
     if any source succeeded and not exhausted -> fetch one more round
     else if any source failed -> error = true (retry visible)
     else -> exhausted = true (end marker)
  else: append ranked.items, mark shown, update counts, error = false
  loading = false; update sentinel visibility
```

## Ranking contract (search-ranking.js)

Input `{ query, intent?, items, artists?, limit? }` → `{ intent, items: RankedItem[], artistGroups }`.

- Artist/band query: an exact artist group is inserted first as a card, then tracks.
- Track query: exact title matches first, then title-prefix, then same artist, then related.
- Tiers: `exact` (950+), `near` (700–949), `related` (400–699), `other` (<400).
- Stable sort by score, then by source order.

## UI contract

- Batch size 30; scrolling to the sentinel loads the next batch.
- Counts: «Найдено: N · не ответили: M».
- All sources failed → error block with retry button; retry re-runs the batch.
- Exhausted → end marker, no further fetch.
- New query or closing the screen aborts in-flight requests and clears the error.
