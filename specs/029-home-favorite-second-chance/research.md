# Research Decisions: Home favorite and Second Chance

## Decision 1 — What counts as a listen

**Decision**: Accumulate actual local-library playback time in milliseconds. A track gains one play when accumulated playback in a session reaches `min(30s, max(duration/2, 1s))` or when it reaches natural end; a short pause does not count. Only one play is awarded per play session (from play/resume until track end or track switch).

**Rationale**: Matches the spec assumption and prevents tapping play/pause repeatedly from inflating counts. Natural end counts even for very short tracks.

**Alternatives considered**: Counting every `play` event (inflates on toggle); fixed 30s only (unfair to short tracks); counting after 5s (too easy to game/heavy accidental credit).

## Decision 2 — Local playback identity vs remote playback

**Decision**: Track a separate `libraryPlaybackTrackId` set only when a local library track is prepared (`playById`, restored saved track) and cleared by `playUniTrack`, `resetPlayback`, and direct remote playback paths. Listening credit requires this id plus an active non-seeking playback session.

**Rationale**: `playUniTrack` sets `audio.src` directly without changing `state.currentId`; relying on `state.currentId` would credit the wrong library track while a HitmoX recommendation preview plays.

**Alternatives considered**: Guard on `state.currentId` and `audio.src === objectURL` (fails for remote-source saved tracks); listen to all audio and filter later (no reliable track identity).

## Decision 3 — Persisted statistics shape

**Decision**: Store JSON under `localStorage` key `noipa.listeningStats.v1` as a map: `{ [trackId]: { playCount, listenMs, lastPlayedAt, lastReviewedAt } }`. Sanitize on every read; ignore unknown ids and clamp non-finite/negative values. Prune tracks absent from the library when loading library or deleting.

**Rationale**: localStorage is synchronous for tiny metadata and already used for lightweight preferences; blobs remain in IndexedDB. The sanitizer keeps malformed or legacy data harmless without cropping legitimate stats.

**Alternatives considered**: IndexedDB extra object store (`DB_VERSION` bump risks migration complexity and unnecessary for small data); storing on each track record in IndexedDB (mixes library metadata with frequent ephemeral playback updates and bloats `put` writes).

## Decision 4 — Favorite and queue rankings

**Decision**:
- Favorite: eligible tracks have `playCount > 0`, ordered by `playCount` desc, `listenMs` desc, `lastPlayedAt` desc, then stable ID. If none eligible, Home shows an undetermined favorite card with "Открыть медиатеку".
- Second Chance: all library tracks ordered by `playCount` asc, `listenMs` asc, `lastReviewedAt` asc, then `lastPlayedAt` asc, then original library order / ID.

**Rationale**: Counts are intuitive to users; listening time is a fair tie-break; review timestamp rotates tracks that were kept or skipped without enough playback so the queue does not repeat the same first item immediately. Reviewing does not falsely count as a play.

**Alternatives considered**: Sorting by a composite score (harder to explain, can surface heavily listened tracks); random order (violates "наименьшим прослушиванием"); skipping tracks with zero stats (they are exactly the least-listened candidates).

## Decision 5 — Swipe interaction

**Decision**: Custom pointer-event drag on the card with `touch-action: none`. Track pointer capture, delta X/Y and horizontal intent; ignore vertical-dominant movement and let buttons remain outside the draggable card. Decision threshold is adaptive: `clamp(cardWidth * 0.26, 76px, 112px)` and a quick-release velocity/horizontal bias check. Decision stamps (Keep/Delete) fade in proportional to distance. Under threshold → transitioned snap-back. Past threshold → fly-out animation (0 ms with reduced-motion) then commit.

**Rationale**: Pointer events unify touch/mouse; explicit horizontal intent avoids accidental decisions while scrolling; adaptive threshold works on 390px iPhone and desktop. Buttons and arrow keys provide accessible paths.

**Alternatives considered**: Touch-only events (no mouse/pen support); CSS transforms with no pointer capture (drag lost outside card); browser swipe-back edge (conflicts with PWA history/navigation).

## Decision 6 — Overlay architecture and native back

**Decision**: Static `<section id="secondChance">` full-screen overlay outside tabs, `z-index` above Now Playing, hidden by default. Use existing `pushNativeBack('second-chance', ...)`, remove on close, lock body with `sc-open` class extended to hide chrome/overflow like `np-open`. Escape closes when not busy; ArrowLeft/Right trigger decisions; focus moves to overlay close/heading and returns to opener on close. Restore `buildQueue(currentId)` when closing so normal next/prev resume.

**Rationale**: Leverages existing back stack and PWA history behavior; doesn't fight Now Playing or native `<dialog>` top-layer quirks in standalone iOS. Queue restore is essential because the overlay temporarily sets a one-item queue.

**Alternatives considered**: Reusing Now Playing overlay (couples two different gestures and close semantics); `<dialog>` (top-layer interactions/animations less predictable with PWA safe areas and existing z-index system).

## Decision 7 — Persistence cadence and deletion behavior

**Decision**: During active playback, accumulate a pending millisecond delta in memory; flush to localStorage at most every 5 seconds, immediately when a meaningful play is first awarded, on pause/ended/track switch/pagehide/visibility hidden. Seeking events rebase `lastPosition` so skipped audio is never credited; deltas over a small guard are ignored. Left swipe deletes immediately via `removeTrack(id, { skipConfirm: true })`; if deletion fails, show toast and keep the card. Stats entry is removed after deletion; favorite and queue refresh.

**Rationale**: Frequent localStorage writes are avoided without losing much data on abrupt closure; local deletion is a deliberate swipe action and extra confirm would break the Tinder flow.

**Alternatives considered**: Write every timeupdate (unnecessary writes); only write on end (loses stats on app kill); undo/trash queue (not requested, adds complexity and unclear delete semantics).
