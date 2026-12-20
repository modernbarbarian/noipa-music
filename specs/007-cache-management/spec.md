# Feature Specification: Cache and Lyrics Automation

**Feature Branch**: `007-cache-management`  
**Created**: 2026-12-21  
**Status**: Draft

## User Scenarios & Testing

### User Story 1 - Manage cache (Priority: P1)
The user opens **Settings → Cache** and sees the cache size excluding the media library. The user can separately remove downloaded cover art and lyrics, and remove the media library.

**Acceptance scenarios**:
1. Cache size updates after opening the page and after each removal.
2. Each destructive action requires confirmation.
3. Removing downloaded cover art preserves tracks and audio blobs.
4. Removing lyrics preserves tracks, audio blobs and cover art.
5. Removing the media library removes only library records and audio blobs while preserving unrelated cache data.

### User Story 2 - Auto-load lyrics (Priority: P1)
The user enables **Load automatically for new songs** near the lyrics action. When a new track is added, available lyrics are fetched and saved for offline use.

**Acceptance scenarios**:
1. The toggle persists across restarts.
2. Turning it off prevents automatic lyric fetching for subsequently added songs.
3. Existing songs are not modified merely by toggling the setting.

### Edge Cases
- Cache size may be unavailable in private storage mode; the UI shows a clear fallback.
- Partial deletion failures are reported and the remaining size is recalculated.
- An unavailable source leaves the track in the library and defers retrying to a later request.

## Requirements

### Functional Requirements
- **FR-001**: Settings MUST include a Cache section outside the media-library size calculation.
- **FR-002**: Cache management MUST show separate sizes for cover art and lyrics.
- **FR-003**: The interface MUST provide separate buttons to clear cover art and lyrics.
- **FR-004**: The interface MUST provide a media-library deletion action with confirmation.
- **FR-005**: The lyrics settings MUST include a persistent automatic-loading toggle.
- **FR-006**: When enabled, newly added tracks MUST be eligible for automatic lyric fetching.
- **FR-007**: Removing cached data MUST preserve any data outside the selected category.
- **FR-008**: The source picker MUST close on selection or outside press and stay inside the player.

### Key Entities
- Track record: audio metadata, optional cover art reference and optional lyrics payload.
- Cache category: cover art, lyrics or media-library records/blobs.
- App setting: persistent automatic lyrics loading preference.

## Success Criteria
- User can inspect and clear each cache category in under 10 seconds.
- Displayed sizes match the corresponding stored records within available Storage API precision.
- New tracks receive cached lyrics automatically when enabled and fetching succeeds.
- A cache category can be cleared without affecting other categories.
