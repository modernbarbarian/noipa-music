# Implementation Plan: Glass Back Navigation and Topbar Blur

**Branch**: `025-glass-back-topbar-blur` | **Date**: 2026-12-21 | **Spec**: [specs/025-glass-back-topbar-blur/spec.md](specs/025-glass-back-topbar-blur/spec.md)

**Input**: Feature specification from `specs/025-glass-back-topbar-blur/spec.md`

## Summary

Add compact Apple-style glass back buttons to Settings sub-sheets and the Songs view, and strengthen the frosted-glass blur behind the top panel. The implementation should reuse the existing native back stack, keep the active bottom tab stable, and make the top bar visibly blur content behind it without hurting readability.

## Technical Context

**Language/Version**: Vanilla JavaScript (browser ES modules / script), no build-time language upgrade.

**Primary Dependencies**: Existing app files (`index.html`, `styles.css`, `app.js`), browser CSS backdrop-filter support, existing `pushNativeBack` / `removeNativeBack` / `popNativeBack` helpers.

**Storage**: N/A. No persistent storage changes.

**Testing**: Browser-driven manual verification against `localhost:4173`, plus accessibility inspection for labels and focus.

**Target Platform**: Browser tab on macOS desktop; responsive viewport behavior matters.

**Project Type**: Web app UI/navigation feature.

**Performance Goals**: No measurable JavaScript regression; CSS blur remains acceptable on scroll and sheet transitions.

**Constraints**: Must preserve existing Settings close flow, bottom-tab state, and topbar layout. Backdrop blur must degrade gracefully where unsupported.

**Scale/Scope**: Small UI change: 1 shared back-button pattern, Settings sub-sheets, Songs view, topbar styling.

## Constitution Check

*Gates determined from `*.specify/memory/constitution.md`.*

- Local media library first: not affected.
- Safe external-source integration: not affected.
- No credential storage: not affected.
- No DRM/technical-limitation circumvention: not affected.
- Progressive enhancement / resilience: partially affected; backdrop blur must have a readable fallback.

**Gate result**: PASS, with a small UX enhancement note: the topbar and buttons must remain usable even if backdrop blur is unavailable.

## Project Structure

### Documentation (this feature)

```text
specs/025-glass-back-topbar-blur/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── checklists/
```

### Source Code (repository root)

```text
index.html
└── settings sheet DOM, Songs back button, topbar markup

styles.css
└── .topbar blur, .songs-back styling, new .glass-back button pattern, Settings sub-sheet headers

app.js
└── Settings sub-sheet open/close wiring, Songs back behavior, native back stack integration
```

**Structure Decision**: Single-page app in place; no new modules required. The feature is UI + navigation-state wiring only.

## Complexity Tracking

> Fill ONLY if Constitution Check has violations that must be justified

No violations. This is a targeted UI/navigation enhancement; no new architecture is required.
