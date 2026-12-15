# Data Model: Релевантный универсальный поиск с подгрузкой

**Feature**: `003-ranked-universal-search` | **Date**: 2026-12-15

Состояние живёт только в памяти вкладки на время поиска; IndexedDB и локальная медиатека не меняются.

## SearchQuery — поисковый запрос

| Поле | Тип | Описание |
|------|-----|----------|
| `raw` | string | Исходная строка пользователя |
| `norm` | string | Нормализованная форма: нижний регистр, `ё→е`, пунктуация → пробел, схлопнутые пробелы |
| `compact` | string | `norm` без пробелов — для слитных написаний (`5'nizza`) |
| `tokens` | string[] | Значимые слова (длина ≥2, без стоп-слов) |
| `singleToken` | boolean | Запрос состоит из одного значимого слова — разрешает префиксное определение исполнителя |
| `intent` | `'artist' \| 'track'` | Предварительное намерение; `artist` при совпадении с группой исполнителей |

**Правила валидации**: пустой `norm` → поиск не запускается; `tokens` не может быть пустым, если `norm` непустой (fallback — весь `norm` одним токеном).

## RankedTrack — результат поиска

| Поле | Тип | Описание |
|------|-----|----------|
| `id` | string | Уникальный id результата (префикс источника + sourceId) |
| `uniKey` | string | Ключ дедупликации `norm(artist):::norm(title без версии)` |
| `title` | string | Отображаемое название |
| `artist` | string | Отображаемый исполнитель |
| `version` | string \| undefined | Версия/уточнение (`Remix`, `Live`) |
| `source` | string | Имя источника |
| `sourceName` | string | Отображаемое имя источника |
| `sourceId` | string | id внутри источника |
| `duration` | number | Секунды, `0` если неизвестно |
| `qualityKbps` | number | Битрейт, `0` если неизвестно |
| `size` | number | Байты, `0` если неизвестно |
| `image` / `thumbnail` | string | Обложка |
| `downloadUrl` | string | Прямая ссылка на аудио |
| `sourceUrl` | string \| undefined | Страница источника |
| `artistUrl` | string \| undefined | Страница исполнителя |
| `hitmoTrackId` | string \| number \| undefined | Признак Hitmo для приоритета |
| `tier` | `'exact' \| 'related' \| 'similar'` | Уровень релевантности |
| `score` | number | Числовой вес внутри уровня |
| `seq` | number | Монотонный номер прибытия — тай-брейк и стабильность |
| `artistKey` | string \| undefined | Нормализованное имя исполнителя для группировки |
| `artistGroupKey` | string \| undefined | Ключ карточки, если трек вошёл в группу исполнителя |

**Правила валидации**: `title` непустой; `uniKey` непустой (иначе трек отбрасывается — защита от мусора); `tier` только из трёх значений; `score` конечное число; `seq` строго возрастает в рамках сессии.

## ArtistGroup — совпадение исполнителя

| Поле | Тип | Описание |
|------|-----|----------|
| `key` | string | `norm(artist)` |
| `name` | string | Отображаемое имя (самое частое написание в группе) |
| `image` | string \| undefined | Первая доступная обложка |
| `items` | RankedTrack[] | Треки исполнителя в порядке score/seq |
| `count` | number | Количество уникальных треков |
| `match` | `'exact' \| 'prefix'` | Точное совпадение имени или префиксное |
| `order` | number | Позиция карточки (0–4) |

**Правила**: карточка создаётся только при `count ≥ 2`; максимум 5 карточек; группы фиксируются после первого раунда загрузки; `key` непустой.

## SourceCursor — курсор источника

| Поле | Тип | Описание |
|------|-----|----------|
| `name` | string | Имя источника |
| `page` | number | Следующая страница, начиная с 1 |
| `pageSize` | number | Ожидаемый размер страницы (30/20/10) |
| `hasMore` | boolean | Источник заявил продолжение |
| `exhausted` | boolean | Больше не опрашивается в этой сессии |
| `failed` | boolean | Последний запрос завершился ошибкой |
| `seenKeys` | Set<string> | Ключи, уже полученные от источника |
| `loadedCount` | number | Сколько уникальных треков дал источник |

**Правила**: `page ≥ 1`; `exhausted` необратим в рамках сессии; источник исчерпывается при `hasMore=false`, пустой странице или отсутствии новых ключей; ошибка не исчерпывает источник, а поднимает `failed` для повтора.

## SearchSession — сессия поиска

| Поле | Тип | Описание |
|------|-----|----------|
| `generation` | number | Номер поколения; ответы с чужим поколением игнорируются |
| `query` | SearchQuery | Текущий запрос |
| `controller` | AbortController | Отмена сетевых запросов сессии |
| `sources` | SourceCursor[] | Курсоры всех источников |
| `pool` | RankedTrack[] | Отсортированные кандидаты, ещё не показанные |
| `displayedKeys` | Set<string> | Показанные `uniKey` |
| `allItems` | RankedTrack[] | Все показанные треки |
| `artistGroups` | ArtistGroup[] | Зафиксированные группы в порядке карточек |
| `loading` | boolean | Идёт загрузка порции |
| `exhausted` | boolean | Все источники исчерпаны |
| `error` | boolean | Последняя порция не загрузилась, нужен повтор |
| `failedSources` | number | Сколько источников не ответило |
| `shownCount` | number | Показано треков всего |
| `filterArtist` | string \| null | Активный фильтр по исполнителю |
| `batchSize` | number | Константа 30 |

**Инварианты**:
- `pool` не содержит `uniKey` из `displayedKeys`.
- `displayedKeys` не содержит дублей; размер равен `allItems.length`.
- `shownCount === allItems.length`.
- Каждый элемент `allItems` имеет ровно один `tier`; элементы с `artistGroupKey` не попадают в разделы `exact/related/similar`.
- `artistGroups.length ≤ 5`; каждый `count ≥ 2`.
- Одновременно выполняется не более одной загрузки (`loading`).

## Batch — порция

| Поле | Тип | Описание |
|------|-----|----------|
| `items` | RankedTrack[] | До 30 новых уникальных треков |
| `tiers` | `{ exact, related, similar }` | Разбивка по уровням для статуса |
| `hasMore` | boolean | Есть ли ещё кандидаты или неисчерпанные источники |

**Правила**: `items.length ≤ 30`; все `uniKey` уникальны и отсутствуют в `displayedKeys`; элементы отсортированы по `tier`, `score` desc, `seq` asc.

## Состояния сессии

```text
idle
  └─ search(query) → loading (первая порция)
        ├─ успех → ready
        └─ ошибка → error
ready
  ├─ scroll → loadingMore
  │     ├─ успех → ready
  │     └─ ошибка → error (показанное сохраняется)
  ├─ все источники исчерпаны → exhausted
  └─ search(newQuery) / close → cancelled
error
  ├─ retry → loadingMore
  └─ search(newQuery) / close → cancelled
exhausted
  └─ search(newQuery) / close → cancelled
cancelled → удаляется
```

## Порядок отображения

```text
#uniList
├── li.uni-section-heading[data-section=artists]        «Исполнители» (если есть группы)
├── li.uni-artist-card[data-artist-key]                  карточка 1
├── li.zaycev-item[data-artist=key][data-section=artist] треки группы 1
├── li.uni-artist-card[data-artist-key]                  карточка 2
├── li.zaycev-item[data-artist=key][data-section=artist] треки группы 2
├── li.uni-section-heading[data-section=exact]          «Точные совпадения»
├── li.zaycev-item[data-section=exact]                  точные, score desc, seq asc
├── li.uni-section-heading[data-section=related]        «По теме»
├── li.zaycev-item[data-section=related]                близкие
├── li.uni-section-heading[data-section=similar]        «Похожие»
└── li.zaycev-item[data-section=similar]                похожие в самом конце
```

Sentinel, индикатор загрузки и сообщение о конце списка находятся после `#uniList` внутри `#uniSheet` и не входят в разделы.
