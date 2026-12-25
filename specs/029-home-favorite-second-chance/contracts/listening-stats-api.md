# Module & Integration Contract: listening-stats

`listening-stats.js` is a UMD module matching `recommendations.js`: it sets `globalThis.NoipaListeningStats` in browsers and `module.exports` in Node. It has no DOM or network dependencies.

## Constants

```js
const STORAGE_KEY = 'noipa.listeningStats.v1';
const DEFAULT_SWIPE_THRESHOLD = 80;
const MAX_LISTEN_SECONDS = 30;
const FLUSH_INTERVAL_MS = 5000;
```

## Pure API

```js
normalizeStats(raw) -> statsObject
readStats(storage) -> statsObject
writeStats(storage, stats) -> boolean
pruneStats(stats, trackIds) -> statsObject
applyListening(stats, trackId, { listenedMs, countPlay, at }) -> newStats
markReviewed(stats, trackId, at) -> newStats
removeTrackStats(stats, trackId) -> newStats
getListenThresholdMs(durationSeconds) -> number  // 1s..30s
getFavoriteTrack(tracks, stats) -> track | null
rankSecondChance(tracks, stats) -> track[]
resolveSwipe(deltaX, threshold) -> 'keep' | 'delete' | null
```

### Semantics

- `normalizeStats` / `readStats` never throw; invalid storage parser failures return `{}`. Values are finite, non-negative integers; missing fields default to 0.
- `writeStats` serializes normalized input; returns false on storage errors (quota/disabled) without throwing.
- `applyListening` returns a new object (does not mutate input). `listenedMs` adds to `listenMs`; `countPlay` adds exactly 1 to `playCount`; both update `lastPlayedAt` to `at` when a positive change occurs. Zero/negative/non-finite changes return normalized clone unchanged.
- `markReviewed` sets `lastReviewedAt = max(0, integer at)` and returns a new object. `removeTrackStats` deletes the key and returns a new object.
- `getListenThresholdMs(durationSeconds)` returns `min(30_000, max(1_000, duration*500))` for positive durations, else `30_000`. A natural `ended` event always awards a play regardless.
- `getFavoriteTrack` only considers tracks with `playCount > 0`; comparison order is playCount desc, listenMs desc, lastPlayedAt desc, then original tracks array order (stable).
- `rankSecondChance` returns all provided tracks sorted by playCount asc, listenMs asc, lastReviewedAt asc, lastPlayedAt asc, then original array order (stable). It does not mutate input array.
- `resolveSwipe(deltaX, threshold=80)` returns `'keep'` if deltaX >= positive threshold, `'delete'` if deltaX <= -positive threshold, else `null`.

## App integration points

- `<script defer src="./listening-stats.js"></script>` must appear before `app.js` in `index.html`.
- `window.NoipaListeningStats` initializes listening stats from localStorage before first library render; module absence degrades gracefully (feature hidden or no-op).
- Local playback identity set in `prepareTrack`/`playById` and restored track path; cleared in `playUniTrack`, `resetPlayback`, and remote/direct audio paths.
- `removeTrack(id, { skipConfirm = false } = {})` returns truthy on success / falsy on cancellation or failure; removes stats and refreshes Home. Existing callers without options keep confirmation.
- `clearMediaLibrary` and conversion cleanup paths prune remaining stats.
- `window.pushNativeBack('second-chance', closeSecondChance)` / `window.removeNativeBack('second-chance')`; Escape handling must not double-close.
- `sw.js` precache list adds `./listening-stats.js` and cache version bumps.
