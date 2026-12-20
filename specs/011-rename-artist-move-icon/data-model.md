# Data Model: Rename Artist and Move Icon Selection

## Track

Existing IndexedDB entity.

Editable fields:
- `title`: string, trimmed, 1–180 characters
- `artist`: string, trimmed, 0–180 characters

Preserved fields:
- `id`
- `name`
- `size`
- `blob`
- `image`
- `duration`
- `lyrics`
- all other existing metadata

## Appearance Preference

Existing local preference.

- Icon variant remains unchanged.
- UI location changes only in Settings; persistence and picker behavior remain unchanged.
