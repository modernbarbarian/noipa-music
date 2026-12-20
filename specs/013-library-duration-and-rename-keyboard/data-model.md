# Data Model: Library Duration and Rename Keyboard

## Library Summary

- Track count: existing integer count.
- Total size: existing byte sum.
- Total duration: sum of valid positive track duration seconds.

## Formatting Rules

- Below 60 minutes: rounded whole minutes plus `мин` in Russian or `min` in English.
- 60 minutes or more: whole hours plus remaining whole minutes.
- Missing/invalid duration: contributes zero.

## Rename Viewport State

- `visualViewport.height`: available visible height.
- `visualViewport.offsetTop`: top offset from the layout viewport.
- Fallback: existing CSS safe-area and layout viewport behavior.
