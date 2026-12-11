# Contract: `GET /hitmo-search`

## Purpose

Search Hitmo (`https://music.hitmo.net/`) for audio tracks for Universal Search. The Cloudflare Worker fetches Hitmo's search HTML through direct/Yandex Turbo/Google Translate fallbacks because browser CORS and Cloudflare egress restrictions block direct access. Returns only safe normalized fields. No secrets.

## Request

```http
GET /hitmo-search?q=<query> HTTP/1.1
Accept: application/json
```

- `q`: required non-empty string after trim; max length recommendation 200. Minimum 1. Hitmo URL path uses the trimmed lowercased query. 
- No `Cookie`, `Authorization`, `Next-Action`, `Referer`, `Origin`, token, session, `Content-Type`, or arbitrary upstream URL accepted from client. 
- `query='test'` known smoke. 
- `OPTIONS /hitmo-search` returns `204`, CORS `Access-Control-Allow-Origin:*`, `Access-Control-Allow-Methods: GET, OPTIONS`, `Access-Control-Allow-Headers: Content-Type`. 
- `POST` not required; if received return `405`. 

### Upstream Hitmo request (Worker internal)

Try in order until one returns `2xx`:

```http
GET https://music.hitmo.net/search/<encodeURIComponent(query.trim().toLowerCase())>
Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8
Accept-Language: ru-RU,ru;q=0.9,en;q=0.8
User-Agent: ...
```

```http
GET https://translated.turbopages.org/proxy_u/ru-en.en/https/music.hitmo.net/search/<encoded-query>
```

```http
GET https://music-hitmo-net.translate.goog/search/<encoded-query>?_x_tr_sl=ru&_x_tr_tl=en&_x_tr_hl=en
```

- Direct Hitmo returns `403` from Cloudflare egress; Yandex Turbo returns the same Next.js page HTML; Google Translate is a secondary fallback and can return `429`. 
- `fetch` `redirect:'follow'`, `credentials:'omit'`; no `Cookie`, `Authorization`, `Next-Action`, `Origin`, `Referer`, or client-supplied headers. 
- `AbortController` with `HITMO_TIMEOUT_MS`; reject non-2xx; report the tried statuses in the error, not the query.

### Upstream Hitmo HTML parsing

The page contains `self.__next_f.push([1,"..."])` chunks. Parse every chunk as a JSON string, concatenate, find the `"list":[` marker, and balanced-bracket parse the array. The array items include `id`, `fileId`, `artist`, `title`, `version`, `duration`, `bitrate`, `size`, `play`, `download`, `imageInfo`.

- If `"list":[` is missing, return `502`. 
- `items=[]` returns `tracks=[]`. 
- Malformed JSON or non-array `list` returns `502`; source failure is tolerated by the app. 
- Parsing is deliberately limited to the Next.js Flight payload; no arbitrary HTML scraping.

## Success response

```json
{
  "tracks": [
    {
      "id": "hitmo-6188179",
      "source": "Hitmo",
      "sourceName": "Hitmo",
      "sourceId": "6188179",
      "hitmoTrackId": 6188179,
      "title": "Test",
      "artist": "Test",
      "version": "",
      "duration": 290,
      "qualityKbps": 128,
      "bitrate": 128,
      "size": 4639872,
      "image": "",
      "thumbnail": "",
      "downloadUrl": "https://d1.hitmo.net/....mp3",
      "playUrl": "https://p1.hitmo.net/....mp3",
      "downloadAvailable": true
    }
  ]
}
```

- `image`,`thumbnail`,`version`,`size`,`bitrate`,`qualityKbps`,`downloadUrl`,`playUrl`,`sourceUrl`,`artistSlug`,`artistUrl`,`sourceName` omitted or `''` when unavailable. 
- `imageInfo.imageUrl=null` → `image=''`. 
- `artist=''` → `artist='Hitmo'`. 
- `title` required. 
- `duration` seconds. 
- `qualityKbps=bitrate`. 
- `size` bytes. 
- `downloadUrl=download || play || ''`; `playUrl=play || download || ''`. 
- `downloadUrl`,`playUrl` only set if `isAllowedHitmoAudioUrl`. 
- `id`,`sourceId`,`hitmoTrackId` stable `fileId ?? id`. 
- `Content-Type: application/json`, `Access-Control-Allow-Origin:*`, `Cache-Control: no-store`. 
- Response `tracks` length limit `HITMO_SEARCH_LIMIT` 10-20; no fake results. 

## Empty query

```json
{ "tracks": [] }
```

- No upstream request for `q.trim()===''`. 
- App `unifiedSearch` also returns `[]`. 
- `400` acceptable if `q` missing; `tracks=[]` simpler. 

## Errors

```json
{ "error": "Hitmo search failed", "tracks": [] }
```

- `400` `q parameter required` / invalid query. 
- `502` upstream `!response.ok`, timeout, invalid Flight, invalid `items`, network error. 
- `500` unexpected. 
- All error JSON CORS. 
- App `searchHitmo` catches and returns `[]`; Universal Search continues other sources. 

## Frontend registration

```js
{ name: 'Hitmo', search: searchHitmo, qualityKbps: 128 }
```

```js
async function searchHitmo(query) {
  const trimmed=String(query||'').trim();
  if (!trimmed) return [];
  const res=await fetchWithTimeout(`${workerBase}/hitmo-search?q=${encodeURIComponent(trimmed)}`, {headers:{Accept:'application/json'}}, 15000);
  if (!res.ok) return [];
  const data=await res.json();
  return Array.isArray(data.tracks) ? data.tracks : [];
}
```

`fetchUniAudioUrl` maps Hitmo `playUrl/downloadUrl` to `/hitmo-download`, not to raw Hitmo CDN. `unifiedSearch` deduplicates with `Hitmo` priority, applies no global 30-track truncation, and returns `Hitmo` results first; `renderUniTracks` labels `Hitmo`. 

## Requirement traceability

- FR-001 `Hitmo` source. 
- FR-002 fields. 
- FR-003 no invented results. 
- FR-004 per-source failures. 
- FR-013 `qualityKbps`, dedup, `Hitmo` preference. 
- FR-019 no global result truncation. 
- FR-020 `Hitmo` results first. 
- FR-014 no `YouTube`. 
- SC-001 known query `test`, `fileId=6188179`. 
