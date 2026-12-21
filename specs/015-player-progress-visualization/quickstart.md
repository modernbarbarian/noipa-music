# Quickstart: Player Progress Visualization

1. Run `python3 -m http.server 4173`.
2. Open `http://localhost:4173/`, start a track, and open Now Playing.
3. Verify the seek control shows dark/red segmented bars and the played portion follows the thumb.
4. Seek with pointer and keyboard; verify the mini-player line updates immediately.
5. Pause and verify the texture remains stable.
6. Emulate 320 px width and `prefers-reduced-motion: reduce`; verify no overflow or decorative movement.

Validation:

- `node --check app.js`
- `git diff --check`
