# Quickstart Validation

## Prerequisites

- Open the app locally on `http://127.0.0.1:8080`.
- Ensure at least one track exists in the Library.

## Rename flow

1. Long-press a track row for about 600 ms.
2. Verify that a rename sheet opens.
3. Verify the input contains the existing title.
4. Delete unwanted text and save.
5. Verify the Library title and player title update.
6. Reload and verify the renamed title persists.
7. Repeat with an empty title and verify the original title remains.

## Cover auto-load flow

1. Open Settings → Обложки.
2. Find `Загружать автоматически для новых песен`.
3. Turn it on, reload, and verify it remains on.
4. Add a new track and verify cover lookup may start for it.
5. Turn it off, reload, and verify it remains off.
6. Add a new track and verify automatic lookup is not started.
7. Verify existing covers remain unchanged.
