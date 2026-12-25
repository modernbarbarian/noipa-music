# Data Model: Standalone iPhone topbar safe-area layout

No persisted data or storage schema changes.

## Layout Tokens

| Token / element | Type | Value / rule | Purpose |
|---|---|---|---|
| `--safe-top` | CSS length | `env(safe-area-inset-top, 0px)` | Device status-bar inset |
| `--topbar-top` | CSS length | `calc(var(--safe-top) + 8px)` | Shared topbar offset and reserved flow space |
| `body` padding-top | CSS length | `var(--topbar-top)` | Reserves flow space before topbar/content |
| `.topbar` top | CSS length | `var(--topbar-top)` | Keeps sticky position aligned with reserved space |
| `body::before` | Fixed strip | `height: var(--topbar-top)`, `z-index: 31`, `background: var(--bg)` | Covers status-bar strip while scrolling |
| `sw.js` `CACHE` | String | `music-player-v71` | Invalidates old precached shell |

## Theme Coupling

`body::before` uses `var(--bg)`, so it follows both dark and light palettes when `data-theme` changes on `<html>`.
