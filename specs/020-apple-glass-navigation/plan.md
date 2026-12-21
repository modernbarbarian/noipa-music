# Implementation Plan: Apple glass navigation

**Branch**: `020-apple-glass-navigation` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Refine the existing top bar and bottom navigation into independent, inset translucent panels. Preserve all tab behavior while adding a moving glass active capsule and native-style motion.

## Technical Context

- Existing vanilla HTML/CSS/JavaScript application.
- CSS already exposes theme variables for surface and topbar transparency.
- Active tab state is managed by `setActiveTab()` in `app.js`.
- Browser verification targets the running app at `localhost:4173`.

## Constitution Check

- Local media remains unchanged.
- No external source or credential behavior changes.
- Fallback, validation, and existing offline behavior remain untouched.

## Project Structure

- `styles.css`: chrome panel styling and transitions.
- `index.html`: active-tab selection element markup.
- `app.js`: capsule position synchronization.
- `specs/020-apple-glass-navigation/tasks.md`: implementation checklist.

## Phase 0: Research

Decision: use CSS `backdrop-filter: blur(...)` and translucent layered surfaces.
Rationale: Native-feeling separation with existing static surfaces.

Decision: use transform-based capsule movement.
Rationale: Smooth, composited motion avoids layout thrashing and follows Hallmark motion rules.

## Phase 1: Design

- Top bar: inset shell with 20–24 px radius, surface blur, border highlight, and subtle shadow.
- Bottom nav: inset shell with 22 px radius and 56–64 px tall capsule region.
- Active capsule: absolute child that follows the active button by transform and scale transitions.
- Reduced motion: disable transition and transform timing while retaining state.
