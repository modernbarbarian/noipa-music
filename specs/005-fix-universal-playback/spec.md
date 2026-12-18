# Feature Specification: Fix Universal Search Playback and Downloads

**Feature Branch**: `005-fix-universal-playback`

**Created**: 2026-12-18

**Status**: Draft

**Input**: User description: "проверь почему нельзя слушать и скачивать из результатов поиска"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every displayed search result plays and downloads (Priority: P1)

A listener searches in Universal Search, picks any result and presses "Слушать" or "Скачать". Audio starts or the MP3 download completes and is saved to the local library.

**Why this priority**: The primary purpose of search results is listening and downloading; currently several result sources return dead or stalled audio.

**Independent Test**: Search for a common query, then play and download results from Hitmo, Zaycev, Internet Archive and Openverse.

**Acceptance Scenarios**:

1. **Given** a Hitmo result is shown, **When** the listener presses Play, **Then** audio starts from the beginning and can play through the whole track.
2. **Given** a Hitmo result is shown, **When** the listener presses Download, **Then** the complete MP3 is fetched, validated and added to the library without hanging.
3. **Given** an Internet Archive result is shown, **When** the listener presses Play or Download, **Then** the actual audio file of that archive item is used, not a non-existent placeholder file name.
4. **Given** a Zaycev or Openverse result is shown, **When** the listener presses Play or Download, **Then** playback and download still work.

---

### User Story 2 - Unavailable source audio falls back or fails clearly (Priority: P1)

When a result's own audio host is unreachable, the app tries to find the same track in another working catalogue before giving up, and never leaves the user with a silent hang.

**Why this priority**: HitmoX search results are visible but their audio host is currently unreachable; dead results without feedback look like a broken search.

**Independent Test**: Play and download a HitmoX result whose song exists in Hitmo/Zaycev; playback/download succeeds via the working source. Try a result with no working source and confirm a readable error and restored buttons.

**Acceptance Scenarios**:

1. **Given** a HitmoX result whose audio host is unreachable, **When** the listener plays it, **Then** the app resolves an equivalent track from a working source and plays it.
2. **Given** no equivalent playable track exists, **When** playback or download finishes failing, **Then** a clear unavailable message is shown within the source timeout and controls are re-enabled.
3. **Given** the user presses Download multiple times, **When** a download is already active, **Then** only one download runs for that track.

---

### User Story 3 - Existing search ranking and batching are preserved (Priority: P2)

Fixing playback and downloads must not change result ordering, artist cards, de-duplication or 30-item endless batches.

**Why this priority**: These behaviours were requested in previous iterations and must not regress.

**Independent Test**: Run the search ranking tests and search in the browser for an artist and a song query.

**Acceptance Scenarios**:

1. **Given** any query, **When** results are loaded, **Then** ranking tiers, artist cards and 30-item batches behave as before.
2. **Given** an Internet Archive item has no public audio files, **When** results are formed, **Then** that item is excluded instead of producing a dead button.

### Edge Cases

- Worker upstream audio returns a redirect to an allowed CDN, HTTP 416 range or HEAD request.
- Audio file is several megabytes and the connection is slow; the complete file must arrive, not stop after ~20 KB.
- Archive metadata is temporarily unavailable or rate-limited: that row is skipped without blocking other sources.
- Archive metadata contains FLAC/OGG/MP3 derivatives and private files: only public playable audio is selected, preferring MP3.
- HitmoX fallback search times out or returns unrelated tracks: only a normalized title/artist match is accepted; otherwise show unavailable.
- Service worker client cache is stale after app.js changes: bump cache version.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Hitmo/HitmoX proxy MUST return the complete upstream audio body for GET, preserve status (including 206/416), Content-Type, Content-Length, Content-Range, Accept-Ranges, redirect handling, CORS headers and HEAD support.
- **FR-002**: Internet Archive results MUST use the real public audio file URL from item metadata; items without a public audio file MUST be excluded.
- **FR-003**: When a HitmoX track's original audio host is unavailable, the app MUST attempt an equivalent track from working sources (Hitmo and Zaycev first) before reporting failure.
- **FR-004**: Equivalent-track matching MUST require normalized title and artist similarity, not merely a shared search result.
- **FR-005**: Playback and download errors MUST show a clear localized message and leave no button permanently disabled or loader active.
- **FR-006**: Downloaded audio MUST keep existing validation: non-empty blob, non-text/video/JSON content type, and MP3 signature check for Hitmo/HitmoX sources.
- **FR-007**: Existing Universal Search ranking, de-duplication, artist cards and batch loading MUST remain unchanged.
- **FR-008**: The deployed Worker MUST serve full audio for the tested Hitmo result and range request.

### Key Entities

- **Playable result**: a search result with a title, artist, source, source-specific audio reference and an actually resolvable audio URL.
- **Archive audio file**: a public file in an Internet Archive item metadata listing with a playable audio format.
- **Fallback track**: an equivalent track found in a working source for a result whose original host is unavailable.

## Success Criteria *(mandatory)*

- **SC-001**: 100% of tested Hitmo results play and download fully through the deployed proxy without stalling.
- **SC-002**: At least 90% of Internet Archive results (for common music queries) resolve to existing public audio files; no displayed IA result returns 404 for its primary audio URL.
- **SC-003**: HitmoX results with equivalents in Hitmo or Zaycev play/download successfully via fallback in manual tests.
- **SC-004**: A failed result shows an error within 10 seconds and buttons are restored.
- **SC-005**: Existing search ranking tests pass and search still shows 30 unique items per batch.

## Assumptions

- The existing Cloudflare Worker hostname stays the same and is deployed from `cloudflare-worker/`.
- HitmoX's own audio host may remain unreachable; fallback to working catalogues is acceptable to deliver the track.
- Zaycev and Openverse endpoints and CORS behaviour are unchanged.
- No new accounts, API keys or DRM workarounds are introduced.
