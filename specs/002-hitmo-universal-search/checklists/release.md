# Release Checklist: Hitmo Universal Search

**Purpose**: Requirements-quality review for releasing the Hitmo search/download feature.
**Created**: 2026-12-11
**Feature**: [spec.md](../spec.md)

**Note**: This custom checklist was generated for the release-quality review of the feature requirements.
**Review Ownership**: This checklist is a reviewer-owned requirements-quality review artifact. Mark an item `[x]` only when the reviewer determines the requirements-quality criterion is satisfied.
**Marker Semantics**: `[x]` means the criterion has been reviewed and satisfied for requirements quality. It does not mean implementation work is complete.

## Degradation and Outage Behavior

- [ ] CHK001 Are search degradation paths for direct 403/429, proxy 429, timeout, and malformed HTML explicitly defined so the user sees a non-hanging state? [Coverage, Spec §Edge Cases; Research §Decision]
- [ ] CHK002 Are download failures (non-200, empty body, non-audio MIME, non-MP3 Hitmo body) required to leave no library record and no stored blob? [Completeness, Spec §FR-011]
- [ ] CHK003 Is the timeout and retry expectation quantified for direct search, Yandex Turbo, Google Translate, and download? [Clarity, Plan §Performance Goals; Tasks §T009]

## Contracts and Security

- [ ] CHK004 Are allowlisted Hitmo CDN hosts, HTTPS-only, `.mp3`-only, and no arbitrary upstream URL stated as non-negotiable contract constraints? [Security, Contracts §hitmo-download]
- [ ] CHK005 Are CORS methods, exposed headers, and `OPTIONS` behavior specified for both search and download endpoints? [Consistency, Contracts §hitmo-search, §hitmo-download]
- [ ] CHK006 Is the absence of cookies, tokens, `Authorization`, `Next-Action`, and client-controlled upstream headers documented? [Security, Spec §FR-012; Constitution §3]

## Product Behavior

- [ ] CHK007 Is "best quality" defined measurably enough for duplicate resolution between Hitmo bitrate and other sources? [Measurability, Spec §FR-013]
- [ ] CHK008 Are iOS share-sheet and desktop download behaviors distinguished, including what happens when the user cancels the share sheet? [Completeness, Spec §FR-010; Tasks §T040]
- [ ] CHK009 Is the external-proxy dependency (Yandex Turbo / Google Translate) documented as an assumption with a maintenance owner? [Assumption, Research §Decision]
- [ ] CHK010 Is cache invalidation (`music-player-v33`) traceable to the feature's changed assets? [Traceability, Spec §FR-017; Tasks §T041]

## Notes

- Mark items `[x]` only after review confirms the requirement-quality criterion is satisfied.
- Leave items unchecked when they still require clarification, correction, or reviewer evaluation.
- `/speckit.implement` reads checklist checkbox state as a gate and must not modify markers.
- `checklists/requirements.md` has a separate built-in lifecycle maintained by `/speckit.specify` and `/speckit.clarify`.
