# Phase 0 Research: Track rename and cover auto-load

## Decisions

### Rename interaction

- **Decision**: Use a roughly 600 ms long-press timer on touch/pointer input, plus `contextmenu` for desktop secondary-click or long hold compatibility.
- **Rationale**: Reuses existing row markup and avoids navigation or playback on ordinary taps.
- **Alternatives considered**: Permanent edit button (more visible but adds UI clutter); double-click (less discoverable on touch).

### Rename dialog

- **Decision**: Reuse the app's modal sheet pattern and prefill an input with `track.title || track.name`.
- **Rationale**: It matches current settings/lyrics overlays and gives direct keyboard editing.
- **Alternatives considered**: Browser `prompt()` (inconsistent mobile UI); inline text replacement (harder to cancel safely).

### Persistence

- **Decision**: Update `track.title` in IndexedDB and continue using the existing track ID and blob unchanged.
- **Rationale**: The Library and player already derive display names from `track.title`.
- **Alternatives considered**: Storing a separate rename map (duplicates data and can drift).

### Cover preference

- **Decision**: Persist `noipa.coverAutoLoad` in localStorage, defaulting to false because cover lookup is network activity.
- **Rationale**: It is a simple UI preference, independent of track data, and follows the existing lyrics auto-load toggle pattern.
- **Alternatives considered**: Always on (violates the user's likely need for control); IndexedDB setting (more complex for a preference).

## Resolved Unknowns

- No library or framework migration is needed.
- A blank or whitespace-only title is rejected and the original remains unchanged.
- The preference gates only future track saves; existing and in-progress cover operations are unaffected.
