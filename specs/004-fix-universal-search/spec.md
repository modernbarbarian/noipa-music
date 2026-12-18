# Feature Specification: Fix Universal Search

**Feature Branch**: `004-fix-universal-search`

**Created**: 2026-12-16

**Status**: Draft

**Input**: User description: "перестало работать. ru.hitmox.net не зеркало на music.hitmo.net, а другой сайт. пусть поиск идет и по нему тоже. без функции зеркала. почини поисковик."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Search responds quickly from working sources (Priority: P1)

A listener opens the Universal Search plugin, types a query and sees relevant results in seconds instead of waiting for dead services. Sources that do not answer are skipped without blocking the rest.

**Why this priority**: Search currently takes about 20 seconds, several sources always fail, and the proxy backend was completely unreachable — the feature was effectively broken.

**Independent Test**: Search for a common query and measure time to first results and whether any single failing source delays the batch.

**Acceptance Scenarios**:

1. **Given** the search field is empty, **When** the listener submits a query, **Then** the first batch appears and no source can block it for more than a few seconds.
2. **Given** a source is unreachable or returns an error, **When** the batch is assembled, **Then** the listener sees results from the remaining sources and a neutral note about skipped sources.
3. **Given** all sources fail, **When** the batch ends, **Then** the listener sees an actionable error with a retry action and no endless loading state.

---

### User Story 2 - HitmoX is an independent catalogue (Priority: P1)

The listener's query is also sent to the separate HitmoX site (`ru.hitmox.net`), whose tracks appear in the same results list with their own source label. It is not treated as a backup of another catalogue.

**Why this priority**: The user explicitly asked for HitmoX to be searched as its own source; its current integration fails on the deployed backend.

**Independent Test**: Search on the deployed backend and confirm tracks labelled HitmoX are present alongside Hitmo tracks.

**Acceptance Scenarios**:

1. **Given** the HitmoX site is reachable, **When** the listener searches, **Then** HitmoX tracks are included in the merged results.
2. **Given** HitmoX returns no parseable page, **When** the merge happens, **Then** other sources still deliver results and HitmoX is reported as unavailable, not as a mirror.
3. **Given** a HitmoX track is played or downloaded, **When** the request is proxied, **Then** the audio URL is accepted and streamed with correct CORS headers.

---

### User Story 3 - Artist and band queries surface the artist first (Priority: P2)

When the listener types a band name or artist name (for example "кино" or "nirvana"), the artist/band card appears above track results instead of a song whose letters merely resemble the query.

**Why this priority**: Smart intent was requested in the previous iteration but is inert when only one source answers.

**Independent Test**: Search a known band name and check the first block is an artist card; search a specific song title and check track results remain first.

**Acceptance Scenarios**:

1. **Given** an exact band name, **When** results are ranked, **Then** an artist card is the first element and similar tracks follow.
2. **Given a specific song title, **When** results are ranked, **Then** exact track matches remain first and artist cards are not forced to the top.

---

### User Story 4 - Infinite 30-track batches keep working (Priority: P3)

Scrolling to the end of a batch appends 30 more unique tracks until sources are exhausted.

**Why this priority**: This is existing behaviour from feature 003 that must not regress while sources are fixed.

**Independent Test**: Scroll through several batches and confirm 30 unique items per batch and a final end state.

**Acceptance Scenarios**:

1. **Given** the first batch is shown, **When** the listener reaches the end, **Then** 30 more unique tracks are appended.
2. **Given all sources are exhausted, **When** the listener reaches the end, **Then** a final marker appears and no further requests are made.

### Edge Cases

- The proxy backend itself is unreachable: search must fail fast with a readable message, not spin forever.
- A third-party API rejects parameters (for example a page-size limit): the client must degrade to supported values instead of dropping the whole source.
- A catalogue returns podcasts or non-music items: they must not pollute music results.
- A catalogue blocks browser cross-origin requests: it must either be proxied or removed from the live source list.
- HitmoX parsing works only through a translation proxy: audio links from the proxied page must still resolve to playable/downloadable files.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every remote source MUST enforce its own timeout (a few seconds) so one slow source cannot delay a batch.
- **FR-002**: Failed sources MUST be counted and reported neutrally; the search MUST continue with the remaining sources.
- **FR-003**: HitmoX MUST be requested as an independent source, with its own label, and MUST NOT be described as a mirror in user-facing text.
- **FR-004**: HitmoX MUST be reachable from the deployed proxy backend, including via a translation/proxy path when the catalogue blocks cloud hosts.
- **FR-005**: Openverse requests MUST use a page size accepted for anonymous access.
- **FR-006**: Internet Archive requests MUST be limited to audio items.
- **FR-007**: Sources that cannot be read from a browser MUST be proxied by the backend or excluded from the live list.
- **FR-008**: Ranked results MUST place an artist card first when the query confidently names a band or artist.
- **FR-009**: Batch loading MUST append 30 unique tracks per batch and MUST stop with a clear end state when sources are exhausted.
- **FR-010**: When all sources fail, the UI MUST show an error with a retry action and MUST not leave a perpetual loading state.

### Key Entities

- **Search source**: an independent catalogue with a name, a request adapter, an availability state and a timeout.
- **Ranked result**: a track or artist card with an exactness tier, a match score and a stable de-duplication key.
- **Batch**: up to 30 unique items appended to the current result list.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: First results appear within 5 seconds for a typical query on a normal connection.
- **SC-002**: At least three independent sources deliver results for common Western and Russian queries.
- **SC-003**: HitmoX tracks appear in deployed searches for at least half of common queries when the site is up.
- **SC-004**: A band-name query shows an artist card in the first position in at least 90% of tested cases.
- **SC-005**: No search request leaves the interface in a loading state longer than 8 seconds.
- **SC-006**: Scrolling produces consecutive batches of 30 unique tracks until exhaustion.

## Assumptions

- The existing proxy backend remains the single network intermediary for sources that need cross-origin access.
- The user has network access to the proxy backend; if the backend host is blocked, a different host is out of scope for this fix.
- HitmoX audio files remain playable through the existing proxy path.
- Batch size and ranking intent rules from feature 003 are retained.
