# Quickstart: Fix Universal Search

## Prerequisites

- Node.js 22+
- Cloudflare account with the `noipa-audio-proxy` worker (Wrangler OAuth)
- Local static server on port 8080

## Local run

```bash
cd /Users/darinka/noipa-music-main
python3 -m http.server 8080
```

Open http://localhost:8080, open a plugin with the universal search field (Yandex Music import → «Найти везде» / universal search), and search `кино`.

## Worker deploy

```bash
cd /Users/darinka/noipa-music-main/cloudflare-worker
npx wrangler login   # once
npx wrangler deploy
```

Expected: `https://noipa-audio-proxy.tuktarev99danil.workers.dev` responds to `/` with `{"ok":true,...}`.

## Checks

1. **Worker health**: `curl -s https://noipa-audio-proxy.tuktarev99danil.workers.dev/` → `ok: true`.
2. **HitmoX merge**: `curl -s "https://noipa-audio-proxy.tuktarev99danil.workers.dev/hitmo-search?q=kino"` → tracks from both `Hitmo` and `HitmoX` (when the site answers).
4. **Browser search**: first batch under 5 s, counts show at most 1 dead source, artist card first for `кино` / `nirvana`.
5. **Infinite scroll**: scroll to the end three times → batches of 30 unique tracks, then the end marker.
6. **Retry**: temporarily point the worker base to a dead host → error block with retry, no perpetual loader; restore the host.

## Unit tests

```bash
cd /Users/darinka/noipa-music-main
node --test tests/*.test.js
```

Expected: all ranking tests pass (15 assertions in `tests/search-ranking.test.js`).
