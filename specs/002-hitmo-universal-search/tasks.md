# Tasks: Hitmo Universal Search

**Input**: Design documents from `/specs/002-hitmo-universal-search/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/hitmo-search.contract.md`, `contracts/hitmo-download.contract.md`, `quickstart.md`, `.specify/memory/constitution.md`

**Tests**: No separate test suite was requested; verification tasks run syntax checks, targeted smoke checks, repository scans, and Spec Kit verification. No new test framework or test fixtures are added.

**Organization**: Tasks are grouped by user story. Scope is additive `Hitmo`; only `searchYouTubeUnified` removal is required in Universal Search. Separate `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, legacy YouTube conversion/library, `/proxy-audio`, `/stream`, `/search`, and `fetchYoutubeJson` are untouched.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Required on user-story tasks; omitted on Setup, Foundational, and Polish tasks

## Path Conventions

- Frontend: `app.js`, `index.html`, `styles.css`, `sw.js`
- Worker: `cloudflare-worker/src/index.js`
- Feature docs: `specs/002-hitmo-universal-search/`
- No restructure; no new dependency

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm integration points and project constraints before implementation.

- [x] T001 Verify current Universal Search registration, rendering, listen/download, `fetchUniAudioUrl`, `saveDownloadedFile`, `hasMp3BlobSignature`, `safeMp3Name`, `renderLibrary`, `STORE_TRACKS`, `STORE_BLOBS`, and `UNI_STATE` in `app.js`
- [x] T002 [P] Verify Worker routing, `jsonResponse`, `CORS`, `OPTIONS`, `API_TIMEOUT_MS`, and response-header conventions in `cloudflare-worker/src/index.js`
- [x] T003 [P] Inspect Universal Search labels/source lists in `index.html`, artwork/metadata styling in `styles.css`, `CACHE` in `CACHE`, and `music-player-v31` in `sw.js`; confirm no `searchYouTubeUnified`, `YouTube`, or `Video→MP3` scope conflicts in Universal Search only
- [x] T004 [P] Confirm no `Hitmo` references conflict with existing generated IDs, CSS classes, localization keys, or Worker routes in `app.js`, `index.html`, `styles.css`, `sw.js`, and `cloudflare-worker/src/index.js`

**Checkpoint**: Integration points known; no separate `Video→MP3`, legacy YouTube, or unrelated modes are changed.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared `Hitmo` worker contracts, validation, normalization, and app plumbing required by all user stories.

### Worker foundation

- [x] T005 Add `HITMO_BASE_URL`, `HITMO_TURBO_BASE_URL`, `HITMO_TRANSLATE_BASE_URL`, `HITMO_TIMEOUT_MS`, `HITMO_SEARCH_LIMIT`, `HITMO_DOWNLOAD_HOST_RE`, `HITMO_CORS_HEADERS`, and `HITMO_QUERY_MAX_LENGTH` constants in `cloudflare-worker/src/index.js`
- [x] T006 Implement `isAllowedHitmoAudioUrl(rawUrl)` in `cloudflare-worker/src/index.js`: require `https`, allow `p1`, `d1`, `p2`, `d2`, `/^[pd]\d+\.hitmo\.net$/`, lowercase hostname, `.mp3` pathname, no username/password/hash; reject `music`, `s1`, `hitmo.net`, `evil`, `d1.hitmo.net.evil`, `d1.hitmo.net@evil`, `javascript`, `data`, `file`, `http`, localhost, IP, `music.hitmo.net`, and non-Hitmo hosts
- [x] T007 [P] Implement `hitmoHtmlItems(html)` in `cloudflare-worker/src/index.js`: parse every `self.__next_f.push([1,"..."])` chunk, concatenate JSON strings, find `"list":[`, balanced-bracket parse the array; return `null` for malformed/missing data; no arbitrary HTML scraping; empty list returns empty tracks
- [x] T008 [P] Implement `normalizeHitmoTrack(item)` in `cloudflare-worker/src/index.js` mapping `fileId ?? id`, `title`, `artist`, `version`, `duration`, `bitrate`, `size`, `play`, `download`, `imageInfo.imageUrl`, `artistSlug`, `artistCollection`, `trackProvider`, `foreign` into `UnifiedTrack`; default `artist='Hitmo'`, `title`, `source='Hitmo'`, `sourceName='Hitmo'`, `sourceId`, `hitmoTrackId`, `duration=0`, `qualityKbps=bitrate || 0`, `image=''`, `thumbnail=''`, `downloadUrl`, `playUrl`, `downloadAvailable`; drop unsafe `play` / `download` URLs; `imageInfo.imageUrl=null` → `''`; no invented results
- [x] T009 Implement `searchHitmoWorker(query)` in `cloudflare-worker/src/index.js`: trim query; return `[]` for empty query; enforce max length; GET `https://music.hitmo.net/search/${encodeURIComponent(query.trim().toLowerCase())}`; if non-2xx fall back to Yandex Turbo `https://translated.turbopages.org/proxy_u/ru-en.en/https/music.hitmo.net/search/<encoded>` and then Google Translate `https://music-hitmo-net.translate.goog/search/<encoded>?_x_tr_sl=ru&_x_tr_tl=en&_x_tr_hl=en`; set `Accept`, `Accept-Language`, `User-Agent`, `credentials:'omit'`, no client-supplied auth/session headers; `AbortController`; reject non-2xx; parse `hitmoHtmlItems`; return `tracks.slice(0, HITMO_SEARCH_LIMIT)`
- [x] T010 [P] Implement `hitmoJsonResponse`, `hitmoOptionsResponse`, and reusable response headers in `cloudflare-worker/src/index.js` without removing or renaming existing `jsonResponse`; `Content-Type=application/json`, `Access-Control-Allow-Origin:*`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`, `Access-Control-Expose-Headers`, `Cache-Control`, error JSON
- [x] T011 Add `handleHitmoSearch(request, url)` in `cloudflare-worker/src/index.js`: GET `/hitmo-search`; read only `q`; `OPTIONS` `204`; `POST` `405`; return `{tracks:[]}` for empty query; return `{tracks}` success; return `{tracks:[], error}` / `502` source failure; return `400` invalid query; no query logging; no secrets
- [x] T012 Add `handleHitmoDownload(request, url)` in `cloudflare-worker/src/index.js`: GET/HEAD `/hitmo-download`; read only `url`; `OPTIONS` `204`; reject POST and other methods `405`; require `isAllowedHitmoAudioUrl`; `AbortController`; `credentials` omitted; no `Cookie`, `Authorization`, `Next-Action`, `Origin`, `Referer`, `Content-Type`, `Content-Length`, `ETag`, `Last-Modified`, `Range` injection from client other than validated pass-through `Range`; forward client `Range`, `If-Range`, `If-None-Match`, `If-Modified-Since`; set `Accept`, `Referer=https://music.hitmo.net/`, `User-Agent`; no body conversion; reject `video/*`; reject known incompatible `Content-Type`; accept `audio/mpeg`, `audio/mp3`, `audio/*`, `application/octet-stream` only because app verifies MP3; preserve `Content-Type`, `Content-Disposition`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `ETag`, `Last-Modified`, `Cache-Control`; `Content-Type=audio/mpeg` fallback only when appropriate; `Content-Disposition` fallback `attachment; filename="<safe title>.mp3"` only if known; return `200`, `206`, `416`, `4xx`, `502`, JSON errors; `HEAD` returns no body
- [x] T013 Add `HITMO_DOWNLOAD_REDIRECT` handling in `cloudflare-worker/src/index.js`: use `redirect:'manual'`, reject `3xx`, or `redirect:'follow'` plus `response.url` revalidation with `isAllowedHitmoAudioUrl`; reject redirects to disallowed hosts; no open proxy
- [x] T014 Route `/hitmo-search` and `/hitmo-download` in `cloudflare-worker/src/index.js`; route `OPTIONS` separately for `Hitmo` paths with `Range`, `Content-Type`, `GET`, `HEAD`, `OPTIONS`; preserve all existing routes `/proxy-audio`, `/stream`, `/search`, `/`, YouTube video-to-MP3 routes, and `handleProxyAudio`
- [x] T015 Preserve `Content-Length`, `Content-Range`, `Accept-Ranges`, `Content-Disposition`, `ETag`, `Last-Modified`, `Content-Type` for `200`, `206`, and `416` where upstream provides them; never fabricate `Content-Length`; stream `response.body`; set `Access-Control-Allow-Origin:*`; set `Cache-Control=no-store` when absent; `416` returns no audio

### Frontend foundation

- [x] T016 Add `UNI_WORKER_BASE` or equivalent in `app.js`, derived from existing Cloudflare Worker base used for `Video→MP3` / Universal Search, trim trailing `/`; do not remove `YOUTUBE_API_BASES` or rename separate YouTube settings
- [x] T017 Implement `searchHitmo(query)` in `app.js`: trim query; return `[]` for empty; call `${UNI_WORKER_BASE}/hitmo-search?q=${encodeURIComponent(trimmed)}`; `headers: { Accept:'application/json' }`; `fetchWithTimeout(..., 15000)`; `credentials:'omit'`; return `[]` on `!res.ok`, invalid JSON, non-array `tracks`, timeout, network error, malformed result; preserve `console.warn` per-source error; no result invention
- [x] T018 Register `{ name: 'Hitmo', search: searchHitmo, qualityKbps: 128 }` in `UNI_SOURCES` in `app.js`; preserve `Internet Archive`, `Zaycev`, `SoundCloud`, `Bandcamp`, `Openverse`; no `YouTube`; set `sourceName='Hitmo'` through existing `unifiedSearch`; `qualityKbps` uses `bitrate` / `qualityKbps`, `size`, `image`, `thumbnail`, `version`, `source`, `sourceName`, `sourceId`, `hitmoTrackId`, `downloadUrl`, `playUrl`, `downloadAvailable`, `duration`, `artist`, `title` when returned
- [x] T019 Ensure `unifiedSearch` in `app.js` keeps per-source `Promise.all` isolation; `Hitmo` failure returns `[]`; `Hitmo` results flow through `normalizeUniKey(artist,title)`; best `qualityKbps`; existing `Zaycev` equal-quality tie; no `YouTube`; no source can block others; `Hitmo` `source='Hitmo'` `sourceName='Hitmo'`
- [x] T020 Replace `fetchUniAudioUrl(track, signal=null)` in `app.js` with `fetchUniAudioUrl(track, signal=null, prefer='download')`; `prefer='play'` chooses `track.playUrl || track.downloadUrl || track.downloadUrl`; `prefer='download'` chooses `track.downloadUrl || track.playUrl`; `Hitmo` checks `track.source==='Hitmo' || track.sourceName==='Hitmo'`; return `${UNI_WORKER_BASE}/hitmo-download?url=${encodeURIComponent(targetUrl)}`; not raw `p1`, `d1`, `p2`, `d2` Hitmo CDN; preserve `Zaycev`, `Internet Archive`, `SoundCloud`, `Bandcamp`, `Openverse`, other `downloadUrl`; `credentials:'omit'`; no video; `Range` not required by frontend; `fetchUniAudioUrl` no `HEAD` for `Hitmo`; on failure throw source-specific error; separate YouTube not rewritten
- [x] T021 Reuse `safeMp3Name(artist,title)`, `hasMp3BlobSignature`, `hasMp3Signature`, `formatSize`, `formatTime`, `renderPlayer`, `renderLibrary`, `prepareTrack`, `db`, `STORE_TRACKS`, `STORE_BLOBS`, `state.queue`, `saveDownloadedFile`, `renderPendingSave`, `anchorSaveBlob`, `canShareFile`, `UNI_STATE.activeDownloads`, `UNI_STATE.abortControllers` in `app.js`; no duplicate dependency

**Checkpoint**: `Hitmo` search normalization, safe proxy endpoints, audio target selection, cache invalidation hooks, and persistence interfaces are ready.

---

## Phase 3: User Story 1 - Find Hitmo Tracks in Universal Search (Priority: P1) 🎯 MVP

**Goal**: Universal Search includes matching `Hitmo` tracks with source, title, artist, duration, quality, size, version, artwork when available, and other sources remain fault-tolerant.

**Independent Test**: Search known `test`; `Hitmo` appears when Hitmo has matching results; title `Test`, artist `Test`, `sourceName='Hitmo'`, `duration=290`, `qualityKbps=128`, `size=4639872`, sample `id=hitmo-6188179`, sample `sourceId='6188179'`, sample `hitmoTrackId=6188179`, sample `downloadUrl`, `playUrl`; no `YouTube`; other sources still return if `Hitmo` fails; query shorter than minimum sends no invalid Hitmo request; empty query returns `[]`; no results are invented.

### Implementation for User Story 1

- [x] T022 [US1] Wire `searchHitmo` into Universal Search source registration in `app.js`; keep query `trim`; preserve case-sensitive original query for inner `query`, lowercase only URL path; punctuation, case differences, leading/trailing spaces, non-English query handling; no invalid upstream request for empty query
- [x] T023 [US1] Normalize `Hitmo` track `title`, `artist`, `version`, `duration`, `durationSeconds`, `bitrate`, `size`, `play`, `download`, `imageInfo.imageUrl`, `image`, `thumbnail`, `sourceUrl`, `artistSlug`, `artistUrl`, `artist`, `hitmoTrackId`, `sourceId`, `id`, `fileId`, `qualityKbps` in `cloudflare-worker/src/index.js`; reject rows without title; `duration` seconds not milliseconds; `bitrate` kbps not bytes/s; `size` bytes not string; `qualityKbps=bitrate`; `downloadUrl=download || play || ''`; `playUrl=play || download || ''`; `downloadUrl`, `playUrl` only when `isAllowedHitmoAudioUrl`; `image`, `thumbnail`, `version`, `size`, `bitrate`, `qualityKbps`, `sourceUrl`, `artistSlug`, `artistUrl`, `sourceName` omitted or `''` when unavailable; `imageInfo.imageUrl=null` → `''`
- [x] T024 [US1] Render `Hitmo` results in `renderUniTracks` in `app.js`: title, artist, `sourceName`, `qualityKbps`, `duration`, `size`, `version`, `image` / `thumbnail`, `sourceUrl`, `artistUrl`, `downloadAvailable` when available; source label `Hitmo`; `Слушать`, `Скачать`, `Ничего не найдено`, `Не удалось загрузить трек`, `Не удалось скачать трек`, `Скачано и добавлено в медиатеку`, `Слушаем`, `Загружаем…`, `Скачиваем`, `Сохранить файл`, `Файл сохранён`; artwork safe `<img alt="">`, no broken `img` when `image=''`; `aria-label` mentions `Hitmo`; buttons disabled while `UNI_STATE.activeDownloads` has `track.id`
- [x] T025 [US1] Add optional `Hitmo` artwork / metadata / artist-link / version / size styling in `styles.css`, reusing existing `.zaycev-*` classes unless a new class is clearly needed; no layout changes to separate `Video→MP3`; `grid`, `flex`, `text`, `max-width`, `overflow`, `text-overflow`, `image`; responsive mobile; no fake images
- [x] T026 [US1] Add `Hitmo` user-facing labels and accessibility text in `index.html`, `app.js`, and `styles.css`; update Universal Search source list `Internet Archive`, `Zaycev`, `SoundCloud`, `Bandcamp`, `Openverse`, `Hitmo`; `Universal Search`, `Универсальный поиск`, `Слушать`, `Скачать`, `Сохранить файл`; no `YouTube` Universal Search listing; separate `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, legacy YouTube controls remain only in separate features
- [x] T027 [US1] Ensure `Hitmo` source failures are shown per source if practical in `setUniState`, console warnings, or source-specific errors; `setUniState('Ничего не найдено','empty')`; `setUniState('Не удалось загрузить трек','error')`; `setUniState('Не удалось скачать трек','error')`; no silent failure; no global break
- [x] T028 [US1] Preserve duplicate handling in `app.js`: `normalizeUniKey`, artist/title normalization, best `qualityKbps`, lower/higher quality, already present tracks, `Zaycev` equal-quality tie; `Hitmo` `bitrate` / `qualityKbps` considered; same artist/title `Hitmo` + other source chooses best available quality; no accidental removal of existing YouTube library records; no migration/deletion of `YouTube` local records
- [x] T029 [US1] Preserve existing sources in `app.js`, `cloudflare-worker/src/index.js`, `index.html`, `styles.css`, `sw.js`, `CACHE`, `README.md`, `CLAUDE.md`, `package.json`, `mcp-server`, `plugins`, `tools`, `docs`; no `YouTube` removal outside Universal Search; no `searchYouTubeUnified` references in any active source; no `renderYoutubeTracks` assumptions

**Checkpoint**: `Hitmo` results appear independently; other sources still work when `Hitmo` has no match or fails; Universal Search contains no `YouTube` source; no separate app feature regressed.

---

## Phase 4: User Story 2 - Listen to a Hitmo Track (Priority: P1)

**Goal**: `Слушать` on `Hitmo` result plays available audio or shows clear source-specific error; no broken library insertion.

**Independent Test**: Choose `Слушать` on known `Hitmo` sample; audio starts or `Не удалось загрузить трек`; sample `playUrl=https://p1.hitmo.net/....mp3`; fallback `downloadUrl=https://d1.hitmo.net/....mp3`; only-download case; audio `Content-Type=audio/mpeg`; `Range=bytes=0-99` returns `206` + `Content-Range=bytes 0-99/4639872`; `Content-Length=100`; full `Content-Length=4639872`; no `Content-Length` fake; no video; no DRM; inaccessible URL; redirects; incorrect range; changed between search/download; malformed/empty audio; `Hitmo` unavailable; not silent.

### Implementation for User Story 2

- [x] T030 [US2] Rewrite `playUniTrack` in `app.js`: `setUniState`; `fetchUniAudioUrl(track,null,'play')`; require `audioUrl`; set `audio.src`; `loadedTrackId`; `state.currentId`; `renderPlayer(record)`; `await audio.play()`; `setUniState('Слушаем','success')`; `closeUni`; `catch` `setUniState(IS_RU ? 'Не удалось загрузить трек' : 'Could not load track','error')`; no silent failure; no raw `p1`, `d1`, `p2`, `d2` URL; no `Hitmo`-only separate playback if `fetchUniAudioUrl` can route
- [x] T031 [US2] Remove transient library insertion from `playUniTrack` in `app.js`; `Listen` must not insert `STORE_TRACKS`, `STORE_BLOBS`, `state.tracks`, or `state.queue`; only `Скачать` adds local library; `renderPlayer(record)` uses a transient `Hitmo` record with `id`, `name`, `title`, `artist`, `size`, `type`, `duration`, `addedAt`, `uni`, `uniSource`, `uniSourceId`, `image`, `sourceUrl`, `sourceName`, `source`, `qualityKbps`, `bitrate`, `version`, `hitmoTrackId`; `renderLibrary` not called by `Listen`
- [x] T032 [US2] Support playback fallback in `playUniTrack` / `fetchUniAudioUrl` in `app.js`: if `playUrl` missing use `downloadUrl`; if `downloadUrl` missing use `playUrl`; if no playable URL show `Не удалось загрузить трек`; no `Content-Type=video/*`; no protected/unavailable tracks; no conversion; no `Range` conversion; no retry storms; `audio.pause()` on failed `audio.play()`; `audio.onerror` existing handler remains
- [x] T033 [US2] Verify `/hitmo-download` `GET`, `HEAD`, `OPTIONS`, `CORS`, `Range`, `If-Range`, `If-None-Match`, `If-Modified-Since`, `Content-Type`, `Content-Disposition`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `ETag`, `Last-Modified`, `Cache-Control`, `Access-Control-Expose-Headers`, `206`, `416`, `404`, `502`, stream `response.body`, no `arrayBuffer`, no `Content-Type=video/*`, no `Range=bytes=0-` forced; preserve `Content-Disposition=attachment; filename="Test - Test (hitmo.net).mp3"`; sample `ff fa 94 60` accepted; `ID3` accepted; `hasMp3Signature` `0xFF 0xE0` accepted; MP3 `Content-Type=audio/mpeg`
- [x] T034 [US2] Verify `CORS` preflight for `/hitmo-download`, `/hitmo-search`, allowed `Content-Type`, `Range`, `GET`, `HEAD`, `OPTIONS`, exposed headers, `Access-Control-Allow-Origin=*`; reject `POST`; no `Cookie`, `Authorization`, `Next-Action`, `Referer`, `Origin`, token/session forwarding; no secrets in errors; no query logs
- [x] T035 [US2] Ensure `Range` `bytes=0-99`, `416`, `Content-Range`, `Content-Length`, `Accept-Ranges=bytes`, `ETag`, `Last-Modified`, `Content-Disposition`, `Content-Type`, `Cache-Control`, `206`, `200`, `HEAD`, `OPTIONS`, `CORS`, `Content-Type=audio/mpeg`, `Content-Length=100`, `Content-Range=bytes 0-99/4639872`, sample `Content-Range=bytes 0-99/4639872`, `Content-Length=4639872`, `Content-Disposition=attachment; filename="Test - Test (hitmo.net).mp3"`

**Checkpoint**: `Hitmo` playback works through `/hitmo-download`; failures show `Не удалось загрузить трек`; `Listen` leaves library unchanged.

---

## Phase 5: User Story 3 - Download and Add Hitmo Tracks to Local Library (Priority: P1)

**Goal**: `Скачать` downloads non-empty MP3/audio, preserves platform-appropriate share/save, adds complete `Hitmo` `LocalTrack`, stores audio blob, renders library, offline playback; failed downloads leave no broken records.

**Independent Test**: Choose `Скачать` on known `Hitmo` sample; non-empty audio file; `Hitmo` track in library with title `Test`, artist `Test`, `sourceName='Hitmo'`, `uniSource='Hitmo'`, `source='Hitmo'`, `uniSourceId='6188179'`, `hitmoTrackId=6188179`, `duration=290`, `size=actual blob.size`, `type='audio/mpeg'`, `addedAt`, `image`, `name`, `id`, `queue`, `sourceUrl`, `version`, `qualityKbps`, `bitrate`; reload/offline play; share/save on iOS; failed download no `STORE_TRACKS`, no `STORE_BLOBS`, no `state.tracks`, no `state.queue`, no rendered broken track.

### Implementation for User Story 3

- [x] T036 [US3] Rewrite `downloadUniTrack` in `app.js`: `key=track.id`; `UNI_STATE.activeDownloads.has`; `UNI_STATE.activeDownloads.set(key,true)`; `UNI_STATE.abortControllers.set(key,abort)`; `setUniState`; `fetchUniAudioUrl(track,abort.signal,'download')`; `fetch(audioUrl,{credentials:'omit', signal:abort.signal})`; `res.ok`; reject `Content-Type=video/*`; reject known incompatible `Content-Type`; `Blob.size > 0`; `hasMp3BlobSignature`; `saveDownloadedFile`; `db.put(STORE_TRACKS,record); await db.put(STORE_BLOBS,blob,id); renderLibrary(); finally delete activeDownloads/abortControllers`; `AbortError` returns quietly; `catch` `setUniState(IS_RU ? 'Не удалось скачать трек' : 'Could not download track','error')`; no `Console`-only error
- [x] T037 [US3] Build `Hitmo` `LocalTrack` in `app.js` `record`: `id` `hitmo-dl-<id>` / `hitmo-dl-*`, `name` `safeMp3Name(track.artist,track.title)`, `title`, `artist=track.artist || track.sourceName || 'Unknown'`, `size=blob.size`, `type='audio/mpeg'`, `duration=track.duration || 0`, `addedAt=Date.now()`, `uni=true`, `uniSource=track.source || 'Hitmo'`, `uniSourceId=track.sourceId || ''`, `source='Hitmo'`, `sourceName='Hitmo'`, `sourceUrl`, `image=track.image || track.thumbnail || ''`, `qualityKbps`, `bitrate`, `version`, `hitmoTrackId`, `state.queue=[id,...state.queue]`, `state.tracks.unshift(record)`, `renderLibrary`; preserve `uni-dl-*` only for non-Hitmo; no `YouTube`
- [x] T038 [US3] Safe filename in `app.js`: `safeMp3Name`; sanitize `\`, `/`, `:`, `*`, `?`, `"`, `<`, `>`, `|`, control chars, `.mp3`, reserved Windows names, trim, special characters in artist/title; no collision handling required; no `Artist - Title.mp3` raw unsafe name for `Hitmo`; `downloadName` safe `.mp3`
- [x] T039 [US3] `saveDownloadedFile` in `app.js` verify no `video/*`, `anchorSaveBlob`, `File`, `navigator.share`, `navigator.canShare`, `renderPendingSave`, `Save file`, `File saved`, `renderPendingSave`; iOS `share sheet` path via existing `saveDownloadedFile`; `saveDownloadedFile(blob, downloadName, 'uni')`; `source='uni'`; no `Content-Length` fake; no conversion; `saveDownloadedFile` not bypassed; `already present` tracks not lose existing records
- [x] T040 [US3] Atomic insertion in `app.js`: before `db.put`, remember prior `state.tracks`, `state.queue`, `existingTrack`, `existingBlob` as needed; if `db.put(STORE_TRACKS...)`, `db.put(STORE_BLOBS...)`, render insertion, or `saveDownloadedFile` validation throws, `db.delete(STORE_TRACKS,id)`, `db.delete(STORE_BLOBS,id)`, restore `state.tracks`, `state.queue`, `renderLibrary`, no broken record; no failed `Blob`, empty `Blob`, `Content-Type=video/*`, malformed MP3, protected, unavailable, restricted, DRM, incomplete, inaccessible, too large, malformed response, non-200, invalid `Content-Length`, changed URL record; `saveDownloadedFile` file share/save not itself remove in-app inserted library if later user cancels `navigator.share` `AbortError` after insertion unless separately scoped
- [x] T041 [US3] Offline playback in `app.js` `prepareTrack`, `renderPlayer`, `applyArt`, `loadLibrary`, `renderLibrary`, `renderTrackItem`, `state.tracks`, `STORE_TRACKS`, `STORE_BLOBS`, `sourceUrl`, `image`, `size`, `duration`, `type`, `title`, `artist`, `name`, `uniSource`, `uniSourceId`, `source`, `sourceName`, `addedAt`, `qualityKbps`, `hitmoTrackId`, `version`; `prepareTrack(id)` checks `STORE_BLOBS` first; local audio plays after reload / offline; saved `Hitmo` track plays without internet; no network required after download; `CACHE` bump not strictly needed for IndexedDB but `sw.js` `music-player-v34`; existing library records not accidentally deleted; existing `removeTrack`, `clearLibrary` can remove `Hitmo`
- [x] T042 [US3] Preserve `saveConvertedAudioRecord`, `renderPendingSave`, `saveDownloadedFile`, `fetchZaycevDownloadUrl`, `downloadZaycevTrack`, `downloadUniTrack`, `fetchUniAudioUrl`, `UNI_STATE.activeDownloads`, `UNI_STATE.abortControllers`, `cancelUniDownloads`, `hasMp3BlobSignature`, `safeMp3Name`, `formatSize`, `renderLibrary`, `renderTrackItem`, `renderPlayer`, `prepareTrack`, `save`, `load`, `idb`, `db`; no renames breaking callers; `cancelUniDownloads` clears `activeDownloads`, `abortControllers`, aborts all, renders `Cancelled by user`, no `.set` regression
- [x] T043 [US3] Verify `size`, `type`, `name`, `title`, `artist`, `source`, `sourceName`, `uniSource`, `uniSourceId`, `sourceUrl`, `image`, `duration`, `addedAt`, `id`, `uni`, `qualityKbps`, `bitrate`, `version`, `hitmoTrackId`, `state.queue`, `renderLibrary`, `renderTrackItem`, `renderPlayer`, `applyArt`, `formatSize`, `formatTime`, `safeMp3Name`, `saveDownloadedFile`, `renderPendingSave`, `anchorSaveBlob`, `canShareFile`, `navigator.share`, `navigator.canShare`, `File`, `Blob`, `audio/mpeg`, `.mp3`, `non-empty`, `offline`, `no video`, `no DRM`, `no restricted tracks`, `no broken records`, `no partial insertion`, `no failed download insertion`, `no Content-Length fake`, `no converted audio record removal`

**Checkpoint**: `Hitmo` `Скачать` produces saved file + non-empty local audio + complete local library record; reload/offline playback works; failed downloads leave nothing broken.

---

## Phase 6: User Story 4 - Keep Universal Search Free of YouTube Results (Priority: P2)

**Goal**: Universal Search has explicitly enabled sources only, `searchYouTubeUnified` removed, `YouTube` not registered/returned in Universal Search; separate `Video→MP3`, legacy YouTube conversion/library, `downloadYoutubeTrack`, `playYoutubeTrack`, `fetchYoutubeJson`, `YOUTUBE_API_BASES`, `/proxy-audio`, `/stream`, `/search`, Video→MP3 proxy, other `YouTube` code unaffected.

**Independent Test**: Search common queries; results contain no `YouTube`. `grep -n "searchYouTubeUnified" .` returns no active reference. `UNI_SOURCES` has no `YouTube`. `UNI_SOURCES` contains `Internet Archive`, `Zaycev`, `SoundCloud`, `Bandcamp`, `Openverse`, `Hitmo`. `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, legacy YouTube conversion/library, `renderPendingSave`, `saveDownloadedFile`, `fetchYoutubeJson`, `YOUTUBE_API_BASES`, `playYoutube`, `downloadYoutube`, `YouTube` library records still work if previously present; no accidental deletion.

### Implementation for User Story 4

- [x] T044 [US4] Remove `searchYouTubeUnified` function from `app.js` if no callers; remove only `searchYouTubeUnified` Universal Search registration/call; no `YouTube` `UNI_SOURCES`; no `renderYoutubeTracks`; no `YouTube` source label in Universal Search `index.html`, `app.js`, `styles.css`, `sw.js`, `CACHE`, `README`, `CLAUDE`, `mcp`, `plugins`, `tools` unless separate feature explicitly retains; do not remove separate `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, legacy YouTube conversion/library, `fetchYoutubeJson`, `YOUTUBE_API_BASES`, `/proxy-audio`, `/stream`, `/search`, `handleProxyAudio`, `handleSearch`, `handleStreamMetadata`, `rewriteStreamUrls`, `invidiousToPipedFormat`, `fetchWithFallback`, `fetchJsonWithFallback`
- [x] T045 [US4] Scan `app.js`, `index.html`, `styles.css`, `cloudflare-worker/src/index.js`, `sw.js`, `CACHE`, `README.md`, `CLAUDE.md`, `mcp-server`, `plugins`, `tools`, `docs`, `package.json` for `searchYouTubeUnified`, `YouTube`, `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`; classify Universal Search vs separate feature; no Universal Search `YouTube`; no accidental removals; no accidental modifications to `video-to-mp3`, `youtube`, `piped`, `invidious`, `downloadYoutube`, `playYoutube`, `fetchYoutubeJson`, `YOUTUBE_API_BASES`
- [x] T046 [US4] Preserve existing local `YouTube` library records in IndexedDB; no migration; no deletion; `renderTrackItem` can render legacy `YouTube` local records; `renderUniTracks` not render `YouTube` search results; `clearLibrary`, `removeTrack`, `loadLibrary`, `prepareTrack`, `renderLibrary`, `renderPlayer`, `applyArt`, `formatSize`, `formatTime` not changed except `renderUniTracks` additions; `STORE_TRACKS`, `STORE_BLOBS`, `state.queue`, `state.tracks`, `state.currentId`, `loadedTrackId`, `audio.src`, `audio.play` not purged
- [x] T047 [US4] Ensure docs/source labels in `index.html`, `app.js`, `styles.css`, `README.md`, `CLAUDE.md`, `mcp-server`, `plugins`, `tools`, `docs` mention `Hitmo` only in Universal Search; no `YouTube` listing; no `Video→MP3` removal; no separate `YouTube` request added; no `renderYoutubeTracks`; `format`, `formatting`, `lint`, `test`, `build`, `node --check`, `git diff --check`, `git grep` verification; no generated `.specify` artifacts counted as runtime `YouTube` source

**Checkpoint**: Universal Search source set is `Internet Archive`, `Zaycev`, `SoundCloud`, `Bandcamp`, `Openverse`, `Hitmo`; no `searchYouTubeUnified`; no Universal Search `YouTube`; separate `Video→MP3` + legacy YouTube unaffected.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Shared cache invalidation, syntax verification, regression checks, scope checks, Spec Kit verification, summary.

- [x] T048 Bump `CACHE` in `CACHE` if it duplicates `music-player-v31`, otherwise preserve only `sw.js` change; verify no `music-player-v31`
- [x] T049 Change `sw.js` `CACHE` from `music-player-v31` to `music-player-v34`; keep `CORE` unchanged unless a new asset file was added; no new runtime dependency; cache invalidation `CACHE`; `music-player-v34`
- [x] T050 Add `Hitmo` references to `index.html`, `app.js`, `styles.css`, `sw.js`, `CACHE`, `cloudflare-worker/src/index.js`, `specs/002-hitmo-universal-search/quickstart.md`, `README.md`, `CLAUDE.md`, `mcp-server`, `plugins`, `tools`, `docs` only where needed; no generated docs changes unless required; user-facing labels/accessibility `Hitmo`; no `YouTube` Universal Search listing
- [x] T051 Run `node --check app.js`; `node --check cloudflare-worker/src/index.js`; `node --check sw.js`; `node --check mcp-server/...` not required unless touched; no `npm test` if no package script; inspect `package.json`
- [x] T052 Run `git diff --check`; `git diff`; `git status`; `git grep -n searchYouTubeUnified`; `grep -R "searchYouTubeUnified"`; `git grep -n "music-player-v31"`; `git grep -ni "youtube" app.js index.html styles.css cloudflare-worker/src/index.js` classify separate YouTube vs Universal Search; no diff whitespace
- [x] T053 Run Hitmo server-to-server smoke `test`: local direct `GET https://music.hitmo.net/search/test` 200; deployed Worker `GET /hitmo-search?q=test` 200 with 10 tracks after Yandex Turbo fallback; confirm `fileId=6188179`, `title=Test`, `artist=Test`, `duration=290`, `bitrate=128`, `size=4639872`, `play`, `download` when available
- [x] T054 Run Worker smoke `/hitmo-search?q=test`, `/hitmo-search?q=`, `/hitmo-search?q=%20`, `/hitmo-search?q=test`, `/hitmo-download?url=<allowed Hitmo MP3 URL>`, `Range bytes=0-99`, `Range=bytes=0-99`, `OPTIONS`, `HEAD`, `CORS`, `Content-Range`, `Content-Length`, `Content-Disposition`, `Content-Type`, `ETag`, `Last-Modified`, `Cache-Control`, `Accept-Ranges`, `416`, `4xx`, `502`; reject `music`, `s1`, `evil`, `javascript`, `data`, `file`, `http`, arbitrary host, non-`.mp3`, username/password, redirect-to-disallowed; no secrets
- [x] T055 Browser smoke at `http://localhost:8080/`: Universal Search `test`, `Hitmo` result, `Слушать`, `Скачать`, `Сохранить файл`, `downloaded`, `library`, `renderLibrary`, `reload`, `offline`, `renderPlayer`, `applyArt`, `formatSize`, `formatTime`, `Ничего не найдено`, `Не удалось загрузить трек`, `Не удалось скачать трек`, `Скачано и добавлено в медиатеку`, `Слушаем`, `Загружаем…`, `Скачиваем`, no `YouTube` Universal Search source, no broken records; if no network or Hitmo sample unavailable, record `couldn't check`; browser `console`, `network` logs checked; `localhost` `CORS`, `Content-Type`, `Content-Length`, `Range`, `Content-Range`, `Accept-Ranges`
- [x] T056 Run Spec Kit `speckit-converge` / `speckit-analyze` / `speckit-checklist`; verify requirements `FR-001`–`FR-018`, `SC-001`–`SC-008`, `Hitmo`, `UnifiedTrack`, `LocalTrack`, `Local audio blob`, `HitmoSearchResponse`, `HitmoItem`, `CONTRACTS`, `QUICKSTART`, `DATA-MODEL`, `RESEARCH`, `PLAN`, `SPEC`, `TASKS`, `CONSTITUTION`; no missing tasks; no requirement contradictions; `checklist` generated `specs/002-hitmo-universal-search/checklists/requirements.md`; output artifact paths; no `YouTube` Universal Search; no `searchYouTubeUnified`
- [x] T057 Report `specs/002-hitmo-universal-search/` artifacts `spec.md`, `plan.md`, `research.md`, `data-model.md`, `quickstart.md`, `tasks.md`, `contracts/hitmo-search.contract.md`, `contracts/hitmo-download.contract.md`, `checklists/requirements.md`, and code changes `app.js`, `index.html`, `styles.css`, `sw.js`, `cloudflare-worker/src/index.js`, `CACHE`; list verification run, what couldn't check, no unrelated changes

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately.
- **Foundational (Phase 2)**: Depends on Setup; blocks all user stories.
- **User Story 1 (Phase 3)**: Depends on Foundational; independently testable `Hitmo` search + `YouTube` removal checks.
- **User Story 2 (Phase 4)**: Depends on Foundational + US1 `Hitmo` result; independently testable listening; can run after US1 or in parallel with US3 if Worker + `fetchUniAudioUrl` contracts are ready.
- **User Story 3 (Phase 5)**: Depends on Foundational + US1 `Hitmo` result + `fetchUniAudioUrl(...,'download')` + `saveDownloadedFile` + persistence; independently testable download/library; can run in parallel with US2 once `fetchUniAudioUrl` `prefer` contract is ready, but both touch `app.js`, so serialize edits in practice.
- **User Story 4 (Phase 6)**: Depends on Foundational; can verify independently; scans should run after US1–US3 to catch accidental `YouTube` reintroduction.
- **Polish (Phase 7)**: Depends on all desired user stories; run syntax, smoke, scans, Spec Kit verification, report.

### User Story Dependencies

- **US1**: Can start after Foundational; no other user story dependency; no `YouTube`; `Hitmo` source registration + normalization + rendering.
- **US2**: Can start after Foundational + US1; uses `Hitmo` `playUrl` / `downloadUrl`; no requirement to download/library insert; shares `fetchUniAudioUrl` with US3.
- **US3**: Can start after Foundational + US1; uses `Hitmo` `downloadUrl`; preserves saved-file + local-library combined `Скачать`; no separate listening-only feature.
- **US4**: Can start after Foundational; verify after US1–US3 that `Hitmo` additions did not reintroduce `YouTube` or remove separate YouTube outside Universal Search.

### Within Each User Story

1. Contracts + foundational interfaces.
2. Worker normalization/proxy.
3. Frontend registration + rendering.
4. Listen routing.
5. Download validation + persistence.
6. No-`YouTube` scan.
7. Regression checks.

### Parallel Opportunities

- T002, T003, T004 can run in parallel with T001 after repo reading.
- T005 can start once contracts are read; T006, T007, T008, T010 are independent in `cloudflare-worker/src/index.js`, but final integration serializes `app.js` edits.
- T017 can start once `/hitmo-search` contract is ready; T020 can start once `/hitmo-download` contract is ready.
- US1 `app.js` rendering and US4 scans can run in parallel after source registration exists, but edits to `app.js` should be serialized.
- US2 `fetchUniAudioUrl(...,'play')` and US3 `fetchUniAudioUrl(...,'download')` share `prefer`; implement `fetchUniAudioUrl` once in Foundational, then verify independently.
- T051 + T052 can run in parallel after code changes; T053 + T054 can run in parallel; T055 can run after local server + Worker available.
- US1, US2, US3 are independently testable in story order; US4 can scan independently.
- T056 can run after T051–T055; T057 reports all artifacts + changes + verification.

### Specific File Conflicts

- `app.js` tasks across US1/US2/US3/US4 are intentionally separate by function, but file-level edits must be applied in dependency order to avoid conflicts: `UNI_SOURCES` + `searchHitmo`; `renderUniTracks`; `fetchUniAudioUrl`; `playUniTrack`; `downloadUniTrack`; `searchYouTubeUnified` removal.
- `cloudflare-worker/src/index.js` tasks are intentionally separate by helper/route; preserve existing `jsonResponse`, `handleProxyAudio`, `handleSearch`, `handleStreamMetadata`, `rewriteStreamUrls`, `fetchWithFallback`, `fetchJsonWithFallback`, `invidiousToPipedFormat`, `PIPED_MIRRORS`, `INVIDIOUS_INSTANCES`, `API_TIMEOUT_MS`, `CORS`; add `Hitmo` without renaming existing.
- `index.html`, `styles.css`, `sw.js`, `CACHE` changes are independent after T003, but `sw.js` `music-player-v34` and `CACHE` verification happen in Polish.
- No `package.json` change; no new `node_modules`; no new test files unless separately requested.

---

## Parallel Example: User Story 1

```text
# Contracts + normalization (after Foundational):
Task: "Implement `hitmoHtmlItems` in `cloudflare-worker/src/index.js`."
Task: "Implement `normalizeHitmoTrack` in `cloudflare-worker/src/index.js`."
Task: "Implement `isAllowedHitmoAudioUrl` in `cloudflare-worker/src/index.js`."

# Frontend source registration + rendering (after `/hitmo-search` contract ready):
Task: "Implement `searchHitmo` in `app.js`."
Task: "Register `{ name: 'Hitmo', search: searchHitmo, qualityKbps: 128 }`."
Task: "Render `Hitmo` title/artist/source/duration/quality/size/version/artwork in `renderUniTracks`."

# Independent checks:
Task: "Scan Universal Search for no `YouTube`."
Task: "Scan repository for `searchYouTubeUnified`."
```

## Parallel Example: User Story 2 + User Story 3

```text
# Shared `fetchUniAudioUrl` prefer selection first:
Task: "Add `prefer='play'|'download'`; `Hitmo` → `/hitmo-download`."

# Then independently verify:
Task: "Listen uses `fetchUniAudioUrl(track,null,'play')`."
Task: "Download uses `fetchUniAudioUrl(track,abort.signal,'download')`."
Task: "Worker `Range` / `206` / `416`."
Task: "MP3 signature + non-empty `Blob`."
```

---

## Implementation Strategy

### MVP First (User Story 1 + User Story 2 + User Story 3 for Hitmo; `searchYouTubeUnified` removal)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational.
3. Complete Phase 3: `Hitmo` search.
4. Complete Phase 4: listen.
5. Complete Phase 5: download + local library.
6. Complete Phase 6: no `YouTube` Universal Search + `searchYouTubeUnified` removal.
7. **STOP and VALIDATE**: `node --check`, `git diff --check`, no `searchYouTubeUnified`, `Hitmo`, `Слушать`, `Скачать`, `renderLibrary`, reload/offline, no `YouTube`, no accidental separate `Video→MP3` changes.
8. Run Phase 7; report created artifacts + code changes.

### Incremental Delivery

1. Setup + Foundational → ready.
2. US1 → `Hitmo` search independently.
3. US2 → `Hitmo` listen independently.
4. US3 → `Hitmo` download + local library independently.
5. US4 → Universal Search no `YouTube`, `searchYouTubeUnified` removed.
6. Polish + verification.

### Scope Guardrails

- No DRM, restricted, unavailable, protected, incomplete, paid, tokenized, cookie, session, or illegal tracks.
- No source bypass; no open proxy; no arbitrary upstream URL; no `music`, `s1`, `evil`, `localhost`, IP, `http`, `javascript`, `data`, `file`, non-`.mp3`, non-Hitmo `Content-Type=video/*`; only allowed `p\d+.hitmo.net`, `d\d+.hitmo.net`, `p1`, `p2`, `d1`, `d2`, `.mp3`, `audio/mpeg`, `audio/mp3`, `audio/*`, `application/octet-stream` app-verified MP3.
- No video for `Universal Search`, `Hitmo`, `downloadUniTrack`, `saveDownloadedFile`; separate `Video→MP3` stays.
- No new cloud sync, credentials, bulk scraping, conversion, native app, big rewrite, shared `YouTube` changes.
- `Content-Length`, `Content-Disposition`, `Content-Type`, `Content-Range`, `Accept-Ranges`, `ETag`, `Last-Modified`, `Cache-Control`, `Range`, `CORS`, `OPTIONS`, `HEAD`, `GET`, `416`, `206`, `200`, `4xx`, `502`, no `Content-Length` hardcode.
- Source labels `Hitmo`; no `YouTube` Universal Search; `searchYouTubeUnified` gone; existing YouTube library records not deleted; separate `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, legacy YouTube conversion/library, `fetchYoutubeJson`, `YOUTUBE_API_BASES`, `/proxy-audio`, `/stream`, `/search`, `handleProxyAudio` unaffected.
- `safeMp3Name`, `hasMp3BlobSignature`, `hasMp3Signature`, `saveDownloadedFile`, `renderPendingSave`, `anchorSaveBlob`, `renderLibrary`, `renderTrackItem`, `renderPlayer`, `applyArt`, `prepareTrack`, `formatSize`, `formatTime`, `safe`, `load`, `save`, `db`, `STORE_TRACKS`, `STORE_BLOBS`, `UNI_STATE`, `UNI_SOURCES`, `unifiedSearch`, `renderUniTracks`, `playUniTrack`, `downloadUniTrack`, `fetchUniAudioUrl`, `fetchWithTimeout`, `setUniState`, `openUni`, `closeUni`, `cancelUniDownloads`, `render`, `cache`, `CACHE`, `music-player-v34`.

---

## Phase 8: Result Volume and Hitmo Priority Addendum

**Goal:** Remove the Universal Search global 30-track cap and make `Hitmo` results first / preferred.

**Independent Test:** With `Hitmo` and other-source results, run `test` / `Test One`; all unique results remain, every returned `Hitmo` row precedes non-Hitmo rows, `Hitmo` results sort first within the Hitmo group, duplicate artist/title keys prefer `Hitmo`, and otherwise quality ordering is preserved.

- [X] T058 [US1] Remove `.slice(0, 30)` global truncation in `app.js` `unifiedSearch`; keep existing per-source caps.
- [X] T059 [US1] Add `isHitmoTrack(track)` in `app.js`, checking `source === 'Hitmo'`, `sourceName === 'Hitmo'`, or `hitmoTrackId`.
- [X] T060 [US1] Update `app.js` duplicate handling in `unifiedSearch`: `Hitmo` replaces non-Hitmo; non-Hitmo cannot replace `Hitmo`; otherwise higher `qualityKbps` wins; preserve `Zaycev` equal-quality tie rule for non-Hitmo.
- [X] T061 [US1] Update `app.js` output sorting in `unifiedSearch`: `Hitmo` results first, `qualityKbps` descending inside `Hitmo` and remaining groups, stable tie order; no truncation.
- [X] T062 Bump `sw.js` `CACHE` `music-player-v33` → `music-player-v34`; update docs references because `app.js` changed.
- [X] T063 Browser test `http://localhost:8080/` query `test`, `Test One`, and a query with >30 unique results; verify all unique results, `Hitmo` first, `Hitmo` duplicate preference, hard reload cache `music-player-v34`, no console `Hitmo` errors.
- [X] T064 Run `node --check app.js`, `node --check cloudflare-worker/src/index.js`, `node --check sw.js`, `git diff --check`.
- [ ] T065 Re-run Spec Kit `speckit-analyze`, `speckit-converge`, `speckit-checklist` for FR-013, FR-019, FR-020, SC-009 and existing FR-001–FR-018 / SC-001–SC-008.

## Format Validation

- [ ] Every task starts with `- [ ]`.
- [ ] Task IDs are sequential `T001`…`T065`.
- [ ] Only `[P]` tasks are marked parallelizable; `[P]` tasks touch different files or have no dependencies on incomplete tasks.
- [ ] User-story phase tasks include `[US1]`, `[US2]`, `[US3]`, or `[US4]`; Setup, Foundational, Polish omit story labels.
- [ ] Every task has a clear action and exact file path.
- [ ] No sample tasks from `.specify/templates/tasks-template.md` remain.
- [ ] No new dependency, secret, DRM, restricted-track, open-proxy, arbitrary-host, `Content-Type=video/*`, `Content-Length` fake, `YouTube` Universal Search, `searchYouTubeUnified`, or unrelated `Video→MP3` change is introduced.
