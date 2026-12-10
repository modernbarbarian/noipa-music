# Data model: Яндекс Музыка — перенос медиатеки со скачиванием

## Сущности

### YandexSession
Сессия авторизации пользователя в Яндекс Музыке.
- `token: string` — OAuth-токен (только в памяти сессии, не сохраняется)
- `login?: string` — логин пользователя Яндекса
- `expiresAt?: number` — время истечения токена (ms)
- `connectedAt: number` — время подключения

### YandexTrack
Один трек из Яндекс Музыки, подготовленный к импорту.
- `id: string` — идентификатор трека в Яндекс Музыке
- `title: string` — название
- `artists: string[]` — исполнители
- `album?: string` — альбом
- `durationMs: number` — длительность
- `coverUrl?: string` — URL обложки
- `available: boolean` — доступен для скачивания
- `downloadUrl?: string` — временная ссылка на скачивание (получается через прокси)
- `bitrateKbps?: number` — битрейт (до 320)

### YandexPlaylist
Плейлист пользователя в Яндекс Музыке.
- `kind: string` — тип плейлиста
- `id: string` — идентификатор
- `title: string` — название
- `trackCount: number` — количество треков
- `selected: boolean` — выбран для импорта

### DownloadJob
Задача скачивания одного трека.
- `trackId: string` — идентификатор трека
- `status: 'queued' | 'downloading' | 'done' | 'failed' | 'skipped'`
- `progress: number` — 0..100
- `error?: string` — текст ошибки
- `savedTrackId?: string` — id сохранённой записи в локальной медиатеке

### DownloadBatch
Группа задач скачивания.
- `id: string`
- `total: number` — всего треков
- `done: number` — готово
- `failed: number` — с ошибкой
- `skipped: number` — пропущено
- `cancelled: boolean`
- `startedAt: number`

## Связи
- `YandexSession` имеет wiele `YandexPlaylist`.
- `YandexPlaylist` имеет wiele `YandexTrack`.
- Каждый `YandexTrack` порождает один `DownloadJob` при скачивании.
- `DownloadJob` входит в `DownloadBatch`.
- Успешно скачанный трек создаёт запись в локальной медиатеке (существующая схема IndexedDB: `tracks` + `blobs`).

## Валидация (принцип 2 constitutions)
Перед сохранением в медиатеку каждый трек проходит проверку:
- blob не пустой;
- MIME-тип аудио;
- сигнатура MP3 для аудио-файлов;
- обязательные поля: `title`, хотя бы один `artist`.

## Состояния DownloadJob
`queued → downloading → done` (успех)  
`queued → downloading → failed` (ошибка сети/Яндекса)  
`queued → skipped` (трек недоступен, требует подписки, защищён)  
Любой état → отменён пользователем (AbortController).
