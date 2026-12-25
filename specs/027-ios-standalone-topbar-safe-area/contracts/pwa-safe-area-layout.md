# UI Layout Contract: PWA safe-area topbar

## Required Markup Metadata

- Viewport includes `viewport-fit=cover`.
- `apple-mobile-web-app-capable` is `yes`.
- `apple-mobile-web-app-status-bar-style` is `black-translucent`.

## CSS Contract

1. `:root` defines `--topbar-top: calc(var(--safe-top) + 8px)`.
2. `body` has `padding-top: var(--topbar-top)`.
3. `.topbar` has `position: sticky` and `top: var(--topbar-top)`.
4. `body::before` is `position: fixed`, spans the top, has `height: var(--topbar-top)`, `background: var(--bg)`, `pointer-events: none`, and `z-index: 31`.

## Behavioral Contract

- At scroll 0, the topbar top equals `body` padding-top; the topbar bottom does not exceed the first content element's top.
- During scroll, the topbar top remains equal to `--topbar-top`.
- The strip above the topbar remains opaque in the active theme and does not block taps.
- Existing overlays with `z-index` 32 and above keep painting above the strip and provide their own safe-area padding.

## Regression Test

`tests/pwa-safe-area.test.js` asserts these CSS and HTML invariants.
