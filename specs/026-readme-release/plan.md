# Implementation Plan: README and release commit

## Technical Context

- **Project**: Static browser PWA with a separately deployed Cloudflare Worker.
- **Documentation**: Root `README.md` is the primary user/developer guide.
- **Tests**: Built-in Node.js test runner; no root `package.json` or added dependency.
- **Release**: Current checkout is `main` tracking `origin/main`; user explicitly requested commit and push.
- **Scope**: Refresh README to match existing capabilities, advance the service-worker cache for current shell changes, review all working-tree changes, then commit and push the requested work. No unrelated changes will be discarded.

## Constitution Check

- Keep offline playback grounded in locally stored audio and clearly distinguish it from online search.
- Do not claim DRM bypass or credential/cookie access; describe source limitations accurately.
- The Worker remains optional for already-local audio playback.

## Design Decisions

- Use a single root README with audience-oriented sections for users, installation, development, tests, cache/update behavior, and Worker operations.
- Derive feature and source descriptions from the current application UI and implementation, not old README assumptions.
- Bump the service-worker shell cache because precached app assets have changed since the previous release.
- Include all requested related current changes in one GitHub commit after reviewing staged scope.

## Implementation Sequence

1. Update `README.md` and `sw.js`.
2. Validate local links, commands, obsolete claims, tests, and whitespace.
3. Review all tracked and untracked changes before staging.
4. Commit the complete requested set and push to `origin/main`.

## Out of Scope

- Changing runtime behavior of search providers or the Worker.
- Deploying the app or Worker; only the GitHub commit/push was requested.
