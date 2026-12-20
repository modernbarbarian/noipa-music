# UX Checklist: Library Duration and Rename Keyboard

**Purpose**: Validate requirements quality for aggregate duration and keyboard-safe rename behavior.
**Created**: 2026-12-21
**Feature**: [spec.md](../spec.md)

**Note**: This custom checklist is generated from Feature 013 requirements.
**Review Ownership**: Mark `[x]` only when the reviewer determines the requirements-quality criterion is satisfied; it does not mean implementation work is complete.

## Requirement Completeness

- [ ] CHK001 Are the duration sources and units required for the Library summary explicitly defined? [Completeness, Spec §FR-001]
- [ ] CHK002 Are missing or invalid track-duration scenarios specified for the aggregate? [Completeness, Spec §FR-002]
- [ ] CHK003 Are both compact-sheet layout and visual-viewport behavior specified for focused rename inputs? [Completeness, Spec §FR-003]
- [ ] CHK004 Are Save, Cancel, and close behavior explicitly preserved in the rename requirements? [Completeness, Spec §FR-004]

## Requirement Clarity

- [ ] CHK005 Is the rounding boundary for duration display unambiguous (for example, exact hour and minute output)? [Clarity, Spec §US1]
- [ ] CHK006 Is "compact" rename sizing quantified enough to remain consistent across iPhone viewports? [Ambiguity, Spec §US2]
- [ ] CHK007 Are localized Russian and English duration label formats explicitly specified? [Clarity, Spec §FR-001]

## Scenario & Edge-Case Coverage

- [ ] CHK008 Are zero-duration, sub-hour, exact-hour, and over-hour totals addressed? [Coverage, Edge Case]
- [ ] CHK009 Are keyboard open, keyboard resize, and keyboard close states addressed by the rename requirements? [Coverage, Edge Case]
- [ ] CHK010 Are portrait and landscape iPhone visual viewports included in the layout scope? [Coverage, Gap]

## Consistency & Measurability

- [ ] CHK011 Do Library count, size, and duration requirements preserve a consistent stats format? [Consistency]
- [ ] CHK012 Are acceptance criteria objectively measurable without implementation-specific wording? [Acceptance Criteria, Spec §Success Criteria]
- [ ] CHK013 Are rename actions consistent with the existing app's save/cancel/close semantics? [Consistency, Spec §US2]

## Notes

- Reviewers should not mark items based only on browser implementation behavior.
- `/speckit.implement` reads checklist state as a gate and must not modify markers.
