# Data Model: Newest-First Library and Compact Auto Theme Label

## Library Track

Existing local record; no schema changes.

| Field | Type | Relevance |
|-------|------|-----------|
| `addedAt` | number (epoch ms) or missing | Sort key for library order; newer values appear first |
| `id` | string | Stable identity used for playback and row identity |
| `title`, `name`, `artist` | strings | Display fields only; unaffected by sorting |

### Ordering rules

- Primary order: `addedAt` descending (newest first).
- Missing, null, or non-finite `addedAt` is treated as `0` (oldest).
- Ties preserve the order returned by storage (stable sort).
- Sorting is display/state order only; records are not modified or re-saved.

## Theme Option

Existing settings choice; no storage changes.

| Field | Type | Relevance |
|-------|------|-----------|
| `data-theme-choice` | `"light" \| "dark" \| "auto"` | Selector key; unchanged |
| visible label | string | Automatic option changes from "Автоматическая" to "Авто" |
| `aria-checked` | boolean attribute | Existing selected-state indicator; unchanged |
| stored theme preference | localStorage value | Existing `"auto"` value; unchanged |

### Validation rules

- Exactly one of the three theme options exposes the selected state at a time.
- The automatic label must remain on one line and fully visible at a 320 px viewport.
