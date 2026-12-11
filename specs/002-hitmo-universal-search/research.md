# Research: Hitmo Universal Search

## Decision: Add Hitmo through existing Universal Search

- **Decision:** Register `{ name: 'Hitmo', search: searchHitmo, qualityKbps: ... }` in `UNI_SOURCES`, returning normalized tracks matching existing Universal Search shape.
- **Rationale:** `unifiedSearch` already handles `Promise.all`, per-source isolation, deduplication by `normalizeUniKey`, best `qualityKbps`, rendering, listen, download, local library. Reuse reduces risk.
- **Alternatives considered:** Direct browser fetch to Hitmo; native `<a download>`; replace YouTube source; separate Hitmo page. Rejected due CORS, in-app library requirement, minimal scope, user choice `Download + Listen`, `Add to in-app library`, `remove searchYouTubeUnified`.

## Decision: Cloudflare Worker proxy instead of direct CORS

- **Decision:** Add `GET /hitmo-search?q=<query>` → `{ tracks: [...] }` and `GET /hitmo-download?url=<encoded Hitmo MP3 URL>` streaming response. Reuse existing `https://noipa-audio-proxy.tuktarev99danil.workers.dev`; no open proxy.
- **Rationale:** Live testing from `http://localhost:8080` showed Hitmo server-action `POST /search/test` fails CORS preflight; direct `fetch(download).blob()` fails; existing `/proxy-audio` fails; native `<a download>` can download but cannot satisfy in-app offline library. Cloudflare Worker is already deployed infrastructure.
- **Alternatives considered:** Browser direct `<audio>` only for listen + native download; `/proxy-audio`; `HEAD` checks; YouTube proxy headers; conversion. Rejected due requirements and `Content-Disposition` / `Content-Type` / `Range` needs. Native download alone not enough.

## Decision: Hitmo GET search + translation proxy fallback

- **Decision:** `GET https://music.hitmo.net/search/<query.trim().toLowerCase()>`; if that fails, try Yandex Turbo `https://translated.turbopages.org/proxy_u/ru-en.en/https/music.hitmo.net/search/<encoded>`, then Google Translate `https://music-hitmo-net.translate.goog/search/<encoded>?_x_tr_sl=ru&_x_tr_tl=en&_x_tr_hl=en`. Parse all `self.__next_f.push([1,"..."])` chunks from HTML, concatenate, find `"list":[`, and balanced-bracket parse the track array.
- **Rationale:** Local direct GET returns 200; Cloudflare egress receives 403 from Hitmo. Google Translate proxy initially returned 200 but then 429 (`403/429`); Yandex Turbo returns 200 and produces 10 normalized tracks from the deployed Worker. The page contains Next.js Flight data with `{ category, items, seoVars, paginationInfo }`; no `Next-Action` id or POST body is needed. Query can contain Unicode / spaces / punctuation; use `encodeURIComponent` for URL path.
- **Alternatives considered:** `POST /search/<query>` server action with `Next-Action` (verified locally, 403 from Cloudflare; action id changes per build); direct HTML scraping without proxy (403 from Cloudflare); official public API (none confirmed); reverse-engineering CDN paths (brittle, no secrets).

## Decision: Normalize Hitmo tracks conservatively

- **Decision:** Map only `id` / `fileId`, `title`, `artist`, `version`, `duration`, `bitrate`, `size`, `play`, `download`, `imageInfo.imageUrl`, `artistSlug`, `artistCollection` when present. `id = hitmo-<fileId>`; `source='Hitmo'`; `sourceName='Hitmo'`; `sourceId=String(fileId)`; `hitmoTrackId=fileId`; `title`; `artist || 'Hitmo'`; `durationSeconds=Number(duration)||0`; `qualityKbps=Number(bitrate)||0`; `size=Number(size)||0`; `version`; `image=thumbnail=imageInfo?.imageUrl || ''`; `downloadUrl=download || play || ''`; `playUrl=play || download || ''`; `downloadAvailable=Boolean(download || play)`. Prefer `download` for `Скачать`, `play` for `Слушать`. Filter items without title / id / any playable or downloadable URL? Keep search-only tracks if Hitmo exposes metadata, but listen/download then reports clear error. Better filter results only when `title` and `id`; listen/download checks URL.
- **Rationale:** Sample query `test`, `fileId=id=6188179`, `title='Test'`, `artist='Test'`, `version=''`, `duration=290`, `bitrate=128`, `size=4639872`, `imageInfo.color='#ffffff'`, `imageInfo.imageUrl=null`, `play`, `download`, `artistSlug`, `artistCollection=null`. Other `bitrate` values include `320`, `152`, `160`. `imageUrl` can be `null`. `version`, artist image, artist links optional. `artistCollection` shape not assumed. 
- **Alternatives considered:** Use `id` only; hardcode `p1.hitmo.net`; assume `d1`; assume bitrate in bps; assume artwork. Avoid.

## Verified sample `test` result

```json
{
  "id": 6188179,
  "artist": "Test",
  "title": "Test",
  "version": "",
  "duration": 290,
  "bitrate": 128,
  "size": 4639872,
  "play": "https://p1.hitmo.net/L3QvMzU5MjQxNy90cmFjay5tcDM=.mp3",
  "download": "https://d1.hitmo.net/L3QvMzU5MjQxNy9UZXN0IC0gVGVzdCAoaGl0bW8ubmV0KS5tcDM=.mp3",
  "artistSlug": "test",
  "fileId": 6188179,
  "imageInfo": { "color": "#ffffff", "imageUrl": null }
}
```

- `download` `Content-Type=audio/mpeg`, `Content-Disposition=attachment; filename="Test - Test (hitmo.net).mp3"`, `Content-Length=4639872`, `Accept-Ranges=bytes`, `ETag`, `Last-Modified`.
- `download` `Range: bytes=0-99` → `206`, `Content-Range=bytes 0-99/4639872`, `Content-Length=100`. First bytes are an MP3 frame `ff fa 94 60`, accepted by existing `hasMp3Signature`.
- `play` also supports `Range`; `Content-Disposition=attachment; filename="track.mp3"`. 
- Source URL base `https://music.hitmo.net/`; Hitmo page title `Hitmo.mp3 - Mp3 Музыка Бесплатно`. No secrets.
- Sample `imageUrl` for other query `test` result `https://s1.hitmo.net/collection/000/005/991/324083_large.jpg` when non-null; honor exactly.

## Decision: `/hitmo-download` URL allowlist

- **Decision:** Accept only `https:` Hitmo audio URLs whose hostname is `p1.hitmo.net`, `d1.hitmo.net`, `p2.hitmo.net`, `d2.hitmo.net`, or regex `^[pd]\d+\.hitmo\.net$`, and pathname ends in `.mp3`. Reject credentials, non-HTTPS, other hosts, non-MP3 paths, `music.hitmo.net`, `s1.hitmo.net`, arbitrary URLs. Validate `Content-Type` not `video/*`; expect audio / MP3; don't trust client. Forward `Range`, `If-Range`, `If-None-Match`, `If-Modified-Since` when present. `credentials` omitted.
- **Rationale:** Requirement says narrowly scoped allowlist; no open proxy; Hitmo uses `p1` + `d1` sample. No need arbitrary Hitmo page scraping. Hitmo exposes `.mp3`. 
- **Alternatives considered:** `*.hitmo.net`; `music.hitmo.net`; arbitrary CDN; `Content-Type` only check. Rejected to minimize attack surface.

## Decision: Stream audio + preserve headers

- **Decision:** `/hitmo-download` returns `new Response(upstream.body, { status: upstream.status, headers })`. Copy `Content-Type`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `ETag`, `Last-Modified`, `Content-Disposition`, `Cache-Control`. Add `Access-Control-Allow-Origin:*`, `Access-Control-Allow-Methods: GET, HEAD, OPTIONS`, `Access-Control-Allow-Headers: Content-Type, Range`, `Access-Control-Expose-Headers`, `Content-Type=audio/mpeg`, `Content-Disposition`. Support `OPTIONS`; support `GET`; optionally `HEAD`. Support `Range`, `206`, `416`; no hardcoded `Content-Length`. Require `Content-Type` not `video/*`. Failure JSON has CORS. 
- **Rationale:** Full audio download uses `response.blob()`, but Hitmo tracks can need range requests for `Слушать`. Buffered `arrayBuffer` existing `/proxy-audio` is insufficient. `Content-Disposition` helps `Скачать` share sheet; not relied on for in-app library.
- **Alternatives considered:** Buffer entire file; force `Range: bytes=0-`; strip ranges; overwrite `Content-Length`; convert to Blob in Worker. Rejected.

## Decision: Download + local library insertion

- **Decision:** `downloadUniTrack` checks `UNI_STATE.activeDownloads`, `.set(key, abort)`, obtains `fetchUniAudioUrl(track, abort.signal, 'download')`, `fetch` with `credentials:'omit'`, `signal`, checks `res.ok`, `Content-Type` not video, blob non-empty, `hasMp3BlobSignature`. `downloadName` uses `safeMp3Name(artist,title)` if available, else current safe pattern + `.mp3`; strip duplicate `.mp3`. `saveDownloadedFile(blob, downloadName, 'uni')`. Record `id=hitmo-dl-<...>` if Hitmo else `uni-dl-<...>`; `name`, `title`, `artist`, `size`, `type='audio/mpeg'`, `duration`, `addedAt`, `uni=true`, `uniSource='Hitmo'`, `uniSourceId`, `source='Hitmo'` / `sourceName='Hitmo'`, `image`, `sourceUrl`, `qualityKbps`, `bitrate`, `version`, `hitmoTrackId` when Hitmo. Store `db.put(STORE_TRACKS, record)` + `db.put(STORE_BLOBS, blob, id)`, queue `id`, `renderLibrary`. `UNI_STATE.activeDownloads.delete`, `abortControllers.delete`.
- **Rationale:** Existing `downloadUniTrack` already intended `Скачать` + library. `prepareTrack` prefers local `STORE_BLOBS`. `safeMp3Name` sanitizes special chars. No broken record on failed audio/signature. `saveDownloadedFile` preserves existing device saving + iOS share. 
- **Failure cleanup:** If `db.put(STORE_TRACKS)` succeeds but `db.put(STORE_BLOBS)` fails, remove `STORE_TRACKS` record created in this call (and any blob created in this call) to avoid broken library; `saveDownloadedFile` may already trigger file download, but library record is not left. If track record exists? IDs unique `Date.now` + random. If blob exists? cleanup only created ID. 
- **Validation:** Non-empty `Blob`, `Content-Type` `audio/mpeg` or empty/`audio/*` normalized to `audio/mpeg`, no `video/*`, `hasMp3BlobSignature`. Do not insert broken record. `Content-Length=0`, empty Hitmo response, HTML error, wrong `Content-Type`, malformed audio → clear `Не удалось скачать трек`.
- **Alternatives considered:** Only `saveDownloadedFile`; only `db.put`; create `uni` remote record; rely on `Content-Disposition`; insert record before audio validation; `replaceOutputId`. Rejected.

## Decision: `Слушать` vs `Скачать` scope

- **Decision:** `Слушать` uses proxied `play` URL (fall back to `download`) for transient listening; it may create a remote `uni` record? User requires listen; in-app library addition only for `Скачать`. Better `Слушать` avoids `db.put(STORE_TRACKS)`; just set audio source + play. Existing `playUniTrack` currently creates `uni` record; can preserve but local-blob requirement is `Скачать`. Hitmo `Слушать` must work if `download` unavailable but `play` available. 
- **Rationale:** Q1 Download + Listen; Q2 add to in-app library. 
- **Alternatives considered:** Always download then play; require `download`; use `saveConvertedAudioRecord`. 

## Decision: Source label updates + remove `searchYouTubeUnified`

- **Decision:** Add `Hitmo` to `UNI_SOURCES`, `index.html` source lists in `aria-label`, `title`, `placeholder`, intro comment in `app.js`, `Feature` docs. Keep `Internet Archive`, `Zaycev`, `SoundCloud`, `Bandcamp`, `Openverse`, `Hitmo`. Remove `searchYouTubeUnified` function. Verify `grep -n "searchYouTubeUnified"` no matches. Do not remove `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, `downloadYoutubeMusicToMp3`, `addYoutubeTrack`, `createYoutubeRecord`, `handleYoutube`, `playYoutube`, legacy `sourceType==='youtube'`, `youtube-music-to-mp3`, `Video→MP3` HTML, `/search`, `/stream`, `/proxy-audio`, `downloadYoutubeTrack`, `playYoutubeTrack`, `fetchYoutubeJson`, `youtubeWatchUrl`, `youtubeVideoIdFromUrl`. No `YouTube` in Universal Search source list.
- **Rationale:** Explicit Q3. Separate `Video→MP3` remains. No `renderYoutubeTracks` in current repo. 
- **Alternatives considered:** Leave unused `searchYouTubeUnified`; remove all YouTube code. Rejected.

## Decision: Service Worker cache invalidation

- **Decision:** `CACHE = 'music-player-v31'` in `sw.js` → `'music-player-v34'`. Inspect `CACHE`; `app.js`,`index.html`,`styles.css` are cached. Bump only cache name; no change `CORE`. No `Cache-Control` requirement for Hitmo downloads.
- **Rationale:** `sw.js` cache-first assets; returning users need `app.js`,`index.html`,`styles.css`,`sw.js` updates. 
- **Alternatives considered:** Reload only; version query; disable SW. Rejected.

## Decision: Error handling

- **Decision:** `searchHitmo` returns `[]` on query `<1`, `fetchWithTimeout`, `!response.ok`, invalid Flight, `items=[]`, mapping errors; console.warn `'Hitmo search failed:'`. `downloadUniTrack` uses existing per-download `try/catch`, `AbortError` silently returns, other errors `setUniState('Не удалось скачать трек','error')`, no `alert`. `playUniTrack` uses existing `'Не удалось загрузить трек'`. Worker returns JSON `{error}` with CORS and appropriate `400`,`404`,`405`,`502`. Never hang. 
- **Rationale:** Constitution `Progressive增强` / fault tolerance; existing Uni per-source `[]`. 
- **Alternatives considered:** Throw source errors upward; show raw Hitmo errors; retry indefinitely. Rejected.

## Decision: Result volume and source priority

- **Decision:** Remove `unifiedSearch(...).slice(0, 30)`. Keep existing per-source caps. Sort `Hitmo` results before non-Hitmo results; order `Hitmo` by `qualityKbps`; order remaining results by `qualityKbps`. Preserve insertion order for equal keys. In duplicate artist/title keys, `Hitmo` replaces non-Hitmo; otherwise higher `qualityKbps` replaces existing; preserve existing `Zaycev` equal-quality tie rule for non-Hitmo. `Hitmo` is detected by `source === 'Hitmo'`, `sourceName === 'Hitmo'`, or `hitmoTrackId`.
- **Rationale:** User requires no global 30-track truncation and `Hitmo` results first / priority. Hitmo-preferred duplicate resolution prevents Hitmo from being absent when another source shares the same normalized key. Existing `Promise.all` insertion order provides deterministic stability in JS.
- **Alternatives considered:** Keep `.slice(0,30)`; only re-sort top 30; keep best-quality-only duplicates; show duplicate Hitmo + other-source rows. Rejected because they fail FR-019 / FR-020 or FR-013.

## Open questions

None. `speckit-checklist`, `speckit-analyze`, `speckit-converge`, Spec Kit scaffolding, separate output directory `/private/var/folders/r3/llvmnjf11q9ftspgrv_8dzdw0000gn/T/opencode`, exact commit/push approval remain process notes, not feature clarifications. No invented Hitmo auth. 

## References

- `app.js` `UNI_SOURCES`, `unifiedSearch`, `renderUniTracks`, `playUniTrack`, `downloadUniTrack`, `fetchUniAudioUrl`, `saveDownloadedFile`, `hasMp3BlobSignature`, `safeMp3Name`, `prepareTrack`, `renderLibrary`.
- `cloudflare-worker/src/index.js` `jsonResponse`, `fetchWithFallback`, `handleProxyAudio`, `fetchWithTimeout`, `AbortController`.
- `sw.js` `CACHE`, `CORE`.
- `.specify/memory/constitution.md`.
- `specs/002-hitmo-universal-search/spec.md`.
- `https://music.hitmo.net/`.
- Hitmo search uses the Next.js page HTML: direct GET works from an ordinary network, Yandex Turbo is the deployed Worker fallback, Google Translate is a secondary fallback. No `Next-Action` id is required.
- Hitmo query `test`; `fileId=id=6188179`; sample URLs `https://p1.hitmo.net/L3QvMzU5MjQxNy90cmFjay5tcDM=.mp3`, `https://d1.hitmo.net/L3QvMzU5MjQxNy9UZXN0IC0gVGVzdCAoaGl0bW8ubmV0KS5tcDM=.mp3`.
- Original `specs/001-yandex-music-import` untouched.
- Original plan-mode Yandex variants disabled; pivoted to Hitmo request by user.
