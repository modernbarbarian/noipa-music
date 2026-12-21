# Quickstart Validation: Music-Reactive Player Progress

## Prerequisites

- A browser with Web Audio support (Chromium, Firefox, Safari).
- A local audio file added to the app (or an existing track in the local library).

## Run

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173/`, add/select a local track, and press Play.

## Validation scenarios

1. **Reactive full-player waveform**
   - Open Now Playing and confirm the 48 bars above the seek track visibly change height with the music (bass hits produce larger low/mid bars).
   - Confirm played bars are bright and remaining bars are muted.

2. **Reactive mini-player waveform**
   - Close Now Playing while the track plays.
   - Confirm the compact bar strip along the mini-player bottom reacts in time with the same track.

3. **Pause/end settle**
   - Pause playback and observe bars settle to a low resting line within ~150 ms and stop moving.
   - Resume and confirm motion returns. Repeat with track end/next.

4. **Seeking while playing and paused**
   - Drag/click the full-player seek control while playing; confirm the played/unplayed split and time labels update immediately and the thumb remains usable.
   - While paused, seek and confirm only the split changes, with no fake motion.

5. **Fallback**
   - Simulate unavailable Web Audio (e.g. temporarily override `window.AudioContext`/`window.webkitAudioContext` before load, or play a cross-origin track).
   - Confirm audio still plays, seeking works, and static varied bars are shown.

6. **Reduced motion**
   - Enable OS/browser reduced motion.
   - Confirm bars show a static varied waveform with correct played/unplayed split and no continuous animation.

7. **Responsive**
   - At 320 px width, confirm no horizontal overflow, bars fit, and mini-player controls/title remain usable.

## Automated checks

```bash
node --check app.js
git diff --check
```
