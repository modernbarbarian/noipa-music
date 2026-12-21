# Research: Newest-First Library and Compact Auto Theme Label

## Decision 1: Sort canonical library state on load

**Decision**: Sort `state.tracks` in `loadLibrary()` by addition timestamp descending, normalizing missing or invalid values to `0`.

**Rationale**: `filteredTracks()`, the quick songs overview, and the play queue all consume `state.tracks`, so one canonical newest-first order keeps every library-derived list consistent. Sorting display-only avoids rewriting persisted records and preserves compatibility with existing libraries and the `addedAt` batches assigned on import. JavaScript's stable sort keeps equal-timestamp records deterministic.

**Alternatives considered**:
- Sorting only the rendered songs list: quick songs and playback queue would disagree with the songs view.
- Rewriting timestamps on load: unnecessary data mutation and risk for legacy records.
- Adding a user-facing sort control: outside the requested scope.

## Decision 2: Shorten the automatic theme segment label and prevent wrapping

**Decision**: Change the visible label to "Авто" and apply `white-space: nowrap` to `.theme-segment`.

**Rationale**: The theme selector uses three equal-width columns; "Автоматическая" overflows at narrow widths, while "Авто" matches the concise Russian labels "Дневная"/"Ночная". Non-wrapping keeps any label on one line and respects the fixed button height. No JS or ARIA changes are required because behavior is keyed by `data-theme-choice="auto"`.

**Alternatives considered**:
- Reducing font size only: would not reliably fit the long word at 320 px and would make all options less readable.
- Allowing wrapping/ellipsis: hides meaning or breaks button alignment; shortening is explicit user request.

## Decision 3: Refresh the offline shell cache

**Decision**: Bump the service worker cache version after updating `index.html` and `styles.css`.

**Rationale**: The app is a PWA and caches its shell; without a version bump, installed clients can continue serving the previous theme label and styles.

**Alternatives considered**:
- Leaving the cache version unchanged: users could see stale markup until cache expiry.
- Network-first redesign: broader change outside this small feature.
