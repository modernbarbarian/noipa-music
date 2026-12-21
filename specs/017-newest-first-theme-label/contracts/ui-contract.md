# UI Contract: Newest-First Library and Compact Auto Theme Label

This is an internal browser UI contract for the static app; it adds no external API.

## Library list

| Surface | Contract |
|---------|----------|
| Songs list (`#list`) | Rows appear in newest-added-first order, matching `state.tracks` order |
| Quick songs (`#quickSongs`) | Shows the first six tracks of the same newest-first order |
| Reload | Order is derived deterministically from existing `addedAt` values |
| Adding/importing | After tracks are saved and the library reloads, new tracks appear at the top |
| Playback | Sorting must not change the current track, playback state, or track records |
| Ties / legacy tracks | Equal timestamps keep stable order; missing timestamps sort after dated tracks |

## Theme selector

| Element | Contract |
|---------|----------|
| `[data-theme-choice="light"]` | Visible label "Дневная" |
| `[data-theme-choice="dark"]` | Visible label "Ночная" |
| `[data-theme-choice="auto"]` | Visible label "Авто"; selected state remains driven by `aria-checked` |
| `.theme-segments` | Three-column radio group; at 320 px every label fits on one line with no clipping or horizontal overflow |
| Persistence | Selecting "Авто" continues to use and store the existing automatic theme preference |

## Constraints

- No new network requests, third-party assets, or dependencies.
- Offline shell cache version must be updated after markup/style changes.
