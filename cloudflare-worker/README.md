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
