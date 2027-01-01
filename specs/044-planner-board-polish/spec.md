# Feature Specification: Release planner: board polish

**Feature Branch**: `044-planner-board-polish`

**Created**: 2026-12-10

**Status**: Placeholder, to specify (Release planner in parts, [README](../README.md#release-planner-in-parts))

## Scope

Rules no other part takes:

- Release statistics in the footer, with its popover: done, not planned, not estimated; Scope, Open, Time, Load, Gaps, LATE and FREEZE (PLANNER-168).
- Colour by Epic, Feature, team, person or skill, and shade by readiness or risk (PLANNER-37; `shadeOf` in `src/core/planner/colours.ts` is written but unused).
- The parent mismatch badge PAR: area or release that does not match the parent's (PLANNER-114).
- Milestones of a Delivery Plan (PLANNER-27, left by 032/FR-010).
- The whole hover card (PLANNER-41): assignee, progress of a Feature or Epic, span and readiness (its chain is 042/FR-012); a popover on the RefBadge of a card.
- What is shown: dependency arrows, Bugs, Done Features, Done PBIs, Features with no PBIs, hover cards (PLANNER-42, 55, 65, 141).
- Smaller: the "too big" warning (82), small Epic and Feature cards (151), the old badges `pinned` (16) and those of a Feature (17).
- To decide: other link types than dependencies and Related (Duplicate, Tests…): not a port.

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`. To specify, on branch `044-planner-board-polish`: `/speckit-specify` with `--number 044 --short-name planner-board-polish --allow-existing-branch`, so it reuses this folder.
