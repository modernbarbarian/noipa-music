# Data Model: Home favorite track and Second Chance

## Persisted state

### ListeningStats

```json
{
  "track-1": {
    "playCount": 2,
    "listenMs": 184000,
    "lastPlayedAt": 1798200000000,
    "lastReviewedAt": 1798100000000
  }
}
```

Stored as JSON in localStorage key `noipa.listeningStats.v1`.

| Field | Type | Rules |
|-------|------|-------|
| key | string (track ID) | non-empty, length capped by sanitizer (1..512) |
| `playCount` | integer ≥ 0 | finite, floored, capped at 1,000,000; incremented by one per meaningful listen |
| `listenMs` | integer ≥ 0 | finite, rounded, capped for JS safe values; accumulated real playback in ms |
| `lastPlayedAt` | integer ≥ 0 | Unix ms timestamp; 0 when unknown |
| `lastReviewedAt` | integer ≥ 0 | Unix ms timestamp set by Second Chance keep decision; 0 when unknown |

Malformed JSON or unknown fields are ignored; a corrupt entry is dropped and a corrupt document becomes `{}`.

### Track (existing library record, relevant fields)

| Field | Usage |
|-------|-------|
| `id` | Join key for listening stats and action callbacks |
| `title`, `artist`, `name` | Card and overlay labels |
| `duration` | Threshold calculation and progress display |
| `image`, palette/art fields | Artwork via existing `applyArt` |
| `addedAt` | Library order tie-break fallback |

Stats are pruned whenever the library is loaded or a track/whole library is deleted. Removing a track invokes plucking its stats key + persist.

## In-memory state

### ListenSession

| Field | Description |
|-------|-------------|
| `libraryPlaybackTrackId` (app-level) | ID of the local track currently attached to the audio element; null for remote playback |
| `trackId` | Active session track ID |
| `lastPosition` | Last audio time observed, seconds |
| `lastWallAt` | Wall-clock time of the last position sample, used to reject implausible timeupdate jumps |
| `playedMs` | Actual playback accumulated this session |
| `pendingMs` | Playback accumulated since last stats flush |
| `counted` | Whether the meaningful-listen play has been awarded in this session |
| `lastFlushAt` | Timestamp of last persistence flush |

Transitions:
- Play event + local id → start session if none / different / finished; preserve session on resume.
- timeupdate → add positive bounded delta to playedMs and pendingMs; if threshold crossed and not counted, award a play and flush; periodic flush when pending elapsed exceeds 5s.
- seeking event / invalid source change → rebase `lastPosition`, no credit.
- pause → flush pending, keep session for resume.
- ended → if not counted, count completion; flush; reset session; existing repeat/next logic then starts a new session.
- switch track via `playById`, `playUniTrack`, `resetPlayback`, or deletion of current track → flush (without forced play unless natural end), reset session and id.

### SecondChanceSession

| Field | Description |
|-------|-------------|
| `queue` | Remaining ordered library track IDs, with the current candidate at index 0 |
| `total` | Original queue size at open; current progress is derived from the remaining queue length |
| `currentId` | Current track id or null when done/closed |
| `keptCount`, `deletedCount` | Decision counters for completion |
| `busy` | True while deletion is committing |
| `closed` | Prevents stale async callbacks from advancing after close; checked together with session identity |
| gesture fields (`pointerId`, `startX`, `startY`, `dx`, `horizontal`) | Active pointer-drag state |

Transitions:
- Open (library non-empty) → compute ordered queue, clear counters, show overlay, push native back, focus overlay, show current and auto-play.
- Drag move → transform card, update decision-stamp intensities; no data mutation.
- Release beyond threshold → busy, fly-out; commit:
  - Keep: `markReviewed(id, now)`, persist, `keptCount++`, advance.
  - Delete: `await removeTrack(id, { skipConfirm: true })`; on success remove stats, `deletedCount++`, remove id from queue/advance; on failure show toast, snap back, remain.
- Advance → show next candidate and auto-play, or show completion view.
- Close (Escape, button, native back, Done) → cancel timers/gesture, hide overlay, remove body class/back entry, restore normal queue around current id if still exists, restore focus. If delete already committed, queue is already updated.

## Derived views

- **Favorite selection**: from current `state.tracks` and stats; only `playCount > 0`; max by `(playCount, listenMs, lastPlayedAt)` with stable tie-break by library order.
- **Second Chance queue**: current library tracks sorted by `(playCount asc, listenMs asc, lastReviewedAt asc, lastPlayedAt asc)` stable to library order.
- **Display context**: "Ещё не слушали" when no play/listen; "Почти не слушали" when `playCount === 0` but `listenMs > 0`; otherwise "Прослушиваний: N" (localized plural/English fallback).
