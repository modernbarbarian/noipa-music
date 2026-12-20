# Research: Sheet and History Interactions

## Decision 1: Rename sheet uses the player presentation pattern

**Decision**: Rebuild the rename view as a full-screen animated presentation like `#nowPlaying`, with a close control and a compact editor surface instead of the settings-sheet `.settings-sheet` layout.

**Rationale**: The requested reference is the existing player view that opens from cover/text-source interactions. Reusing the established full-screen player animation and close behavior gives a consistent interaction model.

**Alternatives considered**:
- Keep the existing settings bottom-sheet: rejected because it does not match the requested player presentation.
- Create a new generic modal system: rejected as unnecessary; the app already has stable full-screen and sheet patterns.

## Decision 2: Long press uses 600 ms pointer and timer behavior

**Decision**: Attach pointerdown/pointerup/pointerleave/pointercancel handlers plus a 600 ms timer to each history chip, and suppress the following click after successful removal.

**Rationale**: Pointer events cover touch and mouse interaction consistently. Existing track long-press behavior already uses 600 ms and provides a familiar gesture.

**Alternatives considered**:
- `contextmenu` only: rejected because touch users may not receive a reliable context-menu event.
- Hold-and-confirm UI: rejected because the user selected immediate removal.

## Decision 3: Remove exactly one persisted history item

**Decision**: Filter the selected query string out of the existing localStorage history, deduplicate remaining values, persist the updated array, rerender history, and suppress the pending click.

**Rationale**: This preserves existing storage format and removes only the selected chip.
