# Feature Specification: README and release commit

**Feature Branch**: `main`
**Created**: 2026-12-21
**Status**: Draft

## User Scenarios & Testing

### User Story 1 - Accurate project documentation (Priority: P1)

A visitor opens the repository README and sees an accurate description of current features, navigation, themes, icons, expanded player behavior, source integrations, local storage, and deployment steps.

**Why this priority**: README is the first implementation and setup reference.

**Independent Test**: Read README and confirm every major current feature and launch command is present and no obsolete cache/version/navigation claims remain.

### User Story 2 - Publish current changes (Priority: P1)

The repository owner asks to publish the completed work to GitHub in one coherent commit.

**Why this priority**: Current UI and documentation changes must be preserved and shared.

**Independent Test**: `git status` shows a clean branch after commit and `git push` succeeds to `origin/main`.

## Functional Requirements

- **FR-001**: README MUST describe offline local media, external sources, PWA installation, themes, expanded player, and current icon options.
- **FR-002**: README MUST use verified local launch and cache instructions without stale obsolete values.
- **FR-003**: The implementation commit MUST include only repository changes belonging to the requested work and must not discard unrelated user work.
- **FR-004**: The service-worker shell cache version MUST be advanced when publishing changed precached app assets.
- **FR-005**: A commit MUST be created and pushed to the configured GitHub remote after documentation and validation.

## Success Criteria

- README contains current feature and setup sections and no duplicated or obsolete navigation text.
- Git working tree is clean after push.
- Push reaches `origin/main` successfully.
