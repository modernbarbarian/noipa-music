# Contract: Универсальный поиск — DOM и поведение

**Feature**: `003-ranked-universal-search`

## Элементы

| Элемент | Роль | Изменения |
|---------|------|-----------|
| `#uniSheet` | Скролл-контейнер панели (`overflow: auto`) | Без изменений |
| `#uniInput` | Поле запроса | Без изменений |
| `#uniGo` | Кнопка «Искать» | Без изменений |
| `#uniState` | Статус (`role="status"`, `aria-live="polite"`) | Текст обновляется по правилам ниже |
| `#uniList` | Плоский список результатов | Новые дочерние элементы |
| `#uniSentinel` | Пустой маркер конца списка | НОВЫЙ, после `#uniList` |
| `#uniLoader` | Индикатор подгрузки | НОВЫЙ, после sentinel |
| `#uniEnd` | Сообщение «Больше результатов нет» | НОВЫЙ, после loader |

```html
<ul class="zaycev-list" id="uniList"></ul>
<div id="uniSentinel" class="uni-sentinel" aria-hidden="true"></div>
<div id="uniLoader" class="uni-loader" role="status" aria-live="polite" hidden>
  <span class="spinner" aria-hidden="true"></span>
  <span id="uniLoaderText">Загружаем ещё…</span>
</div>
<div id="uniEnd" class="uni-end" role="status" hidden>Больше результатов нет</div>
```

## Структура `#uniList`

Разделы — плоские `<li>`; вложенные списки не используются.

| Элемент | Класс | Атрибуты |
|---------|-------|----------|
| Заголовок раздела | `li.uni-section-heading` | `data-section="artists\|exact\|related\|similar"` |
| Карточка исполнителя | `li.uni-artist-card` | `data-artist-key`, `data-match="exact\|prefix"` |
| Трек | `li.zaycev-item` | `data-section`, `data-artist`, `data-rank`, `data-seq`, `data-uni-key` |
| Заголовок группы | `div.uni-artist-name` | — |
| Кнопка фильтра | `button.uni-artist-filter` | `data-artist-key` |

Порядок разделов: `artists` → группы исполнителей → `exact` → `related` → `similar`.

## События

| Событие | Условие | Действие |
|---------|---------|----------|
| `click` на `#uniGo` | — | `startUniSearch(#uniInput.value)` |
| `Enter` в `#uniInput` | — | `startUniSearch(#uniInput.value)` |
| `IntersectionObserver` на `#uniSentinel` | `isIntersecting`, `rootMargin: '600px 0px'`, `root: #uniSheet` | `loadNextUniBatch()` |
| `scroll` на `#uniSheet` | fallback, если IO недоступен | `loadNextUniBatch()` при остатке < 200 px |
| `click` на `.uni-artist-filter` | — | Переключить фильтр `data-artist-filter` на `#uniList` |
| `click` на `#uniRetry` | показан при ошибке порции | `loadNextUniBatch()` |
| `closeUni()` | — | `abort()` активной сессии, очистка observer |

## Правила статуса `#uniState`

| Состояние | Текст (ru) | Класс |
|-----------|------------|-------|
| Идёт первая загрузка | `Ищем по всем источникам…` | `zaycev-state loading` |
| Есть результаты | `Найдено: N` + ` · не ответили: K` (если K > 0) | `success` |
| Точных нет, есть близкие | `Точных совпадений нет · Найдено: N` | `empty` |
| Ничего нет | `Ничего не найдено` | `empty` |
| Ошибка | `Не удалось загрузить результаты` + кнопка `Повторить` | `error` |

## Поведение прокрутки

- Полная перерисовка `#uniList` при подгрузке запрещена.
- Новый элемент вставляется в свой раздел по `data-rank`/`data-seq`.
- Если вставка происходит выше видимой области, `scrollTop` компенсируется на прирост `scrollHeight`; `overflow-anchor: none` на `#uniSheet`.
- Sentinel скрыт (`display: none`), пока идёт загрузка или источники исчерпаны.
- При исчерпании `#uniEnd` показывается, observer отключается.

## Фильтр по исполнителю

- `#uniList.uni-filtered` + `data-artist-filter="<key>"` скрывает через CSS все элементы, у которых `data-artist` не равен ключу, а также карточки других исполнителей и разделы `exact/related/similar`.
- Повторный клик по той же кнопке снимает класс и атрибут, возвращая полный список без перерисовки.

## Доступность и локализация

- Все новые подписи — через `t(key)` в `app.js`; ключи добавляются в `T` для `ru` и `en`.
- Заголовки разделов — `<li>` с `role="presentation"` и текстом; скринридер читает их как часть списка.
- `#uniLoader` и `#uniEnd` имеют `role="status"` и `aria-live="polite"`.
- Кнопки карточек и повтора имеют `type="button"` и текстовые подписи.
- `prefers-reduced-motion`: анимация спиннера отключается.

## Кэш

- `sw.js`: `CACHE = 'music-player-v38'`, `./search-ranking.js` добавлен в `ASSETS`.
- `index.html`: `<script src="./search-ranking.js" defer></script>` перед `app.js`.
