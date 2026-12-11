# Implementation Plan: Hitmo Universal Search

**Branch**: `002-hitmo-universal-search` | **Date**: 2026-12-10 | **Spec**: `specs/002-hitmo-universal-search/spec.md`

**Input**: Feature specification from `specs/002-hitmo-universal-search/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

Add `Hitmo` to Universal Search. A Cloudflare Worker exposes a narrowly scoped `/hitmo-search` endpoint for Hitmo's search HTML (direct, Yandex Turbo and Google Translate fallbacks) and `/hitmo-download` for allowlisted Hitmo MP3 streams. Universal Search renders Hitmo tracks with title, artist, source, duration, quality, size, version, and artwork when available. `Слушать` plays a proxied Hitmo audio URL. `Скачать` downloads non-empty MP3 audio, validates it, saves it through `saveDownloadedFile`, stores the audio blob and local library record in IndexedDB, and renders the library. Existing sources remain. `searchYouTubeUnified` is removed; separate YouTube features are untouched. Universal Search contains no `YouTube` source. Bump Service Worker cache to `music-player-v34`. Update visible source labels to include `Hitmo`. Universal Search applies no global 30-track truncation; `Hitmo` results are sorted first, `Hitmo` wins duplicate artist/title keys, and remaining results are sorted by best `qualityKbps`. No new dependency.

## Technical Context

**Language/Version**: Vanilla JavaScript, static HTML/CSS PWA; Cloudflare Worker JavaScript; Node.js syntax checks; no package build.

**Primary Dependencies**: Existing IndexedDB `db`, `STORE_TRACKS`, `STORE_BLOBS`, `UNI_STATE`, `saveDownloadedFile`, `renderLibrary`, `fetchWithTimeout`, `normalizeUniKey`, `hasMp3BlobSignature`, `safeMp3Name`, `formatSize`. No npm dependency added.

**Storage**: Browser IndexedDB `STORE_TRACKS` + `STORE_BLOBS`. Hitmo external media only; no secrets. Service Worker cache bump.

**Testing**: `node --check app.js`, `node --check cloudflare-worker/src/index.js`, `git diff --check`; browser smoke at `http://localhost:8080/`; server-to-server Hitmo smoke query `test`; Worker `/hitmo-search?q=test`, `/hitmo-download?url=<allowed Hitmo MP3 URL>`, `Range`, CORS `OPTIONS`; Spec Kit verification `speckit-converge`, `speckit-analyze`, `speckit-checklist` where applicable.

**Target Platform**: Browser PWA; Cloudflare Worker; iOS share-sheet via existing `saveDownloadedFile`; desktop/mobile web. No native app required.

**Project Type**: Web application + Cloudflare Worker proxy + optional MCP server untouched.

**Performance Goals**: Hitmo participates in `Promise.all`; per-source timeout; no per-source failure blocks others; `Range` supported for playback; no new runtime packages; existing 15-second source timeout for Hitmo search, 15-30 seconds per request acceptable; no intentional large retry storms.

**Constraints**: No DRM, no restricted-content bypass, no secrets, no open proxy, no arbitrary upstream hosts, HTTPS only, no query logs, `Content-Type`, `Content-Disposition`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `ETag`, `Last-Modified` preserved where possible; `CORS`, `OPTIONS`, `Range`; `Content-Type` audio only; non-empty MP3 signature check; `Content-Length` not hardcoded; user-owned local library remains offline; service worker invalidation.

**Scale/Scope**: Single `Hitmo` source among currently enabled Universal Search sources; one query at a time; no global result truncation; existing per-source result caps remain; no bulk scraping; no cloud sync; no credentials; no conversion; no protected/unavailable tracks.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Local library first — PASS:** Hitmo only populates the local IndexedDB library. Saved Hitmo tracks use existing stored-audio playback, which already prefers `STORE_BLOBS`; no external service required after download. Existing records are not removed.
- **Safe external source — PASS:** `Hitmo` is an isolated `UNI_SOURCES` entry. Downloads require `hasMp3BlobSignature`, non-empty `Blob`, no video type, `Content-Type` checks in Worker. Library writes use existing `db.put(STORE_BLOBS, blob, id)` and `db.put(STORE_TRACKS, record)` patterns / `saveDownloadedFile`. Failed downloads create no library record. Existing `saveConvertedAudioRecord` not modified.
- **No credentials — PASS:** No Hitmo username/password/OAuth/cookie/token. Worker uses no auth secrets. Requests `credentials:'omit'`.
- **No technical restriction bypass — PASS:** No DRM, token harvesting, session extraction, paywall bypass, protected stream retrieval, or unavailable track scraping. Only exposed Hitmo `play` / `download` MP3 URLs are used. Unavailable or malformed audio errors clearly.
- **Fault tolerance — PASS:** `Hitmo` search returns `[]` on query too short, timeout, non-200, malformed response, empty items; Universal Search already isolates per-source failures. Other sources continue. Download has abort controller, timeout, clear per-source errors, no broken records. Worker uses `AbortController`, source timeout, validation.
- **Governance — PASS:** Spec Kit feature `specs/002-hitmo-universal-search`; no new forbidden dependency; no formatting/lint infra; no generated constitution changes.

## Project Structure

### Documentation (this feature)

```text
specs/002-hitmo-universal-search/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Interface contracts
│   ├── hitmo-search.contract.md
│   └── hitmo-download.contract.md
├── checklists/          # Requirements checklists
│   └── requirements.md  # Created by speckit-specify / checklist where run
└── tasks.md             # Phase 2 output (speckit-tasks; NOT created by plan)
```

### Source Code (repository root)

```text
app.js                         # Universal Search source registration, Hitmo adapter,
                               # listen/download/library wiring, source labels, cache consumer
index.html                     # Universal Search labels + source list (Hitmo added; no YouTube listing)
styles.css                     # optional Hitmo artwork/metadata styling if needed
sw.js                          # music-player-v31 → music-player-v34
cloudflare-worker/src/index.js # `/hitmo-search`, `/hitmo-download`, Hitmo Flight parser,
                               # result normalization, URL validation, streaming, CORS
CACHE                          # inspect cache name
CLAUDE.md / README             # inspect; no changes unless required
```

**Structure Decision**: Single repository. Frontend `app.js` + `index.html`; backend proxy `cloudflare-worker/src/index.js`. No `src/` restructure. No change to separate `Video→MP3`, `downloadYoutubeTrack`, `playYoutubeTrack`, legacy YouTube conversion/library, `Video→MP3` proxy routes, or other app modes. No `searchYouTubeUnified`.

## Complexity Tracking

> Fill ONLY if Constitution Check has violations that must be justified.

No violations.
