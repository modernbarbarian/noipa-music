# UI Contracts

## Rename Presentation

- Opening: full-screen player-style presentation with close control.
- Inputs: title and artist remain visible and editable.
- Cancel/Close/Backdrop: close with no metadata write.
- Save: close after successful title/artist persistence.

## History Chip

- Ordinary press: execute the existing query search.
- 600 ms hold: remove only the selected query immediately.
- Held pointer movement/cancel: do not remove.
- After completed hold: suppress the release/click search action.
