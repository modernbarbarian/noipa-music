# Quickstart: Verify Hitmo Universal Search

## Prerequisites

- Repository `/Users/darinka/noipa-music-main`.
- Node.js capable of `node --check`.
- Static server for frontend.
- Cloudflare Worker already deployed OR local `wrangler dev cloudflare-worker/src/index.js`, if available. 
- No npm install, no secrets, no Hitmo credentials. 
- Known Hitmo query `test`; known `fileId=6188179`. Sample links from live test:
  - `https://p1.hitmo.net/L3QvMzU5MjQxNy90cmFjay5tcDM=.mp3`
  - `https://d1.hitmo.net/L3QvMzU5MjQxNy9UZXN0IC0gVGVzdCAoaGl0bW8ubmV0KS5tcDM=.mp3`
- Known `Content-Length=4639872`; Hitmo may change; verify actual.

## Syntax checks

```bash
cd /Users/darinka/noipa-music-main
node --check app.js
node --check cloudflare-worker/src/index.js
git diff --check
```

## Frontend smoke

```bash
cd /Users/darinka/noipa-music-main
python3 -m http.server 8080
```

1. Open `http://localhost:8080/`. If Service Worker returns stale assets, hard refresh or unregister; cache bumped `music-player-v31` → `music-player-v34`. 
2. Open Universal Search `uniBtn`. 
3. Verify visible label / placeholder includes `Hitmo`. 
4. Verify source list includes `Internet Archive`, `Zaycev`, `SoundCloud`, `Bandcamp`, `Openverse`, `Hitmo`. 
5. Verify no `YouTube` in Universal Search source list. Separate `Video→MP3` remains. 
6. Search `test`. 
   - **Expect:** `Hitmo` result `Test` / `Test`, `duration=290`, `qualityKbps=128`, `size=4639872` when still available. 
   - **Expect:** matching `Hitmo` result has title, artist, source, duration, bitrate/quality, size, version/artwork if provided. 
   - **Expect:** query `test` does not return `YouTube`. 
   - **Expect:** results from other sources are not blocked if Hitmo fails. 
7. Choose `Слушать` on Hitmo `Test`. 
   - **Expect:** audio starts. 
   - **Expect:** no video. 
   - **On error:** `Не удалось загрузить трек`, not hang. 
8. Choose `Скачать` on Hitmo `Test`. 
   - **Expect:** non-empty MP3 file save/share. 
   - **Expect:** state `Скачано и добавлено в медиатеку`. 
   - **Expect:** `Hitmo` track in local library; title `Test`, artist `Test`, source `Hitmo`, `type=audio/mpeg`, `size=<actual blob size>`, `addedAt`, `uni=true`, `uniSource='Hitmo'`, `uniSourceId`, `image` when available, stored blob key `id`. 
9. Reload app / disconnect internet / play downloaded track. 
   - **Expect:** playback uses saved `STORE_BLOBS`, no internet needed. 
10. Search punctuation / case / spaces / non-English / empty query. 
   - **Expect:** no crash; empty query returns `[]`; no invented results. 

## Worker checks

### `GET /hitmo-search`

```bash
curl -sS 'http://127.0.0.1:8787/hitmo-search?q=test' | head -c 12000
curl -i -X OPTIONS 'http://127.0.0.1:8787/hitmo-search' \
  -H 'Origin: http://localhost:8080' \
  -H 'Access-Control-Request-Method: GET'
```

Replace `http://127.0.0.1:8787` with `https://noipa-audio-proxy.tuktarev99danil.workers.dev` to test deployed Worker. 

**Expect:** `tracks[]`, at least `Hitmo` `Test` for query `test`, `CORS`, `Content-Type=application/json`, `source='Hitmo'`, `qualityKbps=128`, `duration=290`, `size=4639872`, `play`,`download` mapped. `imageInfo.imageUrl=null` → `image=''`. Empty query → `tracks=[]`. 

### `GET /hitmo-download` full + `Range`

```bash
HITMO_DL='https://d1.hitmo.net/L3QvMzU5MjQxNy9UZXN0IC0gVGVzdCAoaGl0bW8ubmV0KS5tcDM=.mp3'
curl -D - -o hitmo-test.mp3 'http://127.0.0.1:8787/hitmo-download?url='"$(python3 -c 'import urllib.parse;print(urllib.parse.quote("https://d1.hitmo.net/L3QvMzU5MjQxNy9UZXN0IC0gVGVzdCAoaGl0bW8ubmV0KS5tcDM=.mp3",safe=""))')"
curl -i 'http://127.0.0.1:8787/hitmo-download?url='"$(python3 -c 'import urllib.parse;print(urllib.parse.quote("https://d1.hitmo.net/L3QvMzU5MjQxNy9UZXN0IC0gVGVzdCAoaGl0bW8ubmV0KS5tcDM=.mp3",safe=""))')" \
  -H 'Range: bytes=0-99'
```

- `GET` `200`, `Content-Type=audio/mpeg`, `Content-Length`, `Content-Disposition`, `Accept-Ranges=bytes`, `ETag`, `Last-Modified`, `CORS`. 
- `Range bytes=0-99` `206`, `Content-Range=bytes 0-99/4639872`, `Content-Length=100`. 
- `Range bytes=0-99`. 
- `OPTIONS`. 
- `Range` playback. 
- `url=https://evil.example/...mp3` rejected; `url=http://...` rejected; `url=https://music.hitmo.net/...` rejected unless explicitly allowlisted; `url=https://d1.hitmo.net/foo.html` rejected; `url=javascript:...` rejected; `url=...video...` / `Content-Type=video/*` rejected. No arbitrary proxy. 

## Static inspection

```bash
cd /Users/darinka/noipa-music-main
grep -n "searchYouTubeUnified" app.js cloudflare-worker/src/index.js || true
grep -n "name: 'Hitmo'\|source: 'Hitmo'\|/hitmo-search\|/hitmo-download" app.js cloudflare-worker/src/index.js index.html
grep -n "music-player-v31" sw.js || true
grep -n "music-player-v34" sw.js
grep -n "slice(0, 30)" app.js || true
```

- `searchYouTubeUnified` no output. 
- `YouTube` may remain in separate `Video→MP3`, legacy YouTube code; no Universal Search source registration. 
- `renderYoutubeTracks` absent. 

## Regression checks

Run existing smoke checks from project conventions. At minimum re-test:

- Universal Search `test`. 
- Universal Search `test` / `Test One`: no global 30-track truncation; if `Hitmo` results exist, all returned `Hitmo` rows precede non-Hitmo rows; duplicates prefer `Hitmo`; no otherwise matching `Hitmo` result is removed by non-Hitmo quality. 
- Existing `Internet Archive`. 
- `Zaycev`. 
- `SoundCloud`. 
- `Bandcamp`. 
- `Openverse`. 
- Hitmo. 
- `Слушать`. 
- `Скачать`. 
- `renderLibrary`. 
- Offline playback. 
- `Video→MP3`. 
- `downloadYoutubeTrack`. 
- `playYoutubeTrack`. 
- Legacy `YouTube` conversion/library. 
- Cloudflare `/proxy-audio`. 
- `/search`. 
- `/stream`. 
- `OPTIONS`. 
- `node --check`. 
- `git diff --check`. 

## Deploy note

1. Deploy `cloudflare-worker/src/index.js`. 
2. Push static app; SW cache bump `music-player-v34`. 
3. Re-run `/hitmo-search?q=test`, `/hitmo-download`, `Range`, offline. 
4. Confirm no credentials in git diff; `git status --short`. 
5. Commit only after verification. **Do not push to remote without explicit user request.** 
