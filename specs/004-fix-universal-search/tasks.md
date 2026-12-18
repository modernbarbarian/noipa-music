---
description: "Task list for fixing universal search"
---

# Tasks: Fix Universal Search

**Input**: Design documents from `/specs/004-fix-universal-search/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: not requested; verification is manual + existing ranking tests.

**Organization**: tasks are grouped by user story to allow independent delivery.

## Phase 1: Setup

- [x] T001 Redeploy the Cloudflare Worker and confirm the host answers in `cloudflare-worker/` (`npx wrangler deploy`, `GET /` → `ok: true`)
- [x] T002 Confirm the local static server and browser tab for manual checks (`python3 -m http.server 8080` in `/Users/darinka/noipa-music-main`)

## Phase 2: Foundational (blocking prerequisites)

- [x] T003 Add a per-source timeout map and pass `AbortSignal` through every adapter in `app.js`
- [x] T005 Request `page_size=20` from Openverse in `app.js`
- [x] T006 Filter Internet Archive to `mediatype:audio AND collection:(audio_music OR opensource_audio)` in `app.js`
- [x] T007 Remove SoundCloud and Bandcamp from `UNI_SOURCES` (both blocked for static parsing) in `app.js`
- [x] T008 Rename HitmoX worker constants/comments from "mirror" to independent source in `cloudflare-worker/src/index.js`
- [x] T009 Reset `UNI_SESSION.rounds` at the start of every batch in `app.js`

## Phase 3: User Story 1 — fast, resilient search (P1)

**Goal**: first results in seconds, no source can hang a batch, visible error + retry.
**Independent test**: search `кино`, measure time; kill one host and confirm the batch still renders.

- [x] T010 Enforce adapter timeouts (6 s HTML, 8 s JSON) and use `Promise.allSettled` in `app.js`
- [x] T011 Show the error block with retry only when a batch ends with zero items and zero successful sources in `app.js`, `index.html`
- [x] T012 Update the counts line with the number of sources that failed and keep it neutral in `app.js`, `lang.js`
- [x] T013 Verify in the browser (tab `tab_f3af5ba7-c483-47c5-b38e-d2ccb87ce09e`): first batch under 5 s, no perpetual loader

## Phase 4: User Story 2 — HitmoX as an independent source (P1)

**Goal**: HitmoX tracks appear in deployed searches with their own label.
**Independent test**: `GET /hitmo-search?q=kino` on the deployed worker returns both `Hitmo` and `HitmoX`.

- [x] T014 Try direct `ru.hitmox.net`, then the Turbo translation path, then direct `hitmon.me` in `searchMirror()` in `cloudflare-worker/src/index.js`
- [x] T015 Normalize absolute `hitmon.me` audio URLs back to `ru.hitmox.net` before the allowlist in `cloudflare-worker/src/index.js`
- [x] T016 Deploy and verify the merge with `curl` against `/hitmo-search` for `kino`, `nirvana`, `кино`
- [x] T017 Play and download a HitmoX track through `/hitmo-download` in `app.js`

## Phase 5: User Story 3 — artist first (P2)

**Goal**: band/artist queries surface an artist card first.
**Independent test**: search `кино` and `nirvana`; first block is an artist card.

- [x] T018 Allow a single-track artist group when the normalized artist equals the query exactly, keep ≥2 for prefix groups, in `search-ranking.js`
- [x] T019 Verify live in the browser for `кино`, `nirvana`; confirm song queries still put tracks first

## Phase 6: User Story 4 — 30-track batches (P3)

**Goal**: endless 30-track batches until exhaustion.
**Independent test**: scroll to the end three times.

- [x] T020 Keep `hasMore`/`exhausted` state per source and stop only when all are exhausted in `app.js`
- [x] T021 Verify batches of 30 unique items and the end marker in the browser

## Phase 7: Polish

- [x] T022 Run `node --test tests/*.test.js` and fix ranking regressions
- [x] T023 Bump the service worker cache version and precache `search-ranking.js` in `sw.js`
- [x] T024 Update `specs/004-fix-universal-search/quickstart.md` with the final worker URL and commands

## Dependencies

- Phase 2 blocks all stories.
- US1 and US2 both P1; US2 depends on T014/T015 before T016.
- US3 depends on at least two live sources (US2) for reliable artist groups.
- US4 depends on T009 (rounds reset) and US1.

## Parallel examples

- T004 (worker) and T005–T007 (client adapters) can proceed in parallel.
- T014–T015 (worker) are independent of T018 (ranking).

## MVP

Phases 1–4: a working worker, fast resilient batches and HitmoX results.
