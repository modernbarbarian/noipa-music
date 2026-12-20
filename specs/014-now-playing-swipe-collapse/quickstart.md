# Quickstart: Now Playing Swipe Collapse

1. Run `python3 -m http.server 4173`.
2. Open `http://localhost:4173/` and start a track.
3. Open the fullscreen Now Playing view.
4. Start a drag in the upper area and move downward.
5. Verify the player follows the finger 1:1.
6. Release before the bottom and verify the player snaps back.
7. Drag to at least 80 percent of the visual viewport height and verify the player collapses.
8. Repeat without the drag on controls, lyrics, artwork, or seek controls.

Validation:

- `node --check app.js`
- `git diff --check`
