# Research

## Decision: Category sizing

**Decision**: Calculate cover-art cache by track records whose `image` value is a local/remote cover payload, lyrics cache by track records containing `lyrics`, and media-library size from the `tracks` and `blobs` stores. The general cache total excludes `tracks` and `blobs` used as media-library data.

**Rationale**: These categories already map to existing fields and stores, avoiding duplicate cache storage.

**Alternatives considered**: A dedicated cache store was rejected because it would duplicate data and complicate consistency.

## Decision: Automatic lyrics preference

**Decision**: Store a boolean in localStorage and trigger a fetch only after a newly added track record is saved.

**Rationale**: It is a small persistent UI preference and does not require database migration.

**Alternatives considered**: Scanning the whole library on startup was rejected as unnecessary and potentially network-heavy.

## Decision: Deletion confirmation

**Decision**: Use a native confirmation dialog before each destructive category action.

**Rationale**: It is reliable in static/PWA contexts and prevents accidental loss.

**Alternatives considered**: Custom modal sheets would add state and UI complexity with no functional advantage.
