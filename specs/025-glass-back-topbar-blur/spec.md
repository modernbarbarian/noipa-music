# Feature Specification: Glass Back Navigation and Topbar Blur

**Feature Branch**: `025-glass-back-topbar-blur`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User request: add Apple-style glass back buttons in settings sub-sheets and in the Songs view; replace the current “Media Library” back control with a proper back button; add or strengthen blur behind the top panel.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Return from Settings Sub-sheets with a Glass Back Button (Priority: P1)

When a user opens a Settings sub-section (for example icons, cache, about, lyric sources, cover art), they should see a compact glass back control that returns them to the main Settings sheet or previous Settings state. The control should feel Apple-like: rounded, translucent, soft highlight, minimal visual noise, and clearly tappable.

**Why this priority**: Settings sub-screens currently use a close control that can feel more like “dismiss” than “go back.” A back control improves navigation clarity and matches the requested Apple-style interaction.

**Independent Test**: Open any Settings sub-section and press the new back control. The user returns to the Settings list/sub-sheet entry point with no broken layout, no trapped state, and no duplicated history entries.

**Acceptance Scenarios**:

1. **Given** the user is on the main Settings screen, **When** they open a sub-section, **Then** the sub-section shows a glass back button and the previous close behavior remains available or is replaced in a way that does not block exit.
2. **Given** the user is inside a Settings sub-section, **When** they tap the glass back button, **Then** the app returns to the previous Settings view and the bottom tab remains “Settings.”
3. **Given** the user opens a different Settings sub-section after returning, **When** they tap back, **Then** the app returns to Settings again without accumulating stale navigation state.

---

### User Story 2 — Replace the Songs Back Control with an Apple-Style Glass Button (Priority: P1)

In the Songs / media-library view, the current “Медиатека” control should become a proper glass back button. It should communicate “back” primarily through shape and chevron, not just text, while preserving accessibility and clear labels.

**Why this priority**: This is explicitly requested and visible in the current Songs screen. It is a direct visual and interaction upgrade.

**Independent Test**: Open the Songs view and verify the old text-style “Media Library” control is replaced by a glass back button. Press it and confirm the app returns to the previous library or home state.

**Acceptance Scenarios**:

1. **Given** the user is in the Songs view, **When** they look at the top area, **Then** they see a compact Apple-style glass back control instead of the plain text “Медиатека.”
2. **Given** the user is in the Songs view, **When** they tap the glass back control, **Then** the app returns to the previous view (library overview or home, depending on current navigation state).
3. **Given** the user uses keyboard or assistive technology, **When** they focus the back control, **Then** it is announced as a back action and can be activated.

---

### User Story 3 — Stronger Blur Behind the Top Panel (Priority: P2)

The top panel should have a visible frosted-glass effect against the content behind it. The user requested “добавь блюр за этой панелью,” meaning the top bar should blur what is behind it rather than appearing as a flat translucent strip.

**Why this priority**: The top bar is always visible and affects perceived polish. Blur behind it should improve depth without harming readability.

**Independent Test**: Scroll or open screens where content passes under the top panel, then verify the panel has a visible frosted-glass blur effect and text remains readable.

**Acceptance Scenarios**:

1. **Given** content is scrolling under the top panel, **When** the user observes the panel, **Then** the panel visibly blurs the content behind it.
2. **Given** the top panel contains the app title and stats, **When** the panel is blurred, **Then** text remains readable and does not flicker.
3. **Given** the app runs in light or dark mode, **When** the top panel is displayed, **Then** the blur remains visually consistent and does not break layout.

---

### Edge Cases

- What happens when the user presses back at the root of Settings? The app should stay on Settings without crashing or navigating into a missing screen.
- What happens when the user uses the browser/system back gesture while a Settings sub-sheet is open? The app should not create an inconsistent state; if native back is not fully wired, the glass button must provide a reliable in-app return.
- What happens when the Songs back button is pressed from different entry points? It should return to the appropriate previous view, not always to a fixed screen.
- How does the topbar blur behave when content has no meaningful background (blank area, black player screen)? It should not create visual artifacts, excessive contrast, or unreadable text.
- How does the glass button appear in low-height viewports or compact screens? It should remain tappable and not overlap the title or stats.
- What happens if backdrop blur is unsupported? The panel and button should fall back to a solid or semi-solid glass-like tint that preserves usability.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST show a glass back button in every Settings sub-sheet.
- **FR-002**: The Settings back button MUST return the user to the previous Settings view without changing the active bottom tab away from Settings.
- **FR-003**: The app MUST replace the current Songs “Медиатека” control with an Apple-style glass back button.
- **FR-004**: The Songs back button MUST return the user to the appropriate previous view based on how they entered Songs.
- **FR-005**: The top panel MUST have a visible frosted-glass blur effect that blurs content behind it.
- **FR-006**: The top panel blur MUST preserve readability of the title, stats, and any top-bar actions.
- **FR-007**: The glass back buttons MUST be accessible with clear accessible names.
- **FR-008**: The glass back buttons MUST have visible pressed/focus states.
- **FR-009**: The design MUST remain consistent with the existing Apple-like translucent UI language.
- **FR-010**: The changes MUST not break the current Settings close behavior in a way that traps the user inside a sub-sheet.
- **FR-011**: The topbar MUST remain correctly positioned above scrolling content, with no overlap of content under it.
- **FR-012**: The feature MUST degrade gracefully in environments where backdrop blur is unavailable.

### Key Entities

- **Settings sub-sheet**: A secondary Settings surface reached from the main Settings list.
- **Songs view**: A media-library sub-view showing saved songs and the back control to return.
- **Top panel**: The persistent top bar showing app name/stats and context.
- **Glass back control**: A compact rounded translucent control with chevron or similar affordance.
- **Navigation state**: The relationship between the main tab, sub-sheet, and previous view.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of Settings sub-screens show a clearly visible back control.
- **SC-002**: A user can return from any Settings sub-screen to the Settings list in one tap of the new back control.
- **SC-003**: The Songs back control is no longer a plain text label; it is a glass back button and works in one tap.
- **SC-004**: Top-panel blur is visible in at least two different screen states (e.g., scrolling list and static settings) without reducing text readability.
- **SC-005**: No layout regression: title, stats, and bottom navigation remain visible and unoverlapped after the change.
- **SC-006**: No user is trapped in a Settings sub-sheet after using the new back control.
- **SC-007**: Keyboard/assistive technology users can reach and activate the back control on Settings sub-sheets and Songs.

## Assumptions

- The app keeps the existing bottom tab model; this feature improves in-tab sub-navigation rather than adding a separate router.
- “Apple-style” means rounded, translucent, soft-highlight controls with restrained color, not a pixel-exact copy of iOS.
- “Blur behind the top panel” refers to a backdrop blur/frosted effect on the top bar itself, not a full-screen blur.
- If the current Settings sub-sheets already have a close button, the new back control should not duplicate it confusingly; it should be the primary return affordance.
- The Songs back destination should be determined by the app’s current navigation behavior, not forced into a fixed route.
