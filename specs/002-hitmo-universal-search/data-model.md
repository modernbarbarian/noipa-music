# Data Model: Hitmo Universal Search

## HitmoSearchResponse (Worker internal)

```text
query: string (trimmed, non-empty)
items: HitmoItem[]
paginationInfo: optional
seoVars: optional
```

## HitmoItem (source response, conservative)

```text
id / fileId: integer|string
title: string
artist: string
version: string optional
duration: number seconds optional
bitrate: number kbps optional
size: number bytes optional
play: URL optional
download: URL optional
imageInfo.imageUrl: URL|null optional
imageInfo.color: string optional
artistSlug: string optional
artistCollection: unknown optional
trackProvider: array optional
foreign: boolean optional
```

No secrets, cookies, tokens, or session data. No assumption `imageInfo.imageUrl` non-null. No assumption `version`, artist links, artist image, or `artistCollection` shape. No assumption `download` and `play` share format other than Hitmo exposes MP3.

## UnifiedTrack (app + Worker output)

```text
id: string                    # `hitmo-<fileId>`
source: 'Hitmo'
sourceName: 'Hitmo'
sourceId: string              # Hitmo fileId
hitmoTrackId: number|string
title: string
artist: string                # Hitmo artist or 'Hitmo'
version: string optional
duration: number seconds      # `duration`, `durationSeconds`, or 0
qualityKbps: number           # Hitmo `bitrate`, or 0
bitrate: number optional      # Hitmo `bitrate`
size: number bytes optional   # Hitmo `size`
image: string optional        # `imageInfo.imageUrl` or ''
thumbnail: string optional    # same
downloadUrl: string optional  # prefer `download`, fall back `play`
playUrl: string optional      # prefer `play`, fall back `download`
sourceUrl: string optional    # Hitmo `download` / `play`, or source page
downloadAvailable: boolean
artistSlug: string optional
artistUrl: string optional    # only if verified; not required
```

Validation:
- `title` non-empty to render; `id/fileId` valid; `artist` optional.
- `downloadUrl` / `playUrl` only `https`, Hitmo-allowed audio URLs for Worker output; frontend still validates Worker URL, not arbitrary direct Hitmo URL.
- `qualityKbps` numeric `bitrate`, not bytes/s.
- `duration` seconds, not milliseconds.
- `size` bytes, not string human-readable.
- `image` / `thumbnail` null → `''`.
- Duplicate key `normalizeUniKey(artist,title)`; `Hitmo` results have priority and replace non-Hitmo duplicates; among remaining results best `qualityKbps`; equal quality keeps first except existing `Zaycev` tie rule. Output has no global 30-track truncation. `Hitmo` results sort first, then remaining results; ordering inside groups uses `qualityKbps`, with stable insertion order for ties.
- `sourceName='Hitmo'` set by Universal Search; `uniSource='Hitmo'` on persisted tracks.

## LocalTrack (IndexedDB `STORE_TRACKS`) added by `Скачать`

```text
id: string                    # `hitmo-dl-<id>` for Hitmo; `uni-dl-<id>` otherwise
name: string                  # safe `Artist - Title.mp3`
title: string
artist: string
size: number                  # actual blob.size, not Hitmo advertised `size`
type: 'audio/mpeg'
duration: number              # Hitmo `duration`, if known; actual audio duration may update from player
addedAt: number               # Date.now()
uni: true
uniSource: 'Hitmo'            # or other Universal Search source
uniSourceId: string
source: 'Hitmo'               # optional explicit source; existing app uses `uniSource`
sourceName: 'Hitmo'           # optional
sourceUrl: string             # Hitmo `download` / `play` URL
image: string optional
qualityKbps: number optional
bitrate: number optional
version: string optional
hitmoTrackId: number|string optional
```

Relationships:
- `STORE_TRACKS` record `id` keys metadata.
- `STORE_BLOBS` key `id` contains non-empty MP3 `Blob`.
- `state.tracks` mirrors `STORE_TRACKS`.
- `state.queue` includes `id`, unique; render `renderLibrary`.
- `renderPlayer(record)` can show title/artist/image; `applyArt`.
- `prepareTrack(id)` checks `STORE_BLOBS` first; downloaded track plays offline.
- `renderTrackItem` uses `title`, `name`, `artist`, `duration`, `image`, `size`.
- Local record `source='Hitmo'` does not imply network required.

State transitions:
1. **Search:** query trimmed → Worker returns `UnifiedTrack` → `unifiedSearch` dedupes → `renderUniTracks`.
2. **Listen:** `playUniTrack(track)` → `fetchUniAudioUrl(track,null,'play')` → `audio.src=...` → `audio.play()`. No `STORE_BLOBS` requirement. On error `setUniState('Не удалось загрузить трек','error')`.
3. **Download:** `downloadUniTrack(track)` → `UNI_STATE.activeDownloads.set` → `fetchUniAudioUrl(...,'download')` → `fetch` → `Blob` checks → `saveDownloadedFile` + IndexedDB `STORE_TRACKS` + `STORE_BLOBS` + `state.queue` + `renderLibrary`. On any required failure no new `STORE_TRACKS` / `STORE_BLOBS`. Finally clear `UNI_STATE.activeDownloads` / `abortControllers`. `AbortError` quietly returns.
4. **Reload/offline:** `loadLibrary` reads `STORE_TRACKS`; `prepareTrack(id)` reads `STORE_BLOBS`; local audio plays without internet.
5. **Remove:** existing `removeTrack(id)` can remove `STORE_TRACKS` + `STORE_BLOBS`; not changed.
6. **Clear:** existing `clearLibrary` clears both stores; not changed.

## Contract boundary

- Worker `/hitmo-search?q=...` returns `{ tracks: UnifiedTrack[] }`, not raw Hitmo Flight. CORS `*`; GET; OPTIONS; JSON; `Cache-Control: no-store` or short `max-age`. Bad `q` → `{tracks:[]}` or `{error}` + `400`; source failure → `{tracks:[], error}` / `502`, never hangs. Universal Search converts failure to `[]`.
- Worker `/hitmo-download?url=...` returns audio stream, `Content-Type`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `ETag`, `Last-Modified`, `Content-Disposition`, CORS; `Range` forwarded; status `200`, `206`, `416`, `4xx`, `502`; error JSON no audio. `OPTIONS` returns `204`. No `Content-Length` fake. No `Cookie`, `Authorization`, `Next-Action` forwarding from client. 
- `/hitmo-download` does not accept `Content-Type`, `Referer`, `Origin`, arbitrary `Range` malformed injection beyond forwarding a `Range` header; URL validation rejects `javascript:`, `data:`, `file:`, `http:`, username/password, non-Hitmo hosts, non-`.mp3`, `music.hitmo.net`, `s1.hitmo.net`, `d1.evil...`. 
- `Content-Type` accepted: `audio/mpeg`, `audio/mp3`, `audio/*`, `application/octet-stream` if MP3 validation in app; `video/*` rejected. For `Скачать`, app checks actual MP3 signature. 
- Filename `safeMp3Name(artist,title)` sanitizes `\ / : * ? " < > |`, control chars, `.mp3`, reserved Windows names, trim, collision not handled. Or `safeMp3Name`. 
- Download source `audio/mpeg`. No conversion. No empty `Blob`. No `Content-Type='video/...'`. No DRM. No track insertion if `hasMp3BlobSignature` false.
- Hitmo `size` advertised can differ; `LocalTrack.size=blob.size`. Hitmo `bitrate` quality used only ranking / display. `formatSize` displays `LocalTrack.size` or `track.size`.
- No `YouTube` in `UNI_SOURCES`. `searchYouTubeUnified` removed. `YouTube` library records not migrated/deleted. 
- `Fetch` timeouts: `fetchWithTimeout` app; Worker `AbortController`; `abortControllers` per track `key=track.id`. `UNI_STATE.activeDownloads` key `track.id`, set before async, delete in `finally`.
- Per-source `UNI_SOURCES` `Hitmo` `qualityKbps` default perhaps `128`; actual `qualityKbps` overrides.
- `Cache` `music-player-v31` → `music-player-v34`; assets `/`, `index.html`, `app.js`, `styles.css`, `sw.js` etc cache invalidation.
