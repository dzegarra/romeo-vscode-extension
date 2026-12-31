# Implementation Plan: Release planner: move to another release and split

**Branch**: `041-next-release-split` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/041-next-release-split/spec.md`

## Summary

The pure rules of the old `plannerRelease.ts` are ported to `src/core/planner`, with levels and state categories instead of type and state names, a picked target instead of the next number, and a choice of part per Epic and Feature. The host reads the family and the possible parts and sends them to the page as plain data; both sides run the same plan, so ticking a PBI or changing a part costs no request. A new `ReleaseMover` in the store writes; Undo stays in `PlannerWriter`, which learns to set a created copy aside.

## Technical Context

**Primary Dependencies**: `cmdk` (with Radix), which baby-ui's `combobox` needs.

**Storage**: the change log (`globalState`) gets a new kind of line. Nothing in the dialog is kept.

**Performance Goals**: FR-016. For an Epic of 5 Features, 30 PBIs and 60 Tasks: about 6 reads to open, 2 to pick a target.

**Constraints**: writes one at a time through the shared writer (036/FR-013); creates go through `src/azdo/gateway.ts`, as an item that does not exist has no revision.

**Scale/Scope**: families up to about 500 items; iteration trees of several hundred nodes; up to 1,000 possible parts in a target.

## Constitution Check

- I: levels, categories and fields come from the process; the only `System.*` names are shared by all. The `[tag]` ignored in titles (FR-007) is any bracketed text and only affects a suggestion. ✅
- II: a child that cannot be read blocks; equal candidates suggest nothing; a target with no dates says that the order is unknown. ✅
- III: written only after "Move" or "Split", from a fresh read that must match the dialog; revision test on every change. ✅
- IV: cost stated in FR-016; nothing is read before the menu entry is used. ✅
- V: API-WI-18, 25, 26, 28 and API-PROC-5, checked on the test organization. ✅
- VI: targets, parts, plan and undo decisions are pure and tested on the four processes. ✅
- VIII, IX: two dialog variants need approval first (blocking design task). ✅

## Project Structure

```text
src/azdo/endpoints/wit.ts           # createItem: fields and several links in one write (+ test)
src/core/planner/
├── releaseTargets.ts               # new: the iteration tree as rows, which can be picked, "past" (+ test)
├── releaseFamily.ts                # new: classified family, candidates, suggested parts (+ test)
├── releaseMove.ts                  # new: planRelease (move and split): steps, lines, trees, signature (+ test)
├── releaseMenu.ts                  # new: menu context, `when`, parse, package.json entries (+ test)
├── releaseFixture.ts               # new: a family per process, for tests and stories
└── undo.ts, writes.ts              # created copies (+ tests)
src/store/
├── releaseMover.ts                 # new: open, target, confirm, cancel (+ test)
├── plannerDates.ts                 # dates after a move out of the release (+ test)
├── plannerWriter.ts                # lends patch and read; Undo of created lines (+ test)
└── plannerStore.ts                 # all dated sprints of the planner teams on the plan (+ test)
src/commands/plannerRelease.ts      # new: the two commands (+ test)
src/views/plannerPanel.ts, src/extension.ts, package.json
src/webview/plannerProtocol.ts, src/webview/contextMenu.ts
src/webview/components/
├── TargetPicker/                   # new folder: iteration tree in a combobox
├── PartRow/                        # new folder: "joins", "new copy", "moves itself"
├── ReleaseMoveDialog/              # new folder, port
├── SplitDialog/                    # new folder, port
├── PlanCardItem/                   # the card's level for the menu
└── ChangeLogPanel/                 # created lines
src/webview/planner/                # App.tsx, usePlannerWrite.ts, Screens.stories.tsx
docs/azure-devops-api.md (done), docs/guide/release-planner.md, specs/README.md, specs/032-release-planner/spec.md, specs/033-feature-moves-dates/spec.md
```

**Structure Decision**: `plannerWriter.ts` is near 1,500 lines and only patches items, so creating and moving a family gets its own class, as 040 did. Undo is one loop over the lines of a group, and a group here mixes patches and copies, so it stays there.

**UI** (`/ui-design` first, dark theme, 700 px; the owner approves before view code). `TargetPicker` and `PartRow` are looked for in `baby-ui`, `shadcn` and `spectrum-ui` before building them:

| Component / screen          | Path              | Reference                                        | States                                                                                                                   |
| --------------------------- | ----------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| TargetPicker                | new design        | `PickerPopover`, `IterationPicker`               | empty, open, search, no match, past, not pickable, no iteration to pick, loading                                         |
| PartRow                     | new design        | `PickerPopover`, `TextField`, `RefBadge`         | suggested, several possible, new copy with title, moves itself, choosing                                                 |
| ReleaseMoveDialog           | variant of a port | old `ReleaseMoveDialog`; `Modal`, `SprintDialog` | no target, loading, ready, split because of started work, red lines, order unknown, nothing to move, changed, read error |
| SplitDialog                 | variant of a port | old `SplitDialog`; `Modal`                       | no target, nothing ticked, ticked, rows that stay, part exists, two copies, red lines, changed, read error               |
| ChangeLogPanel: copies      | port              | today's lines                                    | created, set to Removed, stays with its reason                                                                           |
| Menu, footer, pending cards | port              | Assign to…, "Creating sprints · 3 of 8…"         | moving, splitting, cancelled                                                                                             |

## Decisions

- **One plan function for both actions**: `planRelease(family, target, choices)`, where a split is a move of one Feature with ticked items. A Feature with started work inside a move takes the same path (FR-004), so the two cannot drift apart. Rejected: the old pair `planMoveRelease` and `planSplit`, which calls one from the other.
- **The page plans, the host plans again**: the page gets the classified family (unstarted, started, finished) and the candidates, never process data. "Move" sends the choices and the signature of the plan shown; the host reads afresh, plans and compares. A difference sends the new data back with `changed` and writes nothing (FR-012), as Sync dates does.
- **What is in the release shown** (FR-003): the iteration is the release node or below it or, for a range, one of the sprints it shows. The same test hides those iterations in the picker, so the two always agree.
- **Targets** (FR-002): computed on the tree read fresh. Ancestors of the release, or of the range's sprints, are drawn for the structure and cannot be picked.
- **Candidates in one query** (FR-007, FR-008): the types of the Epic and Feature concerned, `UNDER` the target, not Removed; type, title, state, team field and parent. The Related links come from the originals, read with their relations, so candidates need none. The picker of a part lists finished ones too; the suggestion skips them.
- **Reading by level**: the item with its relations, then its Features, then their PBIs and Bugs, all with relations, then the Tasks with few fields; and the Epic of a Feature. Asked ids that do not come back are the "cannot be read" of the edge cases and block.
- **What a copy gets** (FR-009): Area Path always, and the team field when it is another one. The always required fields come from `typeFields` (cached 24 h), leaving out the `System.*` ones, which are set apart. In the seven test projects those all have a default (API-WI-28), so copying them keeps the original's value rather than making the write possible. A field a custom rule requires is not known here: Azure DevOps' message is shown (FR-012).
- **Created items and references**: a step that needs a copy's id names it by a reference, resolved while writing, as in the old writer. A copy that fails stops everything after it.
- **Iteration and parent in one patch**: by the index of a read just before, with `test /rev` (API-WI-25).
- **Dates** (FR-013): cleared or set in the same patch as the move, so no item is written twice. What stays uses the reads of 033 with the moved items taken out of their parents. The rule "the target is a sprint of the team of all their PBIs" needs every dated sprint of the planner teams, so the plan carries them; a team the planner does not show counts as "not its sprint", and the dates are cleared.
- **Undo of a copy** (FR-015): its line keeps the type and the revision of the create. A child added or taken away does not raise that revision (API-WI-18, 28), so Undo reads the links afresh: no children and the same revision, then the type's Removed state; anything else keeps the copy, with its reason. The children go back first, as the lines run newest first. The group stays "partly applied" while a copy remains, as 040 does.
- **No Removed state** (Basic, CMMI): the copy stays and is named. Rejected: deleting it to the recycle bin, which the spec rules out.
- **Menu** (FR-001): the cards already carry a menu context for "Assign to…"; they get their level and whether they are finished. The command checks the same keys, and the host checks the lock and the plan again.
- **Lock**: opening, picking a target and confirming count as uses. Locking closes the dialog and writes nothing; a write under way finishes (032/FR-011).
- **Cancel between items**: a new message, not `cancelSync`, so that neither can stop the other's write.
- **After writing**: the usual reload. The moved items leave through the plan's own query, with no special case.

## Data

```ts
type Work = "unstarted" | "started" | "finished";
type FamilyItem = {
  id: number; type: string; level: "group" | "card" | "requirement" | "bug" | "task";
  title: string; state: string; work: Work; iteration: string; inRelease: boolean;
  teamValue: string; parentId?: number; related: number[]; from?: Day; to?: Day;
};
type PartCandidate = { id: number; type: string; title: string; teamValue: string; finished: boolean };
type PartChoice = { join: number } | { copy: string } | "itself"; // copy: its title
type ReleaseChoices = { target: string; parts: Record<number, PartChoice>; ticked?: number[] };
type ReleaseStep =
  | { kind: "create"; ref: string; type: string; from: number; parent?: number | string; title: string }
  | { kind: "move"; id: number; to: string; parent?: number | string; dates?: SyncFields | "clear" }
  | { kind: "dates"; id: number; dates: SyncFields };
// ChangeLine
created?: { type: string; from: number };
```

`parent` is an id, or the `ref` of a copy. Successor links between the family and the plan come from the model the page already has.

## Messages

- Commands `romeo-azdo.planner.moveToRelease` and `romeo-azdo.planner.splitToRelease`, on the card's context menu only.
- Host → page: `releaseDialog { mode, family, targets, changed? } | null`, `releaseParts { target, candidates } | { target, error }`.
- Page → host: `releaseTarget { path }`, `confirmRelease { choices, signature }`, `cancelRelease` (closes the dialog, or stops the write after the current item), `retryRelease` (reads the family again after items that could not be read).
- `writeProgress.what` also takes `"move"` and `"split"`.

## Checks

1. Scrum project: move a Feature with three unstarted PBIs, one of them of another team, to another release: iterations, Tasks, the Epic's copy and its links are right in Azure DevOps. Move a second Feature of that Epic: the copy is suggested.
2. Move an Epic with a started, a finished and an open Feature, with and without a part in the target.
3. Split a Feature twice into the same target; edit one moved PBI by hand; undo both: one copy is Removed, the edited PBI and its copy stay with their reasons.
4. Basic and CMMI: move, split and undo; the copy stays and Changes links to it.
5. A date range over a project with sprints only: move a Feature to a later sprint, with the date fields set and not set.
6. Change a PBI's state in the browser while the dialog is open: confirming shows the new plan. Cancel a long move halfway, then undo it.
