# Research: README and release commit

## Decisions

- **README is checked against repository source**: the interface advertises local audio import, four navigation tabs, light/dark/system appearance, four cassette icon colors, offline lyrics/artwork controls, the Video → MP3 plugin, and external search. Source and cover-provider lists were verified in `app.js`, `index.html`, and `cloudflare-worker/README.md`.
- **Local development uses port 8080**: `python3 -m http.server 8080` serves the repository root; the prior README incorrectly instructed opening port 8090.
- **Test command is `node --test tests/*.test.js`**: this uses Node's built-in runner and has no root package manifest/dependency install requirement.
- **Update service-worker cache for shell changes**: `sw.js` precaches the HTML, CSS and application scripts. The cache key is advanced for this release so clients install the changed shell. Audio data is kept separately in IndexedDB.
- **Do not imply availability guarantees**: external services and content access can change; offline playback only applies to audio already stored in the local library.

## Alternatives Considered

- Keep the old README and patch only port/cache versions: rejected because the current README omits major settings, appearance, lyrics/artwork and player flows.
- Add new root dependencies for tests: rejected; the native Node test runner already works.
