# Research: Standalone iPhone topbar safe-area layout

## Root Cause

`index.html` already opts into edge-to-edge layout (`viewport-fit=cover`, `black-translucent` status bar). In iOS standalone mode the viewport begins under the status bar, so `--safe-top` resolves to roughly 59 px on iPhone 15 (0 px in a normal browser tab).

`.topbar` was `position: sticky; top: calc(8px + var(--safe-top))` while `body` had no top padding. A sticky element keeps its original flow space near the top of the document and is only visually shifted down to satisfy `top`. Its box was therefore painted about 67 px below where the content flow expected it, covering the beginning of `.content`. In a browser tab the shift was only 8 px and hidden by the content's 10 px top padding, so the bug was visible only in standalone mode.

## Decisions

- **Reserve flow space on body** using the same `--topbar-top` token as the sticky top position. This aligns the topbar's painted top with the end of its flow space, so content begins below it at every safe-area value.
- **Cover the status-bar strip** with `body::before` (`position: fixed`, height `--topbar-top`, background `var(--bg)`, `pointer-events: none`). Scrolled content passes under the topbar glass but cannot appear behind the clock/status indicators.
- **Stacking**: use `z-index: 31` for the strip, above page content and `.search-tab-sheet` (15) but below rename-track (32), lyrics (40), sheets (50–60), splash (100), now-playing (1000), topbar (200), and bottom navigation (300). Full-screen overlays at 32+ already paint their own background and reserve safe-area padding.
- **Single token** avoids future drift between `body` padding and `.topbar` sticky top.
- **Cache bump** to `music-player-v71` required because `styles.css` is precached by the service worker and installed iPhones otherwise keep the old shell.

## Alternatives Considered

- Only increase `.content` top padding: rejected because it would not fix overlap for arbitrary content/sticky elements and would not cover scrolled content in the status-bar area.
- Change topbar to `position: fixed`: rejected because it would require additional spacer markup/logic and alter existing subpage and scroll behavior.
- Add a DOM spacer element: rejected; CSS token + body padding is smaller and keeps existing HTML structure.
- Hide topbar in standalone: rejected; topbar is primary navigation chrome.

## Validation Evidence

Simulated `--safe-top: 59px` in Chromium on `http://localhost:8080/`:

- Initial: `body padding-top = 67px`, topbar `top = 67px`, `bottom = 140.398px`, content `top = 140.398px`, first visible child `top = 160.398px`, no overlap; scrim `height = 67px`.
- After scroll 400 px: topbar remained at `top = 67px`, `bottom = 140.398px`, scrim `67px`, first child moved to `-239.602px` beneath the covered strip/topbar.
- Browser console errors: none.
- `node --test tests/*.test.js`: 60 passed.
