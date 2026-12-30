# Implementation Plan: Release planner: creating sprints

**Branch**: `040-creating-sprints` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/040-creating-sprints/spec.md`

## Summary

The pure rules of the old `plannerSprints.ts` are ported to `src/core/planner`, changed from "one node per team under the release" to "one iteration per distinct last sprint, beside it". A new `SprintCreator` in the store runs and undoes the writes, next to `PlannerWriter`, which lends it its busy flag and its change log. The page gets a button on the axis and the ported dialog. A drop that needs projected sprints opens that dialog, and the host replays the move after the creation.

## Technical Context

**Primary Dependencies**: nothing new.

**Storage**: the change log (`globalState`) gets a new kind of line. The draft in the dialog is not kept.

**Performance Goals**: FR-018. For 2 sprints shared by 4 teams: 1 read, 10 writes, then a plan load with 3 reads per team of the cadence.

**Constraints**: writes one at a time through `src/azdo/gateway.ts`; the axis is shared by every board (058), so the button comes in as content, not as planner logic.

**Scale/Scope**: up to about 10 teams in a cadence and 10 projected sprints.

## Constitution Check

- I: names come from the team's own last sprint; no team, sprint or release name in the code. ✅
- II: a check of Undo that cannot be read keeps the sprint. ✅
- III: written only after "Create"; the host checks the draft again. Iterations have no revision, so Undo compares name, parent, dates and identifier instead. ✅
- IV: cost stated in FR-018; no read before the dialog. ✅
- V: API-TEAM-24 and API-TEAM-25, checked on 2026-12-30. ✅
- VI: names, drafts, checks, steps and undo decisions are pure and tested. ✅
- VIII, IX: two variants need approval first (blocking design task). ✅

## Project Structure

```text
src/azdo/endpoints/
├── wit.ts                      # createIteration, readIteration, deleteIteration (+ test)
└── work.ts                     # addTeamIteration, removeTeamIteration (+ test)
src/core/planner/
├── sprintDrafts.ts             # new: drafts, names, checks, summary, steps (+ test)
├── sprintUndo.ts               # new: may this iteration be deleted, and the lines (+ test)
├── cadences.ts                 # nextLabel shared with the names, keeps leading zeros (+ test)
├── drop.ts, featureShift.ts, multiMove.ts   # "needs sprints" instead of a refusal (+ tests)
└── undo.ts, changes.ts         # skip and keep sprint lines (+ tests)
src/store/
├── sprintCreator.ts            # new: open, create, undo (+ test)
├── plannerWriter.ts            # needs sprints → the creator; replay of the move (+ test)
├── plannerStore.ts, teamStore.ts   # forget the iteration tree and the sprints of some teams (+ tests)
src/views/plannerPanel.ts       # the new messages, writes behind the lock (+ test)
src/extension.ts                # wiring
src/webview/plannerProtocol.ts
src/webview/components/
├── BoardAxis/                  # cellAction: content in a cell; "creating" look
├── SprintDialog/               # new folder, port
├── DragLayer/                  # the "create" label
└── ChangeLogPanel/             # sprint lines
src/webview/planner/            # App.tsx, board.ts, usePlannerDrag.ts, usePlannerWrite.ts, Screens.stories.tsx
docs/guide/release-planner.md, specs/README.md, specs/032-release-planner/spec.md, specs/033-feature-moves-dates/spec.md
```

**Structure Decision**: `plannerWriter.ts` is already over 1,300 lines and is about work item patches; iterations have no `rev`, so their writes get their own class, as capacity did (045).

**UI** (`/ui-design` first, dark theme, 700 px; the owner approves before view code):

| Component / screen           | Path              | Reference                                                          | States                                                                                       |
| ---------------------------- | ----------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| BoardAxis: button in a cell  | variant           | old `PlannerAxis`; today's projected cell                          | rest, narrow, hover, focus, creating, locked (none)                                          |
| SprintDialog                 | variant of a port | old `SprintDialog`; `Modal`, `DateField`, `TextField`, `TeamBadge` | one, several, shared and own iterations, no name, exists, warnings, blocks, opened by a drop |
| DragLayer: "Drop to create…" | variant           | the approved drop label                                            | item, Feature, several                                                                       |
| ChangeLogPanel: sprint lines | port              | today's capacity lines                                             | created, added, partly applied, undone                                                       |

## Decisions

- **Iterations from the cadence's last created sprint** (FR-003): its `members` have each team's path; teams are grouped by that path. The parent is the path without its last segment, so a date-range release and nested releases need nothing special. Rejected: the release as parent (old), which is wrong for both.
- **The host builds the drafts, both sides check them**: `openSprints` reads the tree and sends drafts plus what the checks need (names beside each last sprint, with dates; usual weekdays; the teams' other sprints; working days). The page runs the same pure checks on each key press; the host runs them again on "Create" against the plan and that tree. A creation by someone else in between ends in a 409, which stops it (FR-011).
- **Names checked before writing** (FR-008): the characters, `CON`-like reserved names and 255 characters of API-TEAM-24 (c) are blocks, so a bad second name cannot leave a half creation. Only `CON` was checked of the reserved ones; the other Windows device names are blocked too, as an assumption.
- **Reuse an existing iteration** (FR-006): it makes a second try after a partial creation work, and serves projects that create a year of iterations ahead. The identifier comes from the tree read.
- **Errors by `typeKey`, not status**: no permission on iterations is a 404 `UnauthorizedAccessException`, on a team a 500 `TeamSecurityException` (`isNoTeamWritePermission`). The old check of 401 and 403 would never match.
- **Undo checks first, then deletes only the node** (FR-013): deleting takes it off the teams by itself. Rejected: the old order (off the teams first), which leaves a sprint in use without its teams. The node is read by path and must have the identifier, the dates and no children; then a WIQL `UNDER` count; then each team's capacity (API-TEAM-19). `$reclassifyId` is never sent.
- **Undo order**: iterations newest first. Removing a reused one from a team needs no check: it moves nothing.
- **Sprint lines in the log**: `ChangeLine.sprint` with `id: 0`, as `capacity` has. `planUndo` skips them; `undo` of a group with sprint lines goes to the creator, by the same `owns` test the shared capacity uses. A group never mixes both kinds.
- **Forget, then load**: after a creation or an Undo, drop the cached iteration tree and the team metadata of the cadence's teams only, then `plannerStore.load()`. `teamStore` gets `forget(team ids)`; `clear()` would read every team again. The timeline and the sidebar read the same team cache, so they see the new sprints at their next load.
- **"Needs sprints" as a result** (FR-015): `dropTarget`, `featureDropTarget`, `shiftFeature` and `checkGroupDrop` return `needs: { cadence, starts }` where they refuse a projected sprint today, after every other check, so other refusals keep their order. The Capacity planner and `parentDrop` turn it back into today's text.
- **Replaying a move** (FR-016): the writer keeps the drop request and the created sprints by position in the cadence. After the reload it calls the same drop code with the target sprint instead of the day; a Feature shift keeps its N. Rejected: replaying the pointer's day, which lands elsewhere if the dates were edited.
- **Lock** (FR-011 of 032): `openSprints` and `createSprints` count as writes, so a locked host refuses them and each one restarts the idle time. `onLocked` closes the dialog through the writer's `cancel`. A creation that runs when the plan locks finishes, and its waiting move is dropped.
- **Footer text**: `writeProgress` gets an optional `what`; "Creating sprints" replaces "Writing" when it is set.
- **No layout change** (FR-001): the button is drawn inside the projected cell, over its texts; on hover and focus "+" takes the place of the dates.

## Data

```ts
type IterationDraft = { name: string; parent: string; teams: string[]; after: string };
type SprintDraft = { start: Day; end: Day; iterations: IterationDraft[] };
/** What the checks need besides the drafts. */
type SprintContext = {
  siblings: { parent: string; name: string; id: string; start?: Day; end?: Day }[];
  usual: { start?: number; end?: number };
  previousEnd: Day;
  others: { team: string; label: string; start: Day; end: Day }[];
  workingDays: string[];
};
// ChangeLine
sprint?: { kind: "created" | "added"; path: string; id: string; start: Day; end: Day; team?: string };
```

`team` is the team's id, with its name in the line's text. `SprintDraft.iterations[].after` is the path of the last sprint it follows.

## Messages

- Page → host: `openSprints { cadence, start }`, `createSprints { drafts }`, `cancelSprints`.
- Host → page: `sprintDialog { drafts, count, min, context, forMove? } | null`: `drafts` holds the projected sprint clicked (`from`) and those after it up to the next created one, `count` how many show, `min` how many cannot be left out.
- `writeProgress` gets `what?: "sprints"`.

## Checks

1. Quality and another team on the same sprints, release with dates left: create two sprints; both teams' settings pages list them with the dates of the dialog.
2. Move an item into the first, add capacity in it for one team, then undo: it stays with its teams and the reasons show; the second is gone.
3. Create an iteration with dates by hand in Azure DevOps: the dialog says it exists, only adds it, and Undo only takes it off.
4. The second test user: no permission to create iterations stops it with the message; as administrator of one team only, that team's sprints are added and the other is named.
5. Drop a PBI, a Feature and two picked cards on the second projected sprint; cancel once at the dialog and once at the move.
6. A cadence called "March A", and the Basic project: the name must be typed; the rest works the same.
