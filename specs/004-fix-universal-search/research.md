# Research: Fix Universal Search

**Date**: 2026-12-16

## R1. Why did the whole search stop working?

- **Finding**: `https://noipa-audio-proxy.tuktarev99danil.workers.dev` returned no DNS record (`tuktarev99danil.workers.dev` was NXDOMAIN), all public CORS proxies timed out against it (allorigins 408, codetabs 521), and the worker route returned `Not found`.
- **Root cause**: the account's `workers.dev` subdomain had been deleted/never re-created; a fresh `wrangler deploy` recreated it at the same hostname.
- **Decision**: keep the existing hostname, redeploy on every release, document `wrangler deploy` in quickstart. Add a health message in the search error state when the host is unreachable.
- **Alternatives**: new worker host (would break shipped app versions), custom domain (needs a domain), alternative host (Vercel/Deno — larger port, same maintenance).

## R2. How to reach HitmoX from Cloudflare egress?

- **Finding**: the deployed worker returns only Hitmo tracks; `ru.hitmox.net` direct fetch from a Cloudflare IP fails or is blocked (max 5 items from the main catalogue). Locally, the Yandex Turbo translation proxy `https://translated.turbopages.org/proxy_u/ru-en.en/https/ru.hitmox.net/search?q=kino` returns 200 with 48 `data-musmeta` items and redirects to `hitmon.me`.
- **Decision**: try direct `ru.hitmox.net`, then the turbo path, then direct `hitmon.me`. Parse the same `data-musmeta` markup; resolve relative `/get/...` audio paths against `ru.hitmox.net`.
- **Alternatives**: Google Translate (`*.translate.goog`) — returned HTTP 400; external CORS proxy — adds another point of failure.

## R3. Openverse

- **Finding**: anonymous requests reject `page_size=30` with HTTP 401 `{"detail":"page_size may not exceed 20 for anonymous requests"}`; `page_size=20` returns 200.
- **Decision**: request 20 items per page.

## R4. Internet Archive

- **Finding**: the bare query returns podcasts (1TV, Kino Lefter); `mediatype:audio` alone still includes podcasts; `mediatype:audio AND collection:(audio_music OR opensource_audio)` returns music (kino → 716 docs).
- **Decision**: add the media type and collection filters to the advanced search query.

## R5. SoundCloud and Bandcamp

- **Finding**: both pages are blocked for browser cross-origin fetches (`net::ERR_FAILED`); SoundCloud search is JS-rendered and does not contain tracks in static HTML; Bandcamp now answers every server-side request with an anti-bot challenge page (≈3 KB, no `result-item` markup), so even a CORS proxy cannot parse it.
- **Decision**: remove both SoundCloud and Bandcamp from the live source list; no proxy endpoint is added for them.

## R6. Fast failure

- **Finding**: the Hitmo adapter used a 15 s timeout and each batch waited for the slowest source; a broken source made a batch take ~21 s.
- **Decision**: per-source timeout 6 s for HTML sources and 8 s for JSON APIs, all sources run in parallel with `Promise.allSettled`; a rejected source never blocks the batch.

## R7. Artist-first intent when only one source answered

- **Finding**: `groupArtists` requires at least 2 tracks and an exact/prefix artist match; with one live source the intent stayed `track` for "кино" and "nirvana".
- **Decision**: keep the ≥2 rule for prefix groups, allow a single-track group only when the artist name normalizes exactly to the query, and verify live with standard band names.

## R8. Endless batches

- **Finding**: `UNI_SESSION.rounds` accumulated across batches; after 12 rounds (~360 tracks) requests would stop even with live sources.
- **Decision**: reset the round counter at the start of each batch and stop only when every source is exhausted or all adapters fail.
