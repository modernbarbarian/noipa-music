# Research: Rename Artist and Move Icon Selection

## Decision: Add a second field to the existing rename sheet

**Rationale**: Reuses existing 600 ms long-press, backdrop, escape, save, cancel, and validation behavior without introducing a second UI pattern.

**Alternatives considered**:
- Separate artist rename action: rejected because it fragments editing and adds more controls.
- Inline editing in every row: rejected because it is less reliable on touch devices and harms layout.

## Decision: Keep artist optional

**Rationale**: Existing tracks may have no artist; saving should allow an empty artist to clear an incorrect/unknown value.

**Alternatives considered**:
- Reject blank artist: rejected because it would prevent correcting unknown or missing metadata.

## Decision: Move only the existing icon row

**Rationale**: The icon selection uses existing preferences and sheet behavior; moving markup in index.html is sufficient and avoids state or storage changes.

**Alternatives considered**:
- Recreate the icon picker under Appearance: rejected because it would duplicate behavior and lose existing UI consistency.
