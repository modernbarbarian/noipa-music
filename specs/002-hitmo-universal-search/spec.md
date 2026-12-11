# Feature Specification: Hitmo Universal Search

**Feature Branch**: `002-hitmo-universal-search`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: `подключи hitmo` — add `https://music.hitmo.net/` to Universal Search; add listening and downloading; add tracks to the local library; disable `searchYouTubeUnified`. Choices confirmed: full listen/download + in-app library; no `YouTube` results in Universal Search; `3. да` accepted for removing `searchYouTubeUnified`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find Hitmo tracks in Universal Search (Priority: P1)

A user opens Universal Search, enters a track title, artist, or relevant query, and sees matching tracks from `music.hitmo.net` alongside results from currently enabled sources. `Hitmo` is a named source. Missing `Hitmo` results do not prevent results from other sources.

**Why this priority**: The source must be discoverable before listening or downloading can happen.

**Independent Test**: Search for a known available query such as `test`; at least one `Hitmo` result appears when Hitmo has a match, with title, artist, source, duration, and quality shown when available.

**Acceptance Scenarios**:

1. **Given** Universal Search is open, **When** the user enters a query with results on Hitmo, **Then** matching Hitmo tracks are shown with `Hitmo` as source.
2. **Given** Hitmo returns no matching tracks, **When** the search runs, **Then** other enabled sources can still return results.
3. **Given** Hitmo is unavailable, **When** the search runs, **Then** search does not hang or break; other sources can still return results and a clear per-source error or unavailable state is shown if practical.
4. **Given** a query shorter than the source minimum, **When** the user submits, **Then** no invalid request is sent and results are not invented.

---

### User Story 2 - Listen to a Hitmo track (Priority: P1)

A user chooses `Слушать` on a Hitmo result and listens to available audio.

**Why this priority**: Search results are useful only if the track can be played.

**Independent Test**: Choose `Слушать` on a known Hitmo result and confirm audio starts or a clear source-specific error is shown.

**Acceptance Scenarios**:

1. **Given** a Hitmo result with playable audio, **When** the user chooses `Слушать`, **Then** audio plays.
2. **Given** only a downloadable version is available, **When** `Слушать` is chosen, **Then** the app tries a safe playback alternative or shows a clear error.
3. **Given** audio cannot play, **When** playback fails, **Then** the app shows `Не удалось загрузить трек`, not a silent failure.

---

### User Story 3 - Download and add Hitmo tracks to the local library (Priority: P1)

A user chooses `Скачать` on a Hitmo result; the audio file is downloaded, added to the local library, and can be played later. For platforms that require a share sheet, the user can save the file.

**Why this priority**: The feature is not complete unless tracks become usable local library items.

**Independent Test**: Choose `Скачать` on a known Hitmo result; confirm a non-empty audio file is produced, a `Hitmo` track appears in the library, and its audio can play after reload or offline.

**Acceptance Scenarios**:

1. **Given** a Hitmo result with an available download, **When** the user chooses `Скачать`, **Then** the user receives a non-empty MP3/audio file.
2. **Given** the download succeeds, **When** rendering the library, **Then** a `Hitmo` track appears with title, artist, source, duration, size, and image when available.
3. **Given** the track has been added, **When** the user plays it without internet, **Then** the stored local audio plays.
4. **Given** a track cannot legally or technically be downloaded, **When** `Скачать` is chosen, **Then** the app explains failure and does not insert a broken library record.
5. **Given** `Скачать` succeeds, **When** saving to the device is needed, **Then** the app offers a share/save mechanism suitable for the platform.

---

### User Story 4 - Keep Universal Search free of YouTube results (Priority: P2)

Universal Search does not return `YouTube` results. The unused `searchYouTubeUnified` path is removed. Separate `Video→MP3`, legacy YouTube conversion/library functionality, and other features are unaffected unless separately requested.

**Why this priority**: The requested source set should be explicit and not accidentally reintroduce stale `YouTube` results.

**Independent Test**: Search common queries; results have no `YouTube` source. Search `searchYouTubeUnified`; no call site or registration remains in Universal Search.

**Acceptance Scenarios**:

1. **Given** Universal Search, **When** any query runs, **Then** `YouTube` is not registered as a source.
2. **Given** `searchYouTubeUnified`, **When** checking call sites, **Then** no Universal Search registration or call remains.
3. **Given** other app features use `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, or legacy YouTube conversion, **When** testing Universal Search changes, **Then** those unrelated features are not removed.

### Edge Cases

- Empty query, whitespace-only query, very short query, query with punctuation, case differences, leading/trailing spaces, or non-English query.
- Hitmo returns no `items`, missing `download`, missing `play`, missing `image`, missing `version`, missing `artist`, missing `title`, missing `duration`, or `imageInfo.imageUrl = null`.
- Hitmo request times out, returns non-200, returns invalid data, returns malformed audio, returns empty audio, or returns `Content-Type` other than audio.
- Track is DRM-protected, unavailable, restricted, incomplete, already present, or lower/higher quality than a duplicate from another source.
- Same artist/title appears on Hitmo and another source; `Hitmo` wins; otherwise best available quality is chosen using existing rules.
- Audio URL is inaccessible, redirects, has incorrect range support, is too large, or changes between search and download.
- Saved track has special characters in artist/title; downloaded filename is safe.
- Service Worker returns stale app assets; cache version is bumped.
- `YouTube` records already exist in the user's local library; Universal Search does not query `YouTube`, but existing library records are not accidentally deleted.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Universal Search MUST include `music.hitmo.net` as a `Hitmo` source.
- **FR-002**: `Hitmo` results MUST show title, artist, source, duration, and bitrate/quality when provided; version, size, artwork, artist links, and source link are optional enhancements.
- **FR-003**: Search MUST query Hitmo for relevant tracks and MUST NOT invent results.
- **FR-004**: `Hitmo` search failures MUST NOT break other Universal Search sources.
- **FR-005**: Users MUST be able to listen to playable Hitmo tracks.
- **FR-006**: Users MUST be able to download available Hitmo tracks as non-empty audio files.
- **FR-007**: Users MUST be able to add downloaded Hitmo tracks to the local in-app library.
- **FR-008**: Added Hitmo tracks MUST include title, artist, source, duration, size, type, added time, `Hitmo` source id, image when available, and stored local audio.
- **FR-009**: Added Hitmo tracks MUST play from local stored audio without internet when already downloaded.
- **FR-010**: `Скачать` MUST also preserve the existing behavior of saving/downloading the audio file, including platform-appropriate share sheet behavior.
- **FR-011**: Failed downloads MUST NOT create broken or empty library records.
- **FR-012**: Audio MUST NOT include video; protected, unavailable, or legally restricted tracks MUST NOT be downloaded; the app MUST NOT bypass DRM or other technical restrictions.
- **FR-013**: Duplicate tracks MUST use existing artist/title normalization. `Hitmo` results MUST take priority; duplicates that remain MUST use best-quality selection; `Hitmo` `bitrate`/quality MUST be considered.
- **FR-014**: Universal Search MUST NOT register or return `YouTube` results.
- **FR-015**: `searchYouTubeUnified` MUST be removed if it has no callers; separate `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, legacy YouTube conversion/library, and other `YouTube` code outside Universal Search MUST NOT be removed without separate request.
- **FR-016**: Currently enabled sources `Internet Archive`, `Zaycev`, `SoundCloud`, `Bandcamp`, `Openverse`, and `Hitmo` MUST remain independently fault-tolerant.
- **FR-017**: Application assets changed by this feature MUST invalidate stale cached versions, for example by bumping the Service Worker cache version.
- **FR-018**: User-facing labels and accessibility text MUST mention `Hitmo`; `YouTube` MUST NOT be listed as a Universal Search source.
- **FR-019**: Universal Search MUST NOT truncate results to a 30-track global limit; every unique result returned by enabled sources MUST remain available.
- **FR-020**: `Hitmo` results MUST be sorted first in Universal Search. Results within the `Hitmo` group and within the remaining results MUST retain deterministic ordering; `Hitmo` results MUST NOT be hidden by other sources.

### Key Entities

- **Hitmo track**: external audio result identified by Hitmo id/file id; includes title, artist, version, duration, bitrate, size, playable URL, downloadable URL, artwork, and artist/source links when available.
- **Local library track**: persisted local record with `Hitmo` source fields, title, artist, source, duration, size, type, added time, image, id, queue membership, and local audio blob reference.
- **Local audio blob**: downloaded non-empty audio content stored locally for offline playback.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A known Hitmo query returns matching `Hitmo` results when Hitmo has results, within the existing per-source timeout.
- **SC-002**: 95% of known playable Hitmo samples can start listening or show a clear source-specific error; no failure is silent.
- **SC-003**: Known downloadable Hitmo samples produce non-empty local audio and a visible local library record.
- **SC-004**: Downloaded Hitmo tracks can be played after reload or offline.
- **SC-005**: Hitmo failure does not reduce results from other sources.
- **SC-006**: No `YouTube` source appears in Universal Search; `searchYouTubeUnified` has no remaining call site if removed.
- **SC-007**: Existing `Internet Archive`, `Zaycev`, `SoundCloud`, `Bandcamp`, `Openverse`, `Video→MP3`, library, and playback checks still pass.
- **SC-008**: Syntax checks `node --check app.js`, `node --check cloudflare-worker/src/index.js`, and `git diff --check` pass.
- **SC-009**: Universal Search returns all unique results (no global 30-track truncation); when both Hitmo and other-source results exist, every returned `Hitmo` result appears before every non-Hitmo result, with `Hitmo` results not removed by a global result-count limit or non-Hitmo quality.

## Assumptions

- The user requests best-effort integration with `music.hitmo.net`; no documented official Hitmo API has been confirmed.
- Tracks requested by the user are authorized for personal use; unavailable, protected, or legally restricted tracks are not downloaded.
- `music.hitmo.net` query `test`, including Hitmo `fileId=6188179`, `title=Test`, `artist=Test`, `duration=290`, `bitrate=128`, `size=4639872`, playable/downloadable URLs, can be used as a smoke sample when still available.
- Hitmo may expose only an internal web search page rather than a stable public API; implementation must tolerate changes and avoid relying on secrets.
- `MP3` / `audio/mpeg` is acceptable output; if Hitmo provides another legal audio format, conversion is out of scope unless separately requested.
- `Download + Listen + Library` are in scope; native browser-only download without in-app library is insufficient.
- `Скачать` in current Universal Search saves/downloads a file and adds to library; preserve that combined behavior.
- Local library uses existing persistence and playback; no new account, cloud sync, or external database is required.
- No `Hitmo` username, password, cookie, token, or session credential is requested.
- No copyrighted library transfer, bulk scraping, or source bypass is requested.
