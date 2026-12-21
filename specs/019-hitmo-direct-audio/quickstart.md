# Quickstart Validation: Hitmo Direct-First Audio

## Prerequisites
- Internet access to Hitmo/HitmoX direct hosts (may be blocked in some networks; fallback should still work).
- App served over `http://localhost:PORT` (service worker/PWA behavior) and Node.js for unit tests.

## Unit tests
```bash
node --check hitmo-audio.js
node --check app.js
node --test tests/hitmo-audio.test.js
node --test tests/*.test.js
```
Expected: all tests pass, including direct URL validation, candidate ordering for Hitmo/HitmoX, fallback URL construction, and invalid URL rejection.

## Manual playback check
1. Open the app, search for a track available on Hitmo and one on HitmoX.
2. Tap Play on each. In DevTools Network, confirm the browser requests the direct audio host first for `<audio>` playback.
3. Block the direct host (DevTools request blocking or offline host) and tap Play again: audio should fall back to `/hitmo-download` without a manual retry; failure shows the existing error.
4. Confirm visualizer degrades to static waveform for cross-origin direct audio while audio still plays.

## Manual download check
1. Tap Download on a Hitmo track. In DevTools Network, confirm no HEAD `/hitmo-download` preflight occurs before the GET/blob request.
2. If direct fetch is CORS-blocked, confirm the app falls back to worker `/hitmo-download` and the track lands in the library with an MP3 signature check.
3. Block both direct and proxy and confirm the existing browser-native direct download message/behavior when a direct URL exists.
4. Confirm previously downloaded library tracks still play offline.
