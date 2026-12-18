# Data Model: Fix Universal Search Playback and Downloads

## Archive metadata cache entry

| Field | Type | Description |
|---|---|---|
| identifier | string | Internet Archive item identifier |
| expiresAt | number | `Date.now() + 30 min` so transient failures are not cached forever |
| file | object \| null | Chosen public audio file `{ name, format, bitrate, size, duration }` or null |

Only successful metadata lookups are cached. Metadata fetch is bounded to a small concurrency (6) per search page to avoid rate limits.

## Archive file selection

A file is eligible when:

- `name` is non-empty and does not start with `__` (Archive internals) and is not `private`;
- extension is `.mp3`, `.ogg`, `.oga`, `.opus`, `.flac` or `.m4a`;
- format or extension indicates audio.

Selection order:

1. MP3 files (prefer non-`VBR`? bitrate numeric higher first, then size);
2. other playable audio formats if no MP3 exists;
3. none → item omitted from results.

URL: `https://archive.org/download/<encoded identifier>/<name segments encoded, '/' preserved>`.

`qualityKbps` uses parsed `bitrate` when numeric, else 192. `size` uses file size when numeric.

## Fallback track

When a HitmoX track is requested and its own host is unreachable:

1. Build a query from `artist title` (fallback to `title`).
2. Query working sources in parallel: Hitmo (worker `source=hitmo`) and Zaycev search.
3. Normalize candidate title/artist using existing `normalizeUniKey`/lowercase normalization.
4. Accept a candidate when normalized titles are equal (or title contains the requested normalized title when requested title length ≥ 5) and artists match or one artist is empty.
5. Resolve the accepted candidate through the normal `fetchUniAudioUrl` path with a recursion guard.
6. If none, return null so the UI reports unavailable.

## Search result fields used by playback/download

Unchanged: `id`, `source`, `sourceName`, `title`, `artist`, `duration`, `qualityKbps`, `downloadUrl`/`playUrl` (Hitmo-like), `zaycevTrackId`, `image`/`thumbnail`, `hitmoTrackId`.
