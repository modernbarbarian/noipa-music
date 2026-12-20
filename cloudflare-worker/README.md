# Noipa Music Audio Proxy (Cloudflare Worker)

Бесплатный прокси-сервер для Piped API с фоллбеком на несколько зеркал.

## Что делает

- Принимает `GET /audio?videoId=...` → возвращает сырой аудио-поток (Blob)
- Принимает `GET /stream/{videoId}` → возвращает JSON в формате Piped API
- Ходит в Piped API (8 зеркал), если одно не работает — переходит на другое
- CORS включён (можно вызывать из Noipa Music или из браузера)

## Как задеплоить

### 1. Установить wrangler CLI (если не установлен)

```bash
npm install -g wrangler
```

### 2. Авторизация

```bash
cd /Users/darinka/noipa-music-main/cloudflare-worker
npx wrangler login
```

Откроется браузер → войди в Cloudflare Dashboard.

### 3. Деплой

```bash
npx wrangler deploy
```

Worker будет доступен по адресу:
```
https://noipa-audio-proxy.<your-username>.workers.dev
```

### 4. Подключение к Noipa Music

Открой `app.js` и найди массив `YOUTUBE_API_BASES` (строка ~1107).
Замени `<YOUR_SUBDOMAIN>` на твой username:

```js
const YOUTUBE_API_BASES = [
  'https://noipa-audio-proxy.<your-username>.workers.dev',
  'https://pipedapi.ducks.party',
  // ... остальные
];
```

## Как работает

1. Noipa Music вызывает `fetchYoutubeConversionSource(videoId)`
2. Приложение ходит в `https://noipa-audio-proxy.<username>.workers.dev/stream/{videoId}`
3. Worker ходит в Piped API (несколько зеркал)
4. Worker возвращает JSON с `audioStreams` и `videoStreams`
5. Noipa Music скачивает сырой аудио-поток через `fetchRemoteSourceBlob()`
6. Noipa Music конвертирует в MP3 через `NoipaVideoToMp3Plugin` (FFmpeg WASM)
7. MP3 кладётся в IndexedDB

## Обложки треков

Для поиска обложек Worker принимает:

```text
GET /cover?source=deezer&q=<query>
GET /cover?source=netease&track_name=<title>&artist_name=<artist>
GET /cover?source=musicbrainz&title=<title>&artist=<artist>
```

Источники и ответ:

- `deezer` — candidates из Deezer Search API;
- `netease` — candidates из NetEase Cloud Search; `http://` в URL обложки заменяется на `https://`;
- `musicbrainz` — release groups из MusicBrainz с проверкой фронт-обложки через Cover Art Archive;
- неизвестный source или пустой query → `400` с `candidates: []`;
- сбой upstream → `502` с `candidates: []`;
- все JSON-ответы имеют `Access-Control-Allow-Origin: *`.

Пример:

```bash
curl "https://noipa-audio-proxy.tuktarev99danil.workers.dev/cover?source=netease&track_name=%D0%9D%D0%B5%D0%B1%D0%BE%20%D1%82%D0%B5%D0%B1%D1%8F%20%D0%BD%D0%B0%D0%B9%D0%B4%D1%91%D1%82&artist_name=%D0%90%D1%80%D0%B8%D1%8F"
```

## Локальный тест

```bash
cd /Users/darinka/noipa-music-main/cloudflare-worker
npx wrangler dev
```

Откроется `http://localhost:8787`

Проверка:
```bash
curl "http://localhost:8787/stream/dQw4w9WgXcQ"
```
