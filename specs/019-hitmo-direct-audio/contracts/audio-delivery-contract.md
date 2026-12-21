# Audio Delivery Contract

## Helper module `hitmo-audio.js` (UMD: `NoipaHitmoAudio` / `module.exports`)

Exports:
- `DIRECT_PLAY_TIMEOUT_MS` = 4500
- `DIRECT_DOWNLOAD_CONNECT_TIMEOUT_MS` = 6000
- `HITMO_AUDIO_HOST_RE`, `HITMOX_CDN_HOST_RE`
- `isAllowedDirectAudioUrl(url)` → boolean
- `isHitmoTrack(track)` / `isHitmoXTrack(track)` / `isHitmoLikeTrack(track)`
- `directAudioUrl(track, prefer = 'play')` → validated direct URL or `''`
- `buildAudioCandidates(track, { workerBase, prefer = 'play' })` → ordered `AudioCandidate[]` (direct first, proxy second)
- `buildDownloadCandidates(track, { workerBase })` → ordered candidates for download
- `selectWorkerTarget(track, prefer)` → direct target URL used for `/hitmo-download?url=...`

## App playback contract
- For Hitmo/HitmoX tracks with direct candidate:
  1. Set `audio.src` to direct candidate and call `play()`.
  2. Await play start with bounded timeout (`DIRECT_PLAY_TIMEOUT_MS`) and error listener.
  3. On timeout/error, pause/reset audio and try proxy candidate.
  4. After proxy candidates fail for HitmoX, retain existing equivalent-track fallback search; if all fail show existing error message.
- Existing player UI (`renderPlayer`, `closeUni`, state updates) remains.
- Visualizer static fallback for cross-origin sources is preserved.

## App download contract
- For Hitmo/HitmoX:
  1. Build download candidates.
  2. Try direct `fetch` blob with connect timeout 6000 ms and existing stall timeout.
  3. On failure, try proxy worker URL (no separate HEAD preflight).
  4. Validate content type/size/MP3 signature as before; persist into IndexedDB and trigger file save as before.
  5. If proxy fails and direct URL exists, call existing `triggerDirectAudioDownload(directUrl)` and report "download started in browser".
- For other sources keep existing flow (`fetchUniAudioUrl` + `fetchUniAudioBlob`).

## Worker contract
- `GET /hitmo-search?q=...&source=hitmo|hitmox&page=...` unchanged.
- `GET /hitmo-download?url=...` unchanged (existing allowlist and worker streaming behavior).
