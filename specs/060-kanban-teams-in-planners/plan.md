# Implementation Plan: Kanban teams in the planners

**Branch**: `060-kanban-teams-in-planners` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/060-kanban-teams-in-planners/spec.md`

## Summary

`sprintsInRelease`, the one place that says which sprints a release has, starts returning the release iteration for a release-long team, marked `wholeRelease`. Header rows, lanes, capacity reads, meters and Members capacity already follow from that list. The rest of story 1 is the few places where a sprint as long as the release must act differently. Story 2 adds the plan's open assignees to the Members capacity model, which the page builds from data it already has.

## Technical Context

**Primary Dependencies**: nothing new.

**Storage**: none new; the capacity pages and the members keep their 1 hour caches.

**Performance Goals**: at most 3 requests more per release-long team, only while the Capacity planner is shown (FR-011).

**Constraints**: the mark is computed in the host and travels with the data; the page never works out which team is release-long.

**Scale/Scope**: checked against a project with 45 sprints per team in the release and 152 PBIs and Bugs directly in the release iteration.

## Constitution Check

- I: the rule reads only iterations, dates and selection; no team or process name, no setting. ✅
- II: no projected sprint, `late`, `same` or date to sync comes from the release iteration; "not a member" only when the members were read. ✅
- III: no new write. "Set capacity…" and the bars use the writes of 045 and 051. ✅
- IV: FR-011. ✅
- V: API-TEAM-19, 21 and 23 cover capacity on an iteration and entries of non-members. The first check below confirms them on an iteration that has children. ✅
- VI: the rule and its exceptions are in `src/core/planner` and `sharedBoard.ts`, all pure. ✅
- VIII, IX: no new component, colour or look, so no canvas round. ✅

## Project Structure

```text
src/core/planner/
├── release.ts            # the rule in sprintsInRelease; releaseNodes and defaultRelease (FR-001, FR-004)
├── cadences.ts           # no projection after a wholeRelease sprint (FR-003)
├── items.ts              # placementOf: the owner's release iteration; the item's mark (FR-002)
├── risks.ts, links.ts    # no late/same; lines as for an item with no sprint (FR-013)
├── snapshot.ts           # the mark on the items sent to the page
└── move.ts              # a drop on the release iteration has no place in the dates (FR-013)
src/store/
├── plannerDates.ts       # such items have no place in the derived dates (FR-013)
├── plannerStore.ts       # sharedBase carries the mark; finished items not "outside" (FR-005)
└── sharedCapacity.ts     # members read team by team (FR-010)
src/extension.ts          # the members dependency, one team at a time
src/webview/plannerProtocol.ts                 # the mark on SharedSprint and PlanItem
src/webview/planner/
├── sharedBoard.ts        # start of the view, cut bars, assignees, "not a member" (FR-006 to FR-009)
├── useSharedCapacity.ts  # passes the plan's open assignees and their names
├── board.ts              # keeps the item's mark for the arrows
└── fixtures.ts, sharedFixtures.ts, Screens.stories.tsx
src/webview/components/SharedCapacity/
├── model.ts, SprintBarView.tsx, PersonLane.tsx, SharedCapacity.module.css
└── README.md, SharedCapacity.stories.tsx
docs/guide/release-planner.md, docs/guide/people-and-capacity.md
specs/032, 033, 045       # edited in place (spec, Assumptions)
```

Tests sit next to each module.

**Structure Decision**: no new module. A separate "Kanban" path through the planners would repeat what a sprint already does in each of them.

**UI**:

| Component / screen               | Path                | Reference                                               | States                                           |
| -------------------------------- | ------------------- | ------------------------------------------------------- | ------------------------------------------------ |
| Release planner, By team         | existing, new data  | today's screens; the timeline's header row for the look | release-long team beside teams with sprints      |
| SprintBarView (Members capacity) | existing, behaviour | the sprint name in BoardAxis, which stays in view       | cut at the start; label in view while scrolling  |
| PersonLane label                 | existing, new text  | the "Team days off" line of the same label              | not a member; not a member with days off; member |

## Decisions

- **The rule lives in `sprintsInRelease`**: for a node release it looks at each team's sprints apart. A team with one below the node gets those, as today; a team with none gets its own sprint on the node, marked. Its callers pass several teams at once, so the function groups by team itself. Rejected: a check in each caller, since one that forgets it brings back a half-supported team. A date range does not change.
- **A mark, not a length test**: `wholeRelease` is set once by the rule. Rejected: "longer than N weeks", which is a guess.
- **Release menu and default** (FR-004): `releaseNodes` also takes a node that has children in the tree and is itself a dated sprint of a planner team. `defaultRelease` takes the first team's current sprint when it is such a node, before looking for its parent. Known limit: a sprint that is split into child iterations is offered as a release too. The tree cannot tell the two apart, and `planner.release` settles it.
- **Placement** (FR-002): `placementOf` returns nothing for the release node today. It first asks whether the owner team's sprint list for this release is the marked one, and then uses its dates untrimmed, so an old sprint of another release cannot shorten it.
- **Comparisons skip the mark** (FR-013): the item carries `wholeRelease` in the model and the snapshot. `dependencyBadge` and the kind of a dependency line treat it as an item with no days. Without this, every link between a Kanban item and a sprint item would say `same`, because the release overlaps every sprint.
- **Derived dates skip it too** (FR-013): `buildItems` gives such items no place, and `placeOf` tests the release node before the sprint list. Otherwise "dates to sync" would offer to stretch each of the team's Features over the whole release. A drop on the release iteration is placed as `null` in the three plans of `move.ts`, which `derivedDates` already reads as "no sprint".
- **Assigned outside** (FR-005): for a marked sprint, finished items are left out before `outsideCards`. Past sprints are not read, so today old finished work is not counted; this sprint is never past and would bring all of it in.
- **Start of Members capacity** (FR-006): the current sprints without the mark give the start. If there is none and a marked one exists, it is today. With no marked sprint the rule of today stays.
- **Cut bars**: the bar keeps its real dates, which the exact-hours card and its totals need, and gets the day it is drawn from. The bar, its card's anchor and its keyboard day use that one. The label and "Set capacity…" stick beside the people column as the axis names do; what clips them becomes `overflow: clip`, since `hidden` would stop the sticking.
- **Assignees come from the page's plan** (FR-007, FR-009): `useSharedCapacity` already receives the plan, so the list follows every change of it with no message and no request. Team names map to ids through the sprints of `sharedData`; a team with none there has no lane. Rejected: adding them in the host's `sharedData`, which is not sent again when an item changes.
- **"Open" is the snapshot's category** (FR-007): it folds Resolved into done, as the Release planner does (032/FR-008).
- **"Not a member"** (FR-008): shown when the team's member list is present and lacks the person. A team whose read failed is absent from `members`, not empty.
- **Members team by team** (FR-010): the dependency of `SharedCapacity` becomes "the members of one team", and the class gathers them and drops those that fail. Today one failure rejects them all. In the class it can be tested; in `extension.ts` it cannot.

## Data

```ts
interface TeamSprint {
  /* … */ wholeRelease?: true;
} // set only by sprintsInRelease
interface PlannerItem {
  /* … */ wholeRelease?: true;
} // and PlanItem of the snapshot
type SharedSprint = { /* … */ wholeRelease?: true };
interface SprintBar {
  /* … */ drawnFrom?: Day;
} // the view's first day, when the bar began earlier
interface TeamPart {
  /* … */ notMember?: true;
}
interface SharedBoardInput {
  /* … */ work?: readonly { personId: string; team: string }[];
}
```

## Messages

- `sharedData.sprints[]` and the plan's items gain the optional `wholeRelease`. No new message, command or setting.

## Checks

On the test organization, with a team that selected only a dated release iteration that has sprints below it for other teams:

1. Type 6 h a day for a person on that team's Capacity page in Azure DevOps: By team, By person and Members capacity show 6 h. Change it to 5 in Members capacity: Azure DevOps shows 5. Undo: 6.
2. Release planner: the team's header row and lane, its cards across the release, no projected sprint after it, no `same` on a card linked to another team's PBI, and no new "dates to sync".
3. Members capacity starts at the other teams' current sprint. Scroll right: the long bar's label stays in view.
4. Make that team the first planner team and clear `planner.release`: the planner opens the release iteration, not its parent.
5. Assign an open PBI to someone in no planner team: they are in Members capacity with "not a member". "Set capacity…" gives them hours. Close another person's only PBI: they leave the list.
6. A release with no such team looks the same as on `main` in the three board views.
