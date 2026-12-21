# Tasks: README refresh and GitHub release

**Input**: Design documents in `specs/026-readme-release/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `quickstart.md`

## Phase 1: Setup

**Purpose**: Verify the project and user-authorized release target.

- [x] T001 Confirm repository root, `main` branch, `origin/main`, current app behavior, and README drift in `/Users/darinka/noipa-music-main/README.md` and `/Users/darinka/noipa-music-main/.git/config`.

## Phase 2: User Story 1 - Accurate project documentation (Priority: P1)

**Goal**: Give users and contributors current setup, offline, feature, and maintenance guidance.

**Independent Test**: Check the README against the current app/source list; validate local paths and run the documented test command.

- [x] T002 [US1] Refresh feature, source, installation, local-run, test, storage, cache-update, Worker, and third-party notices documentation in `/Users/darinka/noipa-music-main/README.md`.
- [x] T003 [US1] Advance the precached app-shell cache key for this release in `/Users/darinka/noipa-music-main/sw.js`.
- [x] T004 [US1] Validate README links, removed obsolete setup/version claims, test command, and whitespace in `/Users/darinka/noipa-music-main/README.md` and the repository.

## Phase 3: User Story 2 - Publish current changes (Priority: P1)

**Goal**: Create one reviewable commit containing the requested current application and documentation changes and push it to GitHub.

**Independent Test**: The push succeeds to `origin/main`, `HEAD` equals the remote branch, and `git status` is clean.

- [x] T005 [US2] Review the complete tracked and untracked change set and stage only the requested project changes in `/Users/darinka/noipa-music-main/`.
- [x] T006 [US2] Commit the reviewed changes with a descriptive message in `/Users/darinka/noipa-music-main/`.
- [x] T007 [US2] Push the commit to `origin/main` and verify the resulting branch and working-tree state in `/Users/darinka/noipa-music-main/`.

## Dependencies and Execution Order

- T001 precedes all implementation and release tasks.
- T002 and T003 can run independently; T004 follows them.
- T005 follows all documentation and validation work. T006 follows T005. T007 follows T006.
- MVP scope: User Story 1, the README refresh and its validation.

## Parallel Opportunities

- T002 and T003 touch separate files and can be performed independently.
- T005–T007 are sequential because each release step depends on the preceding verified state.
