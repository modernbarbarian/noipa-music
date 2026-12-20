# Data Model

## Track
- `id`: unique library identifier
- `title`, `artist`, `name`, `duration`: existing metadata
- `image`: optional cover art value
- `lyrics`: optional cached lyrics result

## Cache Categories
- `coverArt`: sum of serialized cover-art values on track records
- `lyrics`: sum of serialized lyrics payloads on track records
- `mediaLibrary`: serialized track records plus blobs in the library stores

## Preference
- `noipa.lyricsAutoLoad`: boolean-like persisted setting

## Deletion Rules
- Cover art: clear `image` on all track records.
- Lyrics: clear `lyrics` on all track records.
- Media library: remove tracks and blob records while retaining app settings and cache preferences.
