# Data Model: Sheet and History Interactions

## Rename Sheet

- Title input: existing track title, 1–180 trimmed characters.
- Artist input: existing track artist, 0–180 trimmed characters.
- Track ID: identifies one IndexedDB track.
- Save operation: writes title and artist only; preserves blob, cover, duration, ID, and all unrelated fields.
- Cancel/close/backdrop: no write.

## Universal Search History Item

- Value: non-empty search query string.
- Storage: existing localStorage key with a maximum of 12 entries.
- Removal: filter the selected exact query, persist the remaining array, rerender chips.
- Ordinary tap: unchanged search behavior.
- Long press: 600 ms, then immediate removal; subsequent click is suppressed.
