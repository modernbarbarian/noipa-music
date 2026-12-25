# Feature Specification: Home favorite track and Second Chance discovery

**Feature Branch**: `029-home-favorite-second-chance`

**Created**: 2026-12-25

**Status**: Implemented

**Input**: User description: "добавь на главную Ваш любимый трек и Дать второй шанс ( запускается список песен с наименьшим прослушиванием в медиатеке. во время прослушивания будут подсказки: свайп вправо/лево как в Тиндер. оставить/удалить)"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See a favorite track on Home (Priority: P1)

A listener with saved music opens the Home screen and sees one card titled "Ваш любимый трек" with the track from their own library that they have listened to most, along with listening evidence and a control to play or pause it.

**Why this priority**: It gives Home a personal, immediately playable entry point based on real listening rather than guesses, and it works fully offline from the local library.

**Independent Test**: Listen to a library track past the meaningful-listen threshold, return to Home, and verify that card appears with that track, can play or pause it, and changes when another track becomes more listened.

**Acceptance Scenarios**:

1. **Given** the library has tracks but no meaningful listens yet, **When** the listener opens Home, **Then** the favorite card explains that the favorite is not determined yet and offers to open the library.
2. **Given** a track has crossed the meaningful-listen threshold, **When** Home is shown, **Then** the favorite card displays that track's artwork, title, artist, and listening count, and its play control starts or pauses that track.
3. **Given** two tracks have different play counts, **When** the favorite is chosen, **Then** the track with more plays wins; ties use total listening time and then the most recent listen.
4. **Given** the favorite track is deleted or the library is cleared, **When** Home refreshes, **Then** the deleted track is no longer shown and the next eligible track or the empty favorite state is shown.

---

### User Story 2 - Give tracks a second chance with swipe decisions (Priority: P1)

From Home the listener opens "Дать второй шанс". The app builds a queue of library tracks ordered from least listened to most listened, starts playing the first track, and shows large swipe hints. Swiping right keeps the track and advances; swiping left deletes it from the library and advances.

**Why this priority**: This is the core requested interaction. It turns forgotten or barely played songs into an active review flow and lets the listener keep or remove them while hearing them.

**Independent Test**: With a library containing tracks with different play counts, open Second Chance and verify playback starts, the least listened track is first, swiping right advances to the next track without deleting, swiping left removes the current track and advances, and the flow ends with a summary.

**Acceptance Scenarios**:

1. **Given** the library has several tracks, **When** the listener starts Second Chance, **Then** the queue starts with the least played track and auto-plays it.
2. **Given** the current card is dragged to the right past the decision threshold and released, **Then** the card animates away and shows the next track; the kept track remains in the library.
3. **Given** the current card is dragged to the left past the decision threshold and released, **Then** the card animates away, the track and its saved audio are deleted, and the next track starts automatically.
4. **Given** the card is released before the threshold, **Then** it snaps back and no decision is recorded.
5. **Given** all tracks have been reviewed, **Then** a completion state shows how many tracks were kept and deleted and offers to close the flow.
6. **Given** the listener closes the flow mid-queue, **Then** the overlay closes, the current kept track stays playing where possible, and no undecided tracks are changed.

---

### User Story 3 - Clear guidance, persistence, and alternate controls (Priority: P2)

Listening history and review history survive reloads and work offline. The swipe flow remains usable with buttons, keyboard arrows, and reduced motion, and it handles empty, tiny, and changing libraries gracefully.

**Why this priority**: The feature mutates the library, so discoverability, accessibility, and predictable persistence are required for it to be safe and usable on phones and desktop.

**Independent Test**: Simulate reload, single-track and empty libraries, use arrow keys and the Delete/Keep buttons, and verify deterministic ordering, updated labels, proper cleanup, and no interference with existing playback, mini player, or Now Playing.

**Acceptance Scenarios**:

1. **Given** listening and review history exists, **When** the app reloads, **Then** favorite order, play counts, total listening time, and second-chance ordering are preserved.
2. **Given** the queue has one track, **When** the listener keeps or deletes it, **Then** the completion summary appears with the correct counts.
3. **Given** there are no library tracks, **When** Home is shown, **Then** the favorite and Second Chance cards are not offered, and Second Chance cannot be opened.
4. **Given** keyboard focus is inside Second Chance, **When** ArrowRight is pressed or the Keep button is activated, **Then** the track is kept and the flow advances; ArrowLeft or Delete removes it.
5. **Given** the user prefers reduced motion, **When** a card is swiped, **Then** the decision still commits and advances without a long card fly-out transition.
6. **Given** the user drags the progress or seeks while listening, **When** listening is credited, **Then** only actual playback time is counted and seeking does not award fake listening time.

### Edge Cases

- Library is empty or all tracks are deleted while Home is visible.
- Only one track exists, or the last undecided track is deleted.
- A track ends naturally, repeats, is paused, or is interrupted by switching tracks.
- Remote HitmoX recommendation or preview playback must not be credited to the last local library track.
- Stored listening history is missing, malformed, or references tracks no longer in the library.
- The user closes the app or swaps the browser tab while a card is mid-swipe or playback is in progress.
- Swiping vertically must not accidentally trigger a keep/delete decision; a diagonal gesture uses horizontal distance only after horizontal intent is established.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST measure listening activity only for tracks playing from the user's local library, using actual playback time and not including remote recommendations, previews, or jumps caused by seeking.
- **FR-002**: The system MUST treat a listen as meaningful for the favorite once the track has been played for a threshold of 30 seconds or half its duration, whichever is shorter, or once it plays to the end; shorter pauses alone do not increment the play count.
- **FR-003**: The system MUST persist per-track play count, total listening time, last listen time, and last review time locally on the device.
- **FR-004**: Home MUST show a "Ваш любимый трек" card displaying the most played library track; ties MUST resolve by total listening time and then most recent listen.
- **FR-005**: When no track has a meaningful listen yet, the favorite card MUST show a clear undetermined state and an action to open the library instead of inventing a favorite.
- **FR-006**: The favorite card MUST let the listener play or pause that track and stay synchronized with the current playback state.
- **FR-007**: Home MUST show a "Дать второй шанс" entry when the library has at least one track, with a short explanation and a clear start action.
- **FR-008**: Second Chance MUST build its queue from all current library tracks ordered by ascending play count, then ascending total listening time, then ascending last review time, then ascending last listen time, with stable ties.
- **FR-009**: Opening Second Chance MUST start playback of the first queued track automatically and show its artwork, title, artist, listening context, and playback progress.
- **FR-010**: During Second Chance, the system MUST visibly hint that swiping right keeps and swiping left deletes, and MUST show decision stamps that strengthen as the card moves toward the threshold.
- **FR-011**: Releasing a horizontal drag past the decision threshold MUST commit the corresponding decision; releasing before the threshold or cancelling MUST spring the card back without changing data.
- **FR-012**: Keeping the current track MUST record its review time, leave it in the library, and advance to the next queued track; the kept track MUST remain until its turn ends.
- **FR-013**: Deleting the current track MUST remove the track and its stored audio from the library immediately after the swipe commits, clear its listening history, stop its playback, and advance; the UI MUST show the remaining queue or completion state accurately.
- **FR-014**: Second Chance MUST provide visible Delete and Keep buttons as accessible alternatives to swiping, plus ArrowLeft/ArrowRight keyboard decisions and Escape/Close to leave; focus MUST move into the overlay on open and return on close.
- **FR-015**: While Second Chance is open, it MUST cover the rest of the app above Now Playing, respect device safe areas, lock background scrolling, and integrate with the native back action without leaving duplicate overlays.
- **FR-016**: When the queue is exhausted, the system MUST show a completion view with counts of kept and deleted tracks and a Done action that closes the overlay.
- **FR-017**: Closing Second Chance early MUST leave the current track playing, restore normal player queue behavior, and not modify undecided tracks.
- **FR-018**: The queue and favorite ordering MUST update immediately after tracks are added, renamed, or deleted, and history for tracks no longer present MUST be pruned.
- **FR-019**: The feature MUST work offline for local library tracks, handle malformed or missing stored history by starting clean, and respect reduced-motion preferences for card transitions.
- **FR-020**: The feature MUST reuse the existing library, playback, deletion, toast, backdrop, theming, and service-worker caching conventions without regressing existing recommendations, search, lyrics, or Now Playing behavior.

### Key Entities

- **Listening record**: Per local track identifier, stores play count, accumulated listening time, last listen timestamp, and last review timestamp; persists locally and is removed with its track.
- **Favorite selection**: Derived view of the library using listening records; identifies at most one track and its evidence.
- **Second Chance queue**: Ordered snapshot of library tracks built from listening records for one review session, tracking the current item, remaining items, decisions made, and completion counts.
- **Review decision**: A keep or delete outcome for the current card, triggered by a committed swipe, a button, or a keyboard arrow.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The favorite card appears on Home within one render pass after the first meaningful listen and updates within one render pass after a more listened track overtakes it.
- **SC-002**: In a library of 20 tracks, the first Second Chance card is always the track with the lowest play count and lowest listening time according to the documented tie-break order.
- **SC-003**: At least 90% of trial swipes past the visible threshold commit on the first attempt, while releases below the threshold never mutate the library in automated tests.
- **SC-004**: Deleting through Second Chance removes the track from both the visible queue and persisted library in under 1 second on a typical phone, and the next card is visible without a blank screen.
- **SC-005**: Listening and review data survive a full reload in 100% of automated persistence tests, including corrupted-storage cases that recover to an empty history.
- **SC-006**: Keyboard-only and button-only users can complete a full Second Chance review and close it without touching a drag gesture.

## Assumptions

- "Любимый трек" means the track the user has listened to most in this local library, not a manually starred favorite; no separate favorite button is requested.
- The meaningful-listen threshold is 30 seconds or half the track duration when shorter, and reaching the natural end always counts as a meaningful listen.
- Listening time is stored as accumulated playback time; seeking, remote playback, and silent background pauses do not add listening time.
- A committed left swipe deletes the track from the local library without an extra confirmation dialog, matching the requested Tinder-like interaction; the visible hint, decision stamp, and threshold guard against accidental removal.
- Reviewing a track in Second Chance does not itself count as a play; an undecided or kept track is moved later in the queue through its review timestamp.
- The feature is local-only and does not send listening history to external services; the existing Home recommendations feed continues below the new local sections unchanged.
