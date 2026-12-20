# Quickstart: Search Mini Player

## Run

```bash
cd /Users/darinka/noipa-music-main
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080`.

## Validation

1. Start or select a track.
2. Open Search and Download from the bottom navigation.
3. Confirm the mini player is visible above the bottom navigation.
4. Confirm play/pause and next work without closing Search and Download.
5. Scroll through enough results to reach the final item.
6. Confirm the final download action is not covered by the mini player.
7. Close the track / stop playback and confirm no empty mini player remains.
8. Repeat at a narrow mobile viewport and desktop viewport.

## Syntax check

```bash
node --check app.js
```
