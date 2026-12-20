# Research: Search Mini Player

## Decision

Render Search and Download below the mini-player zone by lowering the search sheet's stacking level and constraining its bottom edge when a track is active.

**Rationale**: The existing mini player is already fixed above the bottom navigation. The sheet currently has a higher z-index and occupies the full area, so it can visually and interactively cover the mini player. A local layout state can expose the existing component without duplicating playback controls.

**Alternatives considered**:

- Keep the sheet unchanged and move the mini player into it dynamically: rejected because it duplicates a fixed app shell component and complicates state across tabs.
- Remove the bottom navigation in Search and Download: rejected because it changes navigation consistency and reduces usability.
- Hide the mini player in Search and Download: rejected because it violates the user's requirement.

## Decision

Add a body state for Search and Download and use it to apply different sheet bottom and height values only on that surface.

**Rationale**: Body classes already control player and navigation layout in the app; they are the smallest consistent mechanism.

## Decision

Reserve approximately 68px for the bottom navigation plus approximately 58px for the mini player, using the existing safe-area variables.

**Rationale**: It prevents the last result and download action from falling behind persistent controls while retaining the actual shared bottom navigation behavior.
