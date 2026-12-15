---

description: "Task list for ranked universal search with batch loading"
---

# Tasks: Релевантный универсальный поиск с подгрузкой

**Input**: Design documents from `/Users/darinka/noipa-music-main/specs/003-ranked-universal-search/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`

**Tests**: Include only the pure ranking/grouping unit tests in `tests/search-ranking.test.js` and the source-adapter page tests; no component or e2e framework exists in this repo. Manual acceptance scenarios live in `quickstart.md`.

**Organization**: Tasks are grouped by user story; each story is independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1, US2, US3
- Every task names an exact file path

## Path Conventions

Single-project PWA at repository root: `app.js`, `index.html`, `styles.css`, `sw.js`, `cloudflare-worker/src/index.js`, new `search-ranking.js`, new `tests/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Add the pure ranking module, its test entry point, and wire them into the app shell.

- [X] T001 Create `search-ranking.js` as a UMD module exposing `globalThis.NoipaSearchRanking` in browsers and `module.exports` in Node, with an empty `version` field and documented public names (`norm`, `uniKey`, `rankCandidates`, `groupArtists`).
- [X] T002 [P] Create `tests/search-ranking.test.js` using `node:test` and `node:assert/strict`, with fixture builders (`track()`, `query()`) and a first smoke test that the module loads and exports four functions.
- [X] T003 [P] Add `<script src="./search-ranking.js" defer></script>` immediately before `./app.js` in `index.html` (script block currently at `index.html:1325-1326`).
- [X] T004 [P] Bump `CACHE` from `music-player-v37` to `music-player-v39` in `sw.js:1` and add `./search-ranking.js` to the `ASSETS` array in `sw.js`.

**Checkpoint**: `node --test tests/*.test.js` runs and the page loads with the module present.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Normalization, dedupe keys, and tier scoring that every story depends on. No story work begins until this phase is complete.

- [X] T005 [P] Implement `norm(input)` and `compact(input)` in `search-ranking.js` per `data-model.md` `SearchQuery.norm` / `SearchQuery.compact` (lowercase, `ё→е`, strip diacritics, non-letter runs → single space, trim) and `search-ranking.js` `tokens` splitting per `SearchQuery.tokens` (length ≥2, stop-word filtered, fallback to whole `norm`).
- [X] T006 [P] Implement `stripVersion(title)` returning `{base, version}` in `search-ranking.js` for bracketed and dashed qualifiers (`remix`, `live`, `acoustic`, `instrumental`, `edit`, `version`, `mix`, `feat`), covering `RankedTrack.version` in `data-model.md`.
- [X] T007 Implement `uniKey(artist, title)` in `search-ranking.js` as `norm(artist):::norm(stripVersion(title).base)` and a test asserting Cyrillic input yields non-empty distinct keys (regression for `app.js:1980-1993`), covering `RankedTrack.uniKey`.
- [X] T008 [P] Implement `diceBigram(a, b)` and `tokenCoverage(tokens, target)` in `search-ranking.js`; test empty strings, identical strings, and Cyrillic.
- [X] T009 Implement `scoreCandidate(item, query)` returning `{tier, score}` for `exact`, `related`, `similar` using the thresholds in `research.md` (exact pair 1000, title 950, artist 900, title+version 850; related ≥700; similar ≥100 with Dice ≥0.34), covering `RankedTrack.tier` and `RankedTrack.score`.
- [X] T010 Replace the body of `normalizeUniKey` in `app.js:1980-1993` with a delegation to `NoipaSearchRanking.uniKey`, keeping the `zaycev:`-style source prefixes out of the key; verify `node --check app.js`.

**Checkpoint**: Module functions covered by tests; Cyrillic dedupe produces many distinct keys.

---

## Phase 3: User Story 1 — Точные совпадения первыми (Priority: P1) 🎯 MVP

**Goal**: Exact matches appear first, related next, similar last; result count no longer silently capped at 100.

**Independent Test**: Search `Кино Группа крови` and `Кино`; exact tier is first, similar is last, Russian results are not collapsed to one item.

### Tests (write first, expect failures)

- [X] T011 [P] [US1] Add ordering tests in `tests/search-ranking.test.js`: exact before related before similar, stable `seq` tie-break, title-only vs artist-only vs pair scores, version titles rank below clean titles.
- [X] T012 [P] [US1] Add Cyrillic regression test: ten distinct Russian tracks for query `Кино` produce ten distinct `uniKey` values and all survive dedupe.

### Implementation

- [X] T013 [US1] Implement `rankCandidates(items, query)` in `search-ranking.js`: attach `tier`, `score`, keep arrival `seq`, drop already-seen keys passed in `seen`, sort by tier order then `score` desc then `seq` asc per `RankedTrack.tier` / `.score` / `.seq`; return `{items, tiers}`.
- [X] T014 [US1] Rewire `runUniversalSearch` in `app.js` to collect all adapters into one candidate array, call `rankCandidates`, and render three sections as flat `<li class="uni-section-heading" role="presentation" data-section="exact|related|similar">` rows inside `#uniList`, then items; keep `data-rank`, `data-seq`, `data-uni-key` on each item.
- [X] T015 [US1] Remove the hard result cap on the universal path: no `slice(0, 100)` and no `ZAYCEV_UNI_LIMIT`-style trimming in `app.js`; adapters feed the pool unfiltered, and rendering limits nothing except the first batch task in US3.
- [X] T016 [US1] Update `#uniState` copy to «Найдено: N» with an optional «· не ответили: K» suffix, and «Точных совпадений нет» when `tiers.exact` is empty, using `t()` keys added alongside existing `zaycevState` handling in `app.js` (markup `index.html:236`).

**Checkpoint**: US1 works alone: exact-first ordering and uncapped results on the legacy single-shot render.

---

## Phase 4: User Story 2 — Исполнитель в приоритете (Priority: P1)

**Goal**: An artist or band name query surfaces that artist, not a coincidentally spelled song.

**Independent Test**: Search `Кино`, `Linkin Park`, `AC/DC`; an artist card appears above tracks, and tracks by that artist precede foreign songs containing the word.

### Tests

- [X] T017 [P] [US2] Add grouping tests in `tests/search-ranking.test.js`: card needs ≥2 tracks, max 5 cards, exact beats prefix, one-track artist yields no card but keeps a rank boost, grouped order is stable across repeated calls.

### Implementation

- [X] T018 [US2] Implement `groupArtists(items, query)` in `search-ranking.js` returning ordered groups `{key, name, image, items, count, match, order}` per `ArtistGroup.count` / `.match` / `.order`, using `RankedTrack.artistKey`, `SearchQuery.singleToken` (single-token queries only for prefix matches), `ArtistGroup.key`, and freezing the order after the first call.
- [X] T019 [US2] Render `li.uni-artist-card` rows at the top of `#uniList` (before the `exact` heading) with cover, name, «N треков» and a `.uni-artist-filter` button; set `data-artist-key` and `data-match` on the card.
- [X] T020 [US2] Add card and filter styles to `styles.css` near the existing `.zaycev-list` rules (`styles.css:924-980`), including `#uniList.uni-filtered` rules that hide non-matching `li[data-artist]`, other artist cards, and the `related`/`similar` sections.
- [X] T021 [US2] Wire the `.uni-artist-filter` click handler in `app.js` to toggle `data-artist-filter` on `#uniList` without re-render, update `aria-pressed`, and clear the filter when a new search starts.

**Checkpoint**: US2 works independently on top of US1 ordering.

---

## Phase 5: User Story 3 — Подгрузка по 30 (Priority: P2)

**Goal**: Results load in batches of 30; scrolling to the end loads the next batch; all reachable results are eventually shown.

**Independent Test**: Search `music`; get 30, scroll to bottom, get 30 more without duplicates or scroll jump, repeat past 120, end with «Больше результатов нет».

### Tests

- [X] T022 [P] [US3] Add page-adapter tests in `tests/search-ranking.test.js` (or `tests/adapters.test.js`) for pure page math (`nextPage`, `mergePages`) covering `SourceCursor.page` / `.hasMore` / `.exhausted`.

### Implementation

- [X] T023 [US3] Change adapter signatures in `app.js` to `(query, page, signal)` returning `{items, hasMore}`: add `&page=N` to the Internet Archive and Zaycev `URLSearchParams` (currently fixed in `fetchInternetArchiveUni` and `fetchZaycevUni`), pass `1` for SoundCloud/Bandcamp/Hitmo, and map Openverse `401`/empty to `{items: [], hasMore: false}`; thread `AbortSignal` into `fetchWithTimeout`.
- [X] T024 [US3] Implement the search session object in `app.js` (`generation`, `controller`, `sources`, `pool`, `displayedKeys`, `artistGroups`, `shownCount`, `exhausted`, `error`, `batchSize: 30`) per `SearchSession.batchSize` / `.generation`; `startUniSearch` aborts the previous session and clears `#uniList`.
- [X] T025 [US3] Implement `loadNextUniBatch(session)` in `app.js`: top up the pool by fetching non-exhausted sources in parallel until ≥30 unseen or all exhausted, rank, slice 30, append incrementally with scrollTop compensation, update `shownCount`, and set `hasMore` per `RankedTrack.uniKey` / `SearchSession.displayedKeys` / `Batch.items`.
- [X] T026 [US3] Add `#uniSentinel`, `#uniLoader`, `#uniEnd` markup after `#uniList` in `index.html:238` and matching styles in `styles.css`; hide loader and sentinel while loading or after exhaustion.
- [X] T027 [US3] Attach an `IntersectionObserver` (root `#uniSheet`, `rootMargin: '600px 0px'`) to `#uniSentinel` in `app.js`, plus a `scroll` fallback when `IntersectionObserver` is unavailable; disconnect on `closeUni`, new search, and exhaustion.
- [X] T028 [US3] Implement batch error handling: keep rendered items, set `session.error`, show «Не удалось загрузить результаты» with a `#uniRetry` button calling `loadNextUniBatch`, and preserve `failedSources` for the status line.
- [X] T029 [US3] Guard stale async work by checking `session.generation` before every DOM write and catching `AbortError`, so a slow old query can never append into a new list.

**Checkpoint**: 120+ results reachable, no duplicates, no scroll jump, playback and download work from any batch.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T030 [P] Localize every new string (`uniLoading`, `uniEnd`, `uniExact`, `uniRelated`, `uniSimilar`, `uniArtists`, `uniArtistTracks`, `uniFilterArtist`, `uniRetry`) in the `T` dictionaries for `ru` and `en` in `app.js`, and cover `uniLoading`/`uniEnd` in the loader markup.
- [X] T031 [P] Accessibility pass: `role="status"` + `aria-live="polite"` on loader and end marker, `type="button"` on new buttons, heading rows announced as list separators, spinner animation disabled under `prefers-reduced-motion` in `styles.css`.
- [X] T032 [P] Verify layout at 320–1440 px: artist card wraps, long titles ellipsize, loader stays inside `#uniSheet` padding; adjust `styles.css` only.
- [X] T033 Run `node --test tests/*.test.js`, `node --check app.js`, `node --check search-ranking.js`, `node --check cloudflare-worker/src/index.js`, `git diff --check`; fix any failure.
- [X] T034 Execute `quickstart.md` scenarios 1–8 in a browser served from `python3 -m http.server 8080`; record pass/fail and note that Openverse returning `401` is expected.
- [X] T035 Confirm `sw.js` serves `music-player-v39` and includes `./search-ranking.js`; reload twice and check the app works with the new cache.

---

## Dependencies

```
Phase 1 (T001–T004)
        │
Phase 2 (T005–T010)
        │
   ┌────┴─────┐
 US1 (T011–T016) ──▶ MVP
        │
 US2 (T017–T021)
        │
 US3 (T022–T029)
        │
 Phase 6 (T030–T035)
```

- US2 depends on US1's ranked list and section headers.
- US3 depends on US1's ranking output and US2's frozen artist groups.
- T010 (Cyrillic key) must land before T013/T024 dedupe or Russian results collapse.

## Parallel Execution Examples

- **Setup**: T002, T003, T004 can run together after T001.
- **Foundational**: T005, T006, T008 are independent; T007 depends on T005, T009 on T005–T008.
- **US1**: T011 and T012 together; T013 after tests; T014–T016 touch `app.js` sequentially.
- **US2**: T017 with T018; T019–T021 sequential (`app.js` + `styles.css`).
- **US3**: T023 adapters are independent of T026 markup; T025 after T023/T024; T027–T029 after markup.
- **Polish**: T030, T031, T032 can run in parallel.

## Implementation Strategy

1. **MVP**: Phases 1–3 (T001–T016). Delivers exact-first ordering, uncapped results, Cyrillic fix — the priority-1 user story.
2. **Increment 2**: Phase 4 (T017–T021), artist cards and filtering.
3. **Increment 3**: Phase 5 (T022–T029), 30-item batches with infinite scroll.
4. **Finish**: Phase 6 validation, quickstart run, cache check.

## Format Validation

All 39 tasks use `- [X] TNNN [P?] [US?] description with path`; setup and polish tasks carry no story label; every task names a concrete file.

## Phase 7: Convergence

- [ ] T036 Выполнить `quickstart.md` сценарии 1–8 на реальной сети (реальные источники, не синтетические данные) и записать результат: SC-004/SC-005/SC-008/SC-010, Openverse `401` считается ожидаемым per SC-004, SC-005, SC-008, SC-010 (partial).
- [X] T037 Привести устаревшие значения в `plan.md`, `research.md`, `quickstart.md`, `tasks.md` к реализации: `music-player-v39`, `node --test tests/*.test.js`, ключ `uniFilterArtist` per plan: cache decision, SC-009 (partial).
- [X] T038 Привести `data-model.md` в соответствие с реализацией: `SearchSession.artistGroups` — массив с зафиксированным порядком без `artistOrder`, и добавить явные ссылки на ограниченные поля `ArtistGroup.key`, `Batch.items`, `SearchQuery.singleToken` в `tasks.md` per data-model (partial).
- [X] T039 Уточнить FR-010 и `applyUniStatus` в `app.js`: «Точных совпадений нет» не показывается, когда есть карточки исполнителей (совпадение имени исполнителя считается точным); обновить формулировку `spec.md` FR-010 per FR-010 (partial).
