# Implementation Plan: Topbar Layout Restoration

- Revert `styles.css` topbar padding to `10px 14px 8px`.
- Remove the topbar pseudo-element and all masking.
- Remove the extra global app-tab top padding.
- Add scroll-padding and scroll-margin for content tabs and their first child.
- Validate DOM geometry and screenshots in browser.
