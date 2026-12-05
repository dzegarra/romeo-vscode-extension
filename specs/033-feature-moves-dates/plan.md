# Implementation Plan: Release planner, part 2 (Feature moves and dates)

**Branch**: `main` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

## Summary

Port OLD (= `vscode-azdo-workitems`) `plannerDerivedDates`, `plannerSync`, `plannerFeatureMove`, `plannerParentDrop`, `plannerMultiMove` and the picks into 032's layout: pure planning in `src/core/planner`, writes through 032's `plannerWriter`, drags in the page's `usePlannerDrag`. What changes from OLD: columns become each team's sprints by day (032/FR-003, FR-004), the date fields come from a setting (FR-001), the team of a dropped item is its team field value (FR-008), and picked cards land in their own team's sprint on the drop day (FR-010).

## Technical Context

Only what this feature adds to docs/architecture.md and to 032's plan:

- **Performance Goals** (FR-012, FR-013): a load costs nothing more (the date fields join 032's batch fields when set). A Feature drag, a move of several or a drop on a Feature: one batched read of the moved items, their Tasks and the missing children of the Features and Epics whose dates change (≤ 200 per request), then one PATCH per item. Sync: one batched fresh read, one PATCH per item. Undo: one read and one PATCH per item.
- **Scale/Scope**: OLD's first sync wrote about 180 items; a Feature drag moves up to about 20 PBIs; picks up to about 30 cards.

## Constitution Check

- I: the date fields are named by the user (FR-001), checked per type against `workitemtypes` fields (API-PROC-8) and their `dateTime` type (API-WI-14); unstarted = the Proposed category; the parent link is `System.LinkTypes.Hierarchy-Reverse` (API-PROC-10); the team field and its default value come from API-TEAM-6. 032's `noProcessNames` test covers the new modules.
- II: an item with a child not read, a PBI in a sprint outside the release, or a type without the named fields: dates left alone with a reason, never a guess.
- III: every write behind a dialog (Feature drag, several cards, parent drop and sync always ask), while unlocked, with `test /rev`; the host plans again and refuses what the webview allowed wrongly.
- IV: Performance Goals. V: the parent swap in one PATCH (remove `/relations/{index}`, add `Hierarchy-Reverse`) is not verified yet: the first task of implement checks it on the five projects and records it in docs/azure-devops-api.md (API-WI-25) before the write is coded. The rest reuses API-WI-9, -22, -24.
- VI: derived dates, sync plan, Feature shift, parent drop and several-card plans are pure, tested on the four processes' fixtures of 032.
- IX UI: all faithful ports; the drop highlight is 032's approved variant, drawn once per involved lane (FR-014).

**Gate**: passes.

## Project Structure

```text
src/core/planner/
  derivedDates.ts   # FR-002: Start/Target per Feature and Epic from sprint days, or "left alone" + reason (OLD plannerDerivedDates)
  dateFields.ts     # FR-001: which named fields apply to which type
  sync.ts           # FR-004: mismatches on load, the sync plan, "same list" check (OLD plannerSync)
  featureShift.ts   # FR-005/006: shift by N of the lane team's sprints, refusals (OLD plannerFeatureMove)
  parentDrop.ts     # FR-007/008: new parent, other lane's team field value and sprint, Tasks (OLD plannerParentDrop)
  multiMove.ts      # FR-010: each picked item to its team's sprint on the drop day, all or none (OLD plannerMultiMove)
  picks.ts          # FR-009: pick, clear, keep on reload (OLD webview plannerPicks)
  move.ts, writes.ts, drop.ts, undo.ts   # + date lines (FR-003), relation ops, Feature/parent/several drop targets
src/store/plannerStore.ts    # date fields in the batch; children-read flags for the bar
src/store/plannerWriter.ts   # new plan kinds; sync with progress and Cancel between items
src/views/plannerPanel.ts    # new messages
src/webview/planner/         # usePlannerDrag (Feature, picks, Feature target), App (bar, picks, Esc)
src/webview/components/      # SyncBar, SyncDialog (new ports); DragLayer, PlanCardItem, PlanCard, MoveDialog (extended)
package.json                 # setting romeo-azdo.planner.dateFields
docs/guide/release-planner.md
```

**Structure Decision**: as 032: one pure module per OLD planning module, so each ports with its tests; the writer and the dialog stay one, with new plan kinds instead of new writers.

**UI**:

| Component / screen                         | Path | Reference                                                | States                                                    |
| ------------------------------------------ | ---- | -------------------------------------------------------- | --------------------------------------------------------- |
| SyncBar                                    | port | OLD `SyncBar`                                            | mismatches, writing N of M, cancelled, hidden when locked |
| SyncDialog                                 | port | OLD `SyncDialog`                                         | list, long list, changed since (re-plan)                  |
| DragLayer: Feature box, "+N", parent label | port | OLD `DragLayer`; drop highlight of 032 per involved lane | allowed, refused with reason, other lane                  |
| PlanCard: Feature as drop target           | port | OLD `PlanCard` outline                                   | target, refused                                           |
| PlanCardItem: picked ring                  | port | OLD `PlanCardItem`                                       | picked, picked and dragged (dashed place)                 |
| MoveDialog: date, parent and team lines    | port | OLD `MoveDialog` (design part A)                         | dates changed, unchanged, left alone, several items       |

## Decisions

- **Date fields setting**: an object `{ start, target }` of reference names (owner, 2026-12-05). A field applies to a type when that type's field list has it and its type is `dateTime`; else the options panel says "<Type> has no <field>". Rejected: amending constitution I for the `Microsoft.VSTS.Scheduling.*` names.
- **Derived dates by days**: span = min start day and max finish day of the children's sprints (032's `TeamSprint` days, or the iteration tree's dates for another team's sprint). Written as `YYYY-MM-DDT00:00:00Z`, compared by UTC day (API-WI-9). An item is "complete" when every child id in its relations was read; the bar counts only complete items, the move planner reads the missing ones first. The load reads the Features' and Epics' batch with `$expand=relations` (owner, 2026-12-05: a correct bar at once is worth a bigger answer; the API takes no `fields` with `$expand`, so that batch returns all fields), so their child ids are known with no extra request.
- **Shift unit**: the index of the lane team's created sprints (projected ones count only to refuse). Grab sprint = the team's sprint at the grab day; target = the one at the pointer day; between gaps, the nearest earlier sprint. Rejected: shifting by days, which lands PBIs between sprints across cadences.
- **Several cards**: target day = the pointer's day; each item's team sprint containing it (`drop.ts` per lane). All refusals are checked before any write; the dialog groups lines per item.
- **Parent swap**: one PATCH on the child: `test /rev`, `remove /relations/{index}` (index from the fresh read), `add` the `Hierarchy-Reverse` relation, plus area/team field and iteration for another lane. A link-only swap does **not** raise the child's rev (API-WI-25), a swap with a field write does: undo takes the rev from the write's answer, never "rev + 1"; the old parent's index is resolved again at undo time (OLD decision).
- **Other lane's sprint**: the target team's sprint that holds the start day of the item's current sprint; the team field value of the Feature when the target team owns it, else the team's `defaultValue` (API-TEAM-6); a team with no default value refuses the drop.
- **Sync writes**: OLD order and progress: one group, PATCH per item, Cancel stops after the current item (partial group). On confirm the host re-plans from a fresh read and stops if the list differs from the confirmed one.
- **Picks live in the webview** (as OLD): sent with the drop as ids; the host re-reads and re-checks them.

## Data

```ts
type DateFields = { start?: string; target?: string }; // setting; empty = no date writes
type Derived =
  | { id: number; start: Day; target: Day; old: { start?: Day; target?: Day } }
  | { id: number; leftAlone: "childNotRead" | "outsideRelease" | "nothingPlanned" | "noField" };
type Shift = {
  featureId: number;
  lane: string;
  by: number;
  moves: { id: number; to: TeamSprint }[];
  staying: { id: number; why: string }[];
};
type ParentDrop = {
  id: number;
  oldParent?: number;
  newParent: number;
  teamValue?: { old: string; new: string };
  to?: TeamSprint;
};
type DropTarget = /* 032 */ { kind: "sprint" | "feature" | "several"; refused?: string /* … */ };
// ChangeGroup lines gain `relation?: { rel; oldParent?; newParent }` for undo.
```

## Messages

- Setting `romeo-azdo.planner.dateFields` (`{ start, target }`, default `{}`).
- Webview → host: `dropFeature {featureId, lane, grabDay, day}`, `dropOnFeature {ids, featureId, lane}`, `dropSeveral {ids, day}`, `syncDates`, `confirmSync`, `cancelSync`. Host → webview: `dateMismatches {features, epics, items}` with `plan`; `writeProgress` gains `{done, total}` for sync.

## Checks

1. Scrum, Team C (3 weeks): drag a Feature one sprint right: its Proposed PBIs and Proposed Tasks move, the started one stays; Undo puts all back.
2. Set `dateFields` to the start and target fields: the bar counts mismatches; Sync dates writes them; Cancel midway leaves an undoable partial group. Empty setting: no bar, no date lines.
3. Drop a PBI of Team A on a Feature in Team C's lane: parent, area and sprint are Team C's; open Tasks follow; Undo restores the old parent.
4. Pick a PBI of Team A and one of Team C, drop on a day in both teams' sprints: both land; on a gap of Team C: refused, nothing written.
5. Basic (Epics are the card level, no group level), Agile, CMMI and the inherited project: Feature drag and parent drop work with their level names.
