# Data Model: Fix Universal Search

## Search Source State

| Field | Type | Notes |
|---|---|---|
| `key` | string | `youtube`, `hitmo`, `archive`, `openverse`, `bandcamp`, `zaycev` |
| `label` | string | source label shown on cards |
| `status` | `idle \| ok \| failed \| exhausted` | updated after each batch |
| `error` | string \| null | last failure reason (for the neutral "skipped" note) |
| `timeoutMs` | number | per-adapter, 6000 for HTML, 8000 for JSON |

Validation: an adapter that exceeds its timeout transitions to `failed` for that batch; `exhausted` is set when `hasMore === false`.

## Normalized Item

| Field | Type | Notes |
|---|---|---|
| `id` | string | unique per source |
| `sourceName` | string | `YouTube`, `Hitmo`, `HitmoX`, `Internet Archive`, `Openverse`, `Zaycev` |
| `title` | string | non-empty |
| `artist` | string | empty allowed |
| `duration` | number | seconds, 0 if unknown |
| `image` | string | optional |
| `playUrl` | string | optional |
| `downloadUrl` | string | optional |
| `sourceUrl` | string | optional |
| `qualityKbps` | number | optional |

Validation: item is dropped when `title` is empty; duplicates removed by `source::id` then by normalized title+artist.

## Artist Group

| Field | Type | Notes |
|---|---|---|
| `key` | string | normalized artist name |
| `name` | string | display name |
| `image` | string | optional |
| `urls` | object | artist page per source |
| `items` | Normalized Item[] | at least 2, or 1 when the normalized name equals the query exactly |

## Search Session

| Field | Type | Notes |
|---|---|---|
| `query` | string | trimmed |
| `intent` | `artist \| track` | from `detectIntent` + verified groups |
| `rounds` | number | reset at the start of every batch |
| `batchesLoaded` | number | for debug |
| `sources` | map key → Search Source State | |
| `pool` | Normalized Item[] | accumulated |
| `shownKeys` | Set | de-duplication across batches |
| `artists` | map key → Artist Group | |
| `exhausted` | boolean | true when every source returns `hasMore: false` |
| `loading` | boolean | |
| `error` | boolean | true only when a batch ends with zero items and zero success |
| `seq` | number | increments on reset/query change; stale responses are dropped |

## State Transitions

```
idle --search--> loading --batch ok--> rendered (loading=false)
loading --all failed & 0 items--> error(retry visible)
loading --sentinel--> loading(next batch)
rendered --scroll to end--> loading(next batch) --exhausted--> end marker
rendered --new query / close--> idle (abort in-flight, seq++)
```
