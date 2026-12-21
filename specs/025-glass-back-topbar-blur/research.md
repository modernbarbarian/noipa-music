# Research: Glass Back Navigation and Topbar Blur

**Feature**: `025-glass-back-topbar-blur`

## Decision: Reuse the existing native back stack for Settings sub-sheets

- **Decision**: Settings sub-sheets should continue using `pushNativeBack()` / `removeNativeBack()` / `popNativeBack()` from `app.js`, with the new glass back button calling the same close path as the current close affordance.
- **Rationale**: The app already has a working back stack pattern used by `#songsEntry` and simple settings sheets. Reusing it avoids introducing a second navigation model and keeps browser/system back behavior consistent.
- **Alternatives considered**:
  - A separate in-app screen stack for Settings only. Rejected because it would duplicate the existing mechanism and risk drift from native back.
  - Always closing to the main Settings list. Rejected because the requested behavior is “back,” and the current architecture already supports back semantics.

## Decision: Make the Songs back control a true glass back button rather than a text label

- **Decision**: Replace the plain “Медиатека” control in the Songs view with a compact glass pill containing a chevron/back affordance and accessible label.
- **Rationale**: The current `.songs-back` style is a simple text link. The user explicitly requested replacing it with a proper button in the Songs view.
- **Alternatives considered**:
  - Keep the text and only restyle it. Rejected because it does not satisfy the request for a back button.
  - Use the system back gesture only. Rejected because the in-app button must be visible and reliable.

## Decision: Strengthen topbar blur with a visible frosted-glass treatment

- **Decision**: Increase the visual strength of the topbar backdrop blur and add a translucent tint so content behind it is visibly softened, while keeping text readable.
- **Rationale**: The user specifically commented that blur behind the panel should be added. The current topbar already has `backdrop-filter`, but the request is to make the frosted effect more apparent.
- **Alternatives considered**:
  - Full opaque topbar. Rejected because it would remove the glass feel.
  - Heavy blur with no tint. Rejected because it can look muddy on mixed content.
  - Blur only, no fallback. Rejected because the app should degrade gracefully where backdrop blur is unavailable.

## Decision: Apply one shared “glass back button” style across Settings and Songs

- **Decision**: Create or reuse a single compact glass control style so Settings sub-sheets and the Songs view stay visually consistent.
- **Rationale**: Apple-style consistency matters here; two separately tuned buttons would feel uneven.
- **Alternatives considered**:
  - Different button treatments per surface. Rejected as unnecessary visual fragmentation.
  - A full-width back bar. Rejected as too heavy for compact settings sub-sheets.

## Open Questions

- None. The implementation can proceed from the current DOM and CSS structure without additional clarification.
