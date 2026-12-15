# Contract: `search-ranking.js`

**Feature**: `003-ranked-universal-search`

Чистый UMD-модуль без DOM, сети и глобального состояния. В браузере публикует `globalThis.NoipaSearchRanking`; в Node — `module.exports`. Все функции синхронные и не мутируют входные объекты, кроме явно указанных полей в `rankTracks`.

## `normalizeText(value: unknown): string`

- Приводит к строке, нижнему регистру, `ё → е`.
- Заменяет последовательности символов, не являющихся `\p{L}` или `\p{N}`, на пробел (флаг `u`).
- Схлопывает пробелы, обрезает края.
- `null`/`undefined` → `''`.
- Кириллица, латиница, цифры и диакритика сохраняются.

## `stripTitleNoise(title: unknown): string`

- Убирает скобочные группы `(...)`, `[...]`, `{...}`.
- Убирает маркеры версий как отдельные слова: `feat`, `ft`, `featuring`, `remix`, `rmx`, `live`, `cover`, `remaster`, `remastered`, `radio edit`, `official`, `audio`, `video`, `lyric`, `lyrics`, `hd`, `hq`, `full`, `album`, `version`, `edit`, `single`, `prod`.
- Возвращает `normalizeText` результата.

## `buildQueryContext(rawQuery: unknown): SearchQuery`

Возвращает `{ raw, norm, compact, tokens, singleToken }`.

- `norm === ''` → `tokens = []`, `singleToken = false`.
- `tokens`: слова из `norm` длиной ≥2, кроме стоп-слов `the, a, an, and, or, of, to, in, on, for, и, в, на, с, по, из, к, у, о, об, от, до, за, не, да`.
- Если после фильтра `tokens` пуст, но `norm` непустой — `tokens = [norm]`.
- `singleToken = tokens.length === 1`.
- `compact = norm.replace(/\s+/g, '')`.

## `makeUniKey(artist: unknown, title: unknown): string`

- `norm(artist) + ':::' + stripTitleNoise(title)`.
- Если оба пустые — `''`.

## `similarity(a: string, b: string): number`

- Коэффициент Dice по биграммам нормализованных строк, `0..1`.
- Строки короче 2 символов сравниваются на равенство (1 или 0).
- Симметрична, не зависит от регистра.

## `classifyTrack(track, ctx): { tier, score, artistMatch }`

Поля трека: `title`, `artist`, `version`, `source`, `qualityKbps`.

- `artistMatch`: `'exact'`, если `norm(artist) === ctx.norm`; `'prefix'`, если `ctx.singleToken && ctx.norm.length ≥ 3 && norm(artist).startsWith(ctx.norm)`; иначе `null`.
- `tier = 'exact'`, если:
  - `norm(artist) + ' ' + stripTitleNoise(title) === ctx.norm` → score 1000;
  - `stripTitleNoise(title) === ctx.norm` → 950;
  - `norm(artist) === ctx.norm` → 900;
  - `normalizeText(title) === ctx.norm` (с версией) → 850.
- `tier = 'related'`, если все `ctx.tokens` входят в `norm(artist) + ' ' + stripTitleNoise(title)`:
  - score 700 + `50 * (найденные токены / всего токенов)`;
  - бонус +60, если `norm(artist)` или `stripTitleNoise(title)` начинается с `ctx.norm`;
  - бонус +40, если `ctx.norm` начинается с `norm(artist)` и `norm(artist).length ≥ 3`; score ≤ 800.
- Иначе `tier = 'similar'`:
  - `max(similarity(ctx.norm, stripTitleNoise(title)), similarity(ctx.norm, norm(artist)))`;
  - score `100 + round(200 * similarity)`;
  - score не ниже 100.
- `score` — целое число. `tier` всегда одно из `exact | related | similar`; результат никогда не отбрасывается.

## `rankTracks(tracks, ctx): RankedTrack[]`

- Для каждого трека вызывает `classifyTrack`, добавляет `tier`, `score`, `artistKey = normalizeText(artist)`, `uniKey = makeUniKey(artist, title)`.
- Сортирует: `tier` (`exact` → `related` → `similar`), затем `score` desc, затем `artistMatch` (`exact` → `prefix` → `null`), затем приоритет Hitmo, затем `qualityKbps` desc, затем исходный индекс (стабильность).
- Возвращает новый массив; вход не мутирует.

## `detectArtistGroups(tracks, ctx, options?): { groups: Map<string, ArtistGroup>, order: string[] }`

- `options.maxGroups = 5`, `options.minTracks = 2`.
- Кандидаты — треки с `artistMatch !== null`.
- Группирует по `artistKey`; `count` — число уникальных `uniKey`.
- Группа проходит, если `count ≥ minTracks`.
- `name` — самое частое исходное написание исполнителя в группе (при равенстве — первое встреченное).
- `image` — первая непустая обложка в порядке треков.
- Порядок: `artistMatch === 'exact'` раньше `prefix`; затем `count` desc; затем первое появление.
- Обрезает до `maxGroups`.
- Если `ctx.norm === ''` → пустая карта и пустой порядок.

## `selectBatch(ranked, limit = 30): { batch, rest }`

- Берёт первые `limit` элементов, остальные возвращает в `rest`.
- Не меняет порядок и не мутирует вход.
- `limit < 1` → пустая порция.

## Ошибки

Функции не бросают исключений на `null`, `undefined`, числах и объектах без полей; некорректные значения приводятся к пустым строкам. Единственное исключение — `RangeError` при `limit`, не являющемся конечным числом (защита от бесконечной порции).

## Стабильность

Порядок детерминирован для одинакового входа. `score` и `tier` не зависят от порядка источников, кроме финального тай-брейка Hitmo/качество/индекс.
