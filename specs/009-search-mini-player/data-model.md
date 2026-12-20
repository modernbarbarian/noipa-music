# Data Model: Search Mini Player

## Active track

Already represented by the application's existing playback state and track record.

- `track.id`
- `track.title` / `track.name`
- `track.artist`
- `track.image`
- Current playback state (playing/paused)

No new fields or persistence are required.

## Search view state

The search sheet already uses DOM state for:

- open/closed visibility
- search input
- search history
- results list
- loading/error/end states

For this feature, only a derived CSS body state is added:

- Search and Download open
- Active mini player present

The layout is derived rather than stored because playback state already determines mini-player visibility.
