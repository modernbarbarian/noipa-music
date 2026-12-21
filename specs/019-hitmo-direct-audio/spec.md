# Feature Specification: Hitmo Direct-First Audio

**Feature Branch**: `019-hitmo-direct-audio`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "есть проблемы с прослушиванием и скачиванием. долгое ожидание. можно ли сделать на прямую через приложение? давай попробуем"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Fast Hitmo playback (Priority: P1)

A user opens search results from Hitmo or HitmoX and taps Play. The app starts playback from the source's direct audio address as soon as the browser can stream it, instead of waiting for a proxy to read the entire file first.

**Why this priority**: Playback is the most frequent action and currently has the longest visible wait because audio is fully buffered by the proxy before it reaches the player.

**Independent Test**: Search for a track from Hitmo or HitmoX, play it in a browser connected to the internet, and verify audio begins without waiting for the full file transfer. Disconnect or block the direct host and verify playback falls back to the existing proxy.

**Acceptance Scenarios**:

1. **Given** a Hitmo result with a valid direct audio address, **When** the user taps Play, **Then** the player starts streaming directly from that address without an extra full-file preload.
2. **Given** a HitmoX result with a valid direct audio address, **When** the user taps Play, **Then** the player tries direct streaming first, then the proxy if direct playback fails.
3. **Given** direct playback fails, stalls, or reports an error, **When** the fallback threshold is reached, **Then** the app retries through the existing proxy without requiring the user to repeat the action.
4. **Given** the visualizer's audio analysis cannot read a cross-origin stream, **When** direct playback is active, **Then** audio playback continues and the visualizer degrades gracefully instead of breaking playback.
5. **Given** direct and proxy playback both fail, **When** fallback is exhausted, **Then** the user sees the existing clear "could not load track" message.

---

### User Story 2 - Faster Hitmo downloads (Priority: P2)

A user downloads a Hitmo or HitmoX track. The app first tries a direct browser transfer when the source permits it; otherwise it uses the proxy without an unnecessary preflight wait, and reports clear progress.

**Why this priority**: Downloads are less frequent than playback but currently pay an extra preflight delay and full buffering before the file appears.

**Independent Test**: Download a Hitmo track and a HitmoX track, observe start latency, verify a valid MP3 lands in the media library, and verify fallback occurs when direct transfer is not permitted.

**Acceptance Scenarios**:

1. **Given** a direct audio address that allows browser transfer, **When** the user taps Download, **Then** the app obtains the file directly and saves it to the media library with the existing validation.
2. **Given** a direct address that does not allow browser transfer, **When** the user taps Download, **Then** the app falls back to the proxy without an extra HEAD preflight delay and reports progress.
3. **Given** the proxy cannot deliver the file and a direct address exists, **When** the existing proxy transfer fails, **Then** the user is offered/started the browser-native direct download and the app reports that the download started in the browser.
4. **Given** HitmoX direct and proxy delivery both fail, **When** fallback is exhausted, **Then** the app searches equivalent tracks in working catalogs as before.

---

### Edge Cases

- Direct audio host is unavailable, times out, redirects to an unexpected host, or returns HTML/JSON instead of audio.
- Direct playback starts but stalls after several seconds with no progress; the app must move to proxy fallback.
- Cross-origin audio plays without exposing analysis data to the visualizer.
- HitmoX direct URL redirects to its audio CDN and may require a specific referrer or reject browser access.
- Browser blocks cross-origin blob download or direct link download.
- Service worker/cache or offline library playback must remain unchanged for already-downloaded files.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST prefer direct audio addresses for playback of Hitmo and HitmoX search results when a direct address is present.
- **FR-002**: Direct playback MUST fall back automatically to the existing proxy on error, rejection, or a bounded startup/stall timeout without user action.
- **FR-003**: HitmoX playback MUST try its direct address, then proxy delivery, then existing equivalent-track fallback search in working catalogs.
- **FR-004**: Playback MUST NOT be blocked by visualizer analysis; if cross-origin analysis is unavailable, audio MUST continue and the visualizer MUST show its existing fallback state.
- **FR-005**: Downloads MUST first attempt direct browser transfer when permitted; if direct transfer is unavailable, the app MUST fall back to proxy delivery.
- **FR-006**: The app MUST remove unnecessary preflight latency before proxy download transfer while keeping existing audio validation and library persistence.
- **FR-007**: If proxy download fails and a direct address exists, the app MUST start/link a browser-native direct download and report that outcome.
- **FR-008**: Existing fallback search for unavailable HitmoX audio and existing error messages MUST remain available.
- **FR-009**: Search behavior MUST remain proxy-based and unchanged; all existing search ranking, deduplication, and offline library rules MUST continue to hold.

### Key Entities

- **Direct audio address**: The play/download address returned with a search result, associated with its source host and fallback eligibility.
- **Playback attempt**: A single source attempt (direct or proxy) with timeout/error state used to decide fallback.
- **Download result**: Either a validated audio file stored locally or a browser-native download outcome reported to the user.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For tracks whose direct host is reachable, playback begins without waiting for the complete file to be transferred; the user sees audio start or a fallback transition within 5 seconds of tapping Play.
- **SC-002**: No extra download preflight request is required before the proxy download request starts.
- **SC-003**: Direct-to-fallback behavior works for both Hitmo and HitmoX search results when the direct host is blocked.
- **SC-004**: Existing test suite and added tests for direct/proxy selection and fallback pass with zero failures.
- **SC-005**: Existing downloaded-library playback remains unaffected and no search regression is introduced.

## Assumptions

- Search remains through the existing proxy because direct browser search is blocked by source CORS/policies.
- Direct media playback is allowed by HTML audio elements for reachable hosts; direct blob download depends on source CORS and therefore has a proxy fallback.
- A bounded direct attempt timeout of a few seconds is acceptable to preserve responsiveness.
- Existing proxy, library storage, MP3 validation, and search ranking remain the source of truth for fallback behavior.
