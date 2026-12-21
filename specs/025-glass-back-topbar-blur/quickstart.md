# Quickstart: Glass Back Navigation and Topbar Blur

## Prerequisites

- Start the app in the browser and open the running local URL.
- Confirm the bottom tabs include **Настройки** and **Медиатека**.
- Have at least one Settings sub-sheet available.

## Validation Steps

### 1. Settings sub-sheet back button

1. Open **Настройки**.
2. Open any sub-section (for example cache, about, lyrics sources, or cover art).
3. Confirm the sub-sheet shows a compact glass back button.
4. Press it.

**Expected result**

- You return to the main Settings screen.
- The bottom tab remains **Настройки**.
- The sub-sheet does not stay open and no stale state remains.

### 2. Multiple Settings sub-sheets

1. Open one sub-sheet.
2. Press back.
3. Open a different sub-sheet.
4. Press back.

**Expected result**

- Each return lands on the Settings main surface.
- There is no accumulation of duplicate history entries or broken navigation.

### 3. Songs back button

1. Open **Медиатека**.
2. Enter the Songs view.
3. Confirm the previous plain “Медиатека” text control is replaced by a glass back button.
4. Press it.

**Expected result**

- You return to the library overview.
- The back button behaves as a true back affordance, not just a label.

### 4. Topbar blur

1. Scroll a content area under the top panel.
2. Observe the panel while content passes behind it.

**Expected result**

- The panel visibly frosts/blurs the content behind it.
- Title and stats remain readable.
- No layout shift, overlap, or flicker is introduced.

### 5. Fallback check (if available in the environment)

1. Disable backdrop blur in the browser or use an environment that lacks support.

**Expected result**

- The topbar and back buttons remain usable with a fallback tint.
- The UI does not become unreadable.

## Links

- UI contract: [contracts/ui.md](contracts/ui.md)
- Data model: [data-model.md](data-model.md)
- Plan: [plan.md](plan.md)
