# Quickstart: Standalone iPhone topbar safe-area layout

## Run tests

```bash
node --test tests/*.test.js
```

Expected: 60 tests pass, including `tests/pwa-safe-area.test.js`.

## Check in browser with simulated safe area

```bash
python3 -m http.server 8080
```

Open <http://localhost:8080/>, then in DevTools console or browser evaluate:

```js
document.documentElement.style.setProperty('--safe-top', '59px');
```

Check computed geometry:

- `getComputedStyle(document.body).paddingTop` → `67px`
- `topbar.getBoundingClientRect().top` → `67`
- `topbar.getBoundingClientRect().bottom` ≤ first visible content top
- `getComputedStyle(document.body, '::before').height` → `67px`
- scroll down: topbar remains at 67 px and no content appears above the fixed strip.

## On iPhone 15

After updating the hosted files with `sw.js` cache `music-player-v71`, reopen the installed app (close/reopen if needed). The topbar should sit below the status bar and no longer cover library/search/settings content.
