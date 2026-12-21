# Quickstart Validation: Newest-First Library and Compact Auto Theme Label

## Prerequisites

- A browser with IndexedDB support.
- A local library with at least three tracks added at different times, or the ability to add local audio files.

## Run

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173/` and navigate to the Library (`Медиатека`) and Settings (`Настройки`) tabs.

## Validation scenarios

1. **Existing library order**
   - Open the Library overview and the Songs list.
   - Confirm tracks are ordered by `addedAt` from newest to oldest, and quick songs show the top six in the same order.
   - Reload the page and confirm the order is unchanged.

2. **Newly added track appears first**
   - Add or import a local audio file while on the Library tab.
   - Confirm it appears as the first item immediately and remains first after reload.
   - Confirm the currently playing track and playback state are not interrupted by sorting.

3. **Equal/missing timestamps**
   - Optionally seed two tracks with the same `addedAt` and one with no `addedAt`.
   - Confirm same-time tracks keep a stable relative order and the undated track appears after dated tracks.

4. **Compact theme label**
   - Open Settings and confirm the theme options read "Дневная", "Ночная", "Авто".
   - Resize to 320 px (or use device emulation) and confirm "Авто" is fully visible on one line with no clipping or horizontal overflow in the segmented control.
   - Click "Авто", reload, and confirm the automatic preference remains selected and applied.

## Automated checks

```bash
node --check app.js
git diff --check
node --test tests/*.test.js
```
