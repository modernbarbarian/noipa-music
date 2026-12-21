# Data Model: Hitmo Direct-First Audio

## AudioCandidate
- `kind`: `'direct' | 'proxy'`
- `url`: string, validated HTTPS audio URL or worker proxy URL
- `source`: `'Hitmo' | 'HitmoX'` (for diagnostics)

Validation rules:
- Direct Hitmo URL: HTTPS, no credentials/hash, host matches `^[pd]\d+\.hitmo\.net$`, path ends with `.mp3`.
- Direct HitmoX URL: HTTPS, no credentials/hash; host `ru.hitmox.net` / `www.ru.hitmox.net` with `/get/music/` or `/get/cuts/` and `.mp3|.flac|.ogg`; or `cdn*.deliciousoranges.com` with allowed `/get/music/` or `/get/cuts/` path ending `.mp3`.
- Proxy URL: `${workerBase}/hitmo-download?url=${encodeURIComponent(target)}` with a non-empty allowed target.

## AudioAttemptState
- `candidateIndex`: current candidate index
- `attempt`: `'idle' | 'trying' | 'playing' | 'failed'`
- `usedUrl`: final successful URL (for diagnostics)
- Transitions: try direct → success (playing) or timeout/error → try proxy → success or error → fallback catalog search for HitmoX.

## DownloadResult
- `blob`: optional validated audio blob
- `contentType`: string
- `sourceUrl`: URL that produced the file
- `directDownload`: boolean when browser-native download was triggered

## Track fields used (existing search result shape)
- `source` / `sourceName`: `Hitmo` or `HitmoX`
- `playUrl`, `downloadUrl`: direct audio links from worker search
- `hitmoTrackId`, `title`, `artist`, `duration`, `qualityKbps`
