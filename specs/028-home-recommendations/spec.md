# Feature Specification: Home recommendations from the local library

**Feature Branch**: `main`

**Created**: 2026-12-25

**Status**: Implemented

**Input**: User description: "В разделе Главная создай окно рекомендаций. Будет основываться на треках из медиатеки пользователя, по типу как в Яндекс Музыке и Spotify. Источник песен — HitmoX."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Discover HitmoX tracks based on the library (Priority: P1)

A user with tracks in the local library opens «Главная» and sees a «Для вас» recommendation shelf plus artist-related shelves such as «Потому что вы слушаете {исполнитель}». The user can play a recommended track immediately or add it to the library.

**Why this priority**: This is the primary value of the feature and the minimum useful slice.

**Independent Test**: Seed a library with several artist/title pairs, open «Главная» with a mocked HitmoX response, and verify the shelves contain valid, deduplicated HitmoX tracks that exclude everything already in the library.

**Acceptance Scenarios**:

1. **Given** a non-empty library and no cached recommendations, **When** the user opens «Главная», **Then** a loading state is shown, HitmoX is queried using library-derived seeds, and recommendation shelves render.
2. **Given** a recommended track, **When** the user presses «Слушать», **Then** the existing player attempts to stream that HitmoX track and reports an error if playback fails.
3. **Given** a recommended track, **When** the user presses «В медиатеку», **Then** the existing download-and-save flow adds the track to the local library and it disappears from the recommendation shelves.
4. **Given** recommendations that include a track already present in the library, **When** shelves are built, **Then** that track is excluded.

---

### User Story 2 - Fast repeat visits and controlled refresh (Priority: P2)

A returning user opens «Главная» and immediately sees the previous recommendation feed from cache. They can press «Обновить», see a loading indicator, and receive a newly fetched feed.

**Why this priority**: Avoids repeated HitmoX requests, gives an instant experience, and lets users ask for fresh recommendations.

**Independent Test**: Populate a valid cache and verify it renders without network calls; expire the cache or press refresh and verify a new request is made and the cache is replaced.

**Acceptance Scenarios**:

1. **Given** a valid cached feed, **When** the user opens «Главная», **Then** the cached shelves appear without waiting for network.
2. **Given** the user presses «Обновить», **When** the request succeeds, **Then** a fresh feed replaces the old one and is cached.
3. **Given** an expired cache and unavailable HitmoX, **When** loading fails, **Then** a clear error with «Повторить» is shown.

---

### User Story 3 - Graceful empty and partial states (Priority: P3)

A user with an empty library, a partially failing HitmoX search, or no matching tracks still sees a usable screen.

**Why this priority**: Recommendation requests are an external dependency and the library can be empty, especially on first launch.

**Independent Test**: Render «Главная» with an empty library, with partial query failures, with all queries failing, and with empty HitmoX results; verify the respective state is shown.

**Acceptance Scenarios**:

1. **Given** an empty library, **When** the user opens «Главная», **Then** no network request is sent and an explanation with a button to open «Медиатека» is shown.
2. **Given** some seed queries fail and others return tracks, **When** loading completes, **Then** the available shelves are shown with a non-blocking partial-failure note.
3. **Given** all seed queries fail or return no valid tracks, **When** loading completes, **Then** an empty/error state with a retry action is shown.

### Edge Cases

- Library tracks may lack artist or title metadata; such tracks MUST NOT produce invalid seed queries.
- A recommendation missing a title or with no valid audio URL MUST be discarded.
- Duplicate tracks from different seed queries MUST collapse to one library key and keep the highest-scoring occurrence.
- A user can add a recommended track while another download is in progress; existing download controls MUST keep working.
- Switching tabs or refreshing again while a request is in flight MUST NOT allow an older response to overwrite the newer feed.
- Cached recommendations MUST be filtered against the current library so a previously added or removed track is respected.
- Browser storage may be unavailable or contain corrupted JSON; recommendations MUST still load from the network.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The «Главная» tab MUST replace the «В разработке» placeholder with a recommendations screen.
- **FR-002**: Recommendations MUST be derived only from tracks in the local library: most frequent/recent artists and meaningful title keywords.
- **FR-003**: The app MUST query only the HitmoX source through the existing `/hitmo-search?...&source=hitmox` flow.
- **FR-004**: The app MUST limit seed queries (maximum 6), run concurrent queries (maximum 2), and not send the full library.
- **FR-005**: The feed MUST include a mixed «Для вас» shelf, artist shelves titled «Потому что вы слушаете {исполнитель}», and a keyword-based «Больше в вашем стиле» shelf when data exists.
- **FR-006**: Recommendations MUST exclude tracks already in the library, invalid tracks, duplicates, and MUST limit same-artist repetition per shelf.
- **FR-007**: Each recommendation MUST provide «Слушать» using the existing playback path and «В медиатеку» using the existing save/download path.
- **FR-008**: The app MUST cache the latest valid feed in localStorage for 24 hours, with manual refresh that bypasses and replaces the cache.
- **FR-009**: The app MUST render cached results, loading skeleton, partial failure, error/retry, empty results, and empty-library states.
- **FR-010**: The screen MUST work in both dark and light themes and on iPhone PWA widths without horizontal page overflow.
- **FR-011**: A service-worker cache version bump MUST deliver the new home screen assets to installed PWAs.
- **FR-012**: Recommendation logic MUST live in a testable pure module and be covered by Node unit tests.

### Key Entities

- **Library track**: A local record with at least `title` and `artist`, optionally `addedAt`, `duration`, and identifiers.
- **Recommendation profile**: Aggregated artist and keyword seeds with weights derived from the library.
- **Seed query**: A bounded HitmoX search request with a type (`artist` or `keyword`), query text, and weight.
- **Candidate track**: A normalized HitmoX item ranked by seed match, result position, and metadata quality.
- **Recommendation feed**: Ordered shelves of deduplicated candidate tracks, with a version and cache timestamp.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- With a non-empty library and successful HitmoX response, opening «Главная» shows at least one recommendation shelf containing 1–12 valid tracks per shelf.
- No track already present in the library appears in any shelf (100% exclusion by normalized artist/title key).
- At most 6 search queries are issued per refresh, with at most 2 in flight, and no query exceeds the existing worker timeout behavior.
- A valid cached feed renders without network requests and expires after 24 hours.
- Unit tests cover profile generation, query bounds, invalid/duplicate/library filtering, ranking/diversity, cache read/write/expiry, and partial failures.
- On a 390 px viewport, the home screen has no horizontal document overflow and the bottom navigation/mini-player remain usable.

## Assumptions

- «Окно рекомендаций» means a persistent recommendations section inside the existing «Главная» tab, not a modal window.
- HitmoX search returns enough metadata for streaming/downloading through the existing universal-search pipeline.
- Full Spotify-style collaborative filtering and true similar-artist graph are out of scope; the MVP uses explainable local heuristics based on the user's library.
- Recommendations require network access on refresh; previously saved library tracks remain fully offline.
- Only derived search terms leave the device; no library contents or identifiers are uploaded.
