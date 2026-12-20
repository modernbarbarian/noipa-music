# Quickstart: Cover Art Sources

## Prerequisites

- Node 22+
- Cloudflare Wrangler authenticated for `noipa-audio-proxy`
- Local static server for the app: `python3 -m http.server 8765` from repo root

## Worker checks

```bash
cd cloudflare-worker
npx wrangler deploy
```

Curl each source:

```bash
BASE="https://noipa-audio-proxy.tuktarev99danil.workers.dev"
curl -s "$BASE/cover?source=deezer&q=Midge%20Ure%20The%20Man%20Who%20Sold%20The%20World&limit=3"
curl -s "$BASE/cover?source=netease&q=%D0%90%D1%80%D0%B8%D1%8F%20%D0%9D%D0%B5%D0%B1%D0%BE"
curl -s "$BASE/cover?source=musicbrainz&title=The%20Man%20Who%20Sold%20the%20World&artist=Midge%20Ure"
curl -s -o /dev/null -w '%{http_code}\n' "$BASE/cover?source=unknown&q=x"
```

Expected:
- 200 JSON with non-empty `candidates[].image` for Deezer (Midge Ure), NetEase (Ария Небо тебя найдёт), MusicBrainz (Midge Ure).
- 400 for unknown source.
- `access-control-allow-origin: *` on all JSON responses.

## Unit tests

```bash
node --test tests/*.test.js
```

Worker cover tests mock upstream fetch and cover:
- Deezer mapping (`album.cover_xl/cover_big/cover_medium`),
- NetEase `http:`→`https:` normalization,
- MusicBrainz CAA availability filtering and UA header,
- 400/405/502 behavior and CORS.

## Browser checks

1. Open `http://127.0.0.1:8765/?v=cover_sources_check`.
2. Settings → Обложки → «Источники обложек»: 4 rows (iTunes, NetEase Cloud Music, Deezer, MusicBrainz + Cover Art Archive).
3. Turn off iTunes and others, leave only NetEase; save; «Загрузить все обложки» on library containing «Ария — Небо» finds cover.
4. Leave only Deezer; Midge Ure track finds cover.
5. Leave only MusicBrainz; a known Midge Ure release finds cover (or falls back to another enabled source).
6. Try disabling the last enabled source → toast «Нужен хотя бы один источник обложек».
7. Reload → selection persists; settings subtitle lists enabled labels.

## Done criteria

- All 4 sources toggleable and persisted.
- Each source returns at least one valid cover candidate for its known test track via deployed Worker/direct API.
- `node --test tests/*.test.js` passes.
- Service worker cache bumped to v65.
