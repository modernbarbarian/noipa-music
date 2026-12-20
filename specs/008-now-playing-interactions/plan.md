# Implementation Plan: Now Playing Interactions

**Branch**: `008-now-playing-interactions` | **Date**: 2026-12-21

## Summary
Add one down-swipe gesture to collapse the full-screen player and change the inline lyrics source picker into a per-track single-source selector that forces a fresh lyrics lookup.

## Technical Context
- Vanilla JavaScript, HTML and CSS PWA
- Track records are persisted in IndexedDB
- Existing lyrics cache is in-memory plus `track.lyrics`
- Existing worker API supports ordered source selection; the UI should pass exactly one source for per-track refresh

## Constitution Check
- Per-track preference stays local and has no credentials
- Lyrics source remains an isolated external lookup module
- Fresh lookup includes existing timeout/abort behavior

## Data Model
- `Track.lyricsSource`: optional source ID (`lrclib` or `netease`)
- `Track.lyrics`: cached lyrics result remains track-specific

## Implementation Files
- `app.js`: per-track source selection, lookup override, gesture recognition
- `styles.css`: no visual redesign; optional swipe feedback class if needed
- `specs/008-now-playing-interactions/*`: feature artifacts

## Validation
- Node syntax check for `app.js`
- Browser smoke test for source selection and downward swipe
- Track-change stale-result guard
