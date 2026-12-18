# Contract: Client Audio Resolution

## Internet Archive search adapter

Input: query, page, AbortSignal. Output: `{ items, hasMore }`.

Each item MUST have:

- `downloadUrl`: real `https://archive.org/download/<id>/<actual public audio filename>`; never synthesized `_v2.mp3` unless that is the actual file name.
- `qualityKbps`: parsed bitrate or 192 default.
- `size`: actual file size when available.

Items with no eligible public audio file are omitted. Metadata lookup failures omit only that row. AbortSignal aborts the adapter and propagates `AbortError`.

## Audio URL resolution

`fetchUniAudioUrl(track, signal, prefer)`:

1. Hitmo: return Worker `/hitmo-download?url=<track.playUrl|downloadUrl>`.
2. HitmoX: attempt equivalent-track fallback (Hitmo and Zaycev search, normalized title/artist match). If found, resolve that track normally (no recursive HitmoX loops). If fallback cannot find a candidate, return a Worker URL for the original HitmoX audio only when explicitly testing original host? Otherwise return null so UI shows unavailable. Implementation returns null if fallback query found no acceptable match, avoiding a guaranteed 502 hang.
3. Zaycev: existing `fetchZaycevDownloadUrl`.
4. Direct sources (Archive/Openverse): validate HEAD or return `track.downloadUrl`.

## Playback and download states

- Playback failure displays localized error and closes nothing incorrectly; no library write on play.
- Download failure re-enables button, clears active download map, shows localized error, deletes partial records if inserted.
- Download success validates non-empty blob, content type and MP3 signature for Hitmo-like sources before saving.
