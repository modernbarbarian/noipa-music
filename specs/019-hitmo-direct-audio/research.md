# Research: Hitmo Direct-First Audio

## Decisions

### Decision: Direct-first playback with bounded fallback
- **Rationale**: HTML media elements can stream cross-origin audio without CORS. The worker currently buffers the full MP3 before returning, causing the long wait. Trying `playUrl`/`downloadUrl` first eliminates that wait when the direct host is reachable; a ~4.5s timeout or error falls back to the existing worker URL.
- **Alternatives considered**: Stream from worker (existing comment says Cloudflare truncates upstream stream after ~20 KB, hence full buffering); keep worker-only (slow); require CORS (blocks direct playback unnecessarily).

### Decision: URL validation and candidate ordering in pure helper
- **Rationale**: Direct URLs come from search JSON; validate allowed hosts/paths client-side and unit-test candidate ordering (direct → proxy) for Hitmo and HitmoX. Mirrors worker allowlist.
- **Alternatives considered**: Inline checks in `app.js` (harder to test); skip validation (weakens defensive boundary).

### Decision: HitmoX direct → worker proxy → existing catalog fallback
- **Rationale**: Existing code never uses worker for HitmoX audio and immediately searches other catalogs. Direct URL + `/hitmo-download` should be tried first; fallback search remains as last resort.
- **Alternatives considered**: Leave HitmoX behavior unchanged (still slow); remove fallback (risk no audio).

### Decision: Download direct-first, then proxy without HEAD preflight
- **Rationale**: Direct fetch succeeds only when source permits CORS, so try it with bounded connect/stall timeout; on CORS/network failure use proxy. Remove the 4s HEAD request before proxy GET. If proxy fails and direct URL exists, trigger browser-native direct download and report that outcome.
- **Alternatives considered**: Always proxy (slow); always native download (not saved into in-app library); keep HEAD (extra latency).

### Decision: Search unchanged
- **Rationale**: Browser search is blocked by CORS/policies and returns no usable data without the worker. Keep existing `/hitmo-search` flow.
- **Alternatives considered**: Direct search fetch (not feasible reliably).

## Timeouts and constants
- Direct playback start timeout: 4500 ms.
- Direct download connect timeout: 6000 ms; existing stall timeout 5000 ms retained.
- Candidate order:
  - Hitmo play: `playUrl || downloadUrl` direct, then worker proxy `/hitmo-download?url=<target>`.
  - HitmoX play/download: direct allowed URL, then worker proxy, then existing `findUniFallbackAudioUrl` where applicable (play/download fallback).
- Worker target selection: prefer `downloadUrl || playUrl` for download, `playUrl || downloadUrl` for play.

## Compatibility
- Existing library playback uses IndexedDB blobs and is unaffected.
- Visualizer `isAnalyzableSource` returns false for cross-origin direct URLs and already falls back to static waveform; audio continues.
- Service worker cache version must be bumped (v68 → v69) and include `hitmo-audio.js`.
