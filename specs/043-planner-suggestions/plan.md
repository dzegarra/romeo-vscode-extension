# Implementation Plan: Release planner: suggestions

**Branch**: `043-planner-suggestions` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/043-planner-suggestions/spec.md`

## Summary

The old finder, log, cards, pins and preview are ported. The finder becomes pure modules under `src/core/planner/suggestions`, comparing days instead of columns and reading capacity from 035's meters. A new host class keeps the list, answers a selection with the exact writes and a preview, and applies them through the existing `PlannerWriter`, whose drop, assign and reparent actions are first split into "read and plan" and "ask or write".

## Technical Context

**Storage**: dismissals and applied dates per release beside the change log (`romeo-azdo.planner.suggestions`, same storage; applied dates are pruned after 30 days, a dismissal holds until its signature changes). The end date is a setting (FR-010).

**Performance Goals**: the finder under 100 ms on `largeFixture.ts` and on a 1,000-item release (SC-006). Requests: FR-017, FR-018; none with the panel closed (SC-005).

**Constraints**: the finder runs in the extension host after every model change, so it must not rebuild the model per option.

**Scale/Scope**: releases of 1,000 to 3,000 items, about 30 people, up to some dozens of suggestions.

## Constitution Check

- I: levels, categories, roles and the team field only; `noProcessNames.test.ts` is extended to the new folder. The UX and Requirements kinds stay out. ✅
- II: no capacity read, a child not read, an undated or release-long sprint, or a parent above the release gives no card. ✅
- III: previews and lists write nothing; Apply needs the unlocked plan, plans again from fresh reads and keeps the revision test. ✅
- IV: extra reads only while the panel is open, in batches. ✅
- V: API-WI-1, API-TEAM-6, API-PROC-3; the writes (iteration, assignee, parent, team field) are those 032, 033 and 035 already make. ✅
- VI: finder, options, impact, log and pins are pure, tested on the recorded plans of the four processes. ✅
- VIII, IX: the variants below need approval first (blocking design task). ✅

## Project Structure

```text
src/core/planner/suggestions/       # new, each with its test
├── types.ts                 # Suggestion, option, edit, view (port of plannerSuggestionTypes)
├── find.ts                  # all kinds, order, numbers, signatures
├── places.ts                # the sprints an item may go to (FR-002, FR-003), by days
├── loadBook.ts              # cells of people and pools, "what if" (port of LoadBook)
├── dependency.ts, capacity.ts, parent.ts, fit.ts
├── log.ts                   # dismissals, applied, the 30 days (port)
└── pins.ts                  # where the numbers go (port of plannerPins)
src/core/planner/people/pools.ts     # new: a pool's free room, moved out of capacityBoard.ts
src/core/planner/parentFix.ts        # new: plan of FR-006's and FR-007's option 1 writes (+ test)
src/store/plannerSuggestions.ts      # new: list, selection, preview, apply, dismiss (+ test)
src/store/plannerWriter.ts           # planning split from asking; `writePlan(plan, signature)`
src/store/plannerStore.ts            # `preview(edits)`; children read for the plan's parents
src/store/releaseMover.ts            # open() takes an optional target to pick at once (FR-008)
src/views/plannerPanel.ts, plannerPanelHost.ts (the release menu), src/extension.ts, src/vscode/settings.ts, package.json
src/webview/plannerProtocol.ts       # messages below, and their parser
src/webview/planner/
├── useSuggestions.ts        # new: open, selected, asked again, applied (port of the old state; + test)
├── useSuggestionBoard.ts    # new: pins, reveal, scroll, overlay (port)
├── App.tsx, capacityBoard.ts, fixtures.ts
src/webview/components/
├── SuggestionsPanel/, SuggestionCard/, SuggestionPins/, PreviewLayer/   # new folders
└── PlannerHeader/           # the Suggestions button
docs/guide/release-planner.md, settings.md
specs/README.md, specs/035-people-capacity/spec.md (FR-019 names 039's suggestions: it is 043)
```

**Structure Decision**: the finder is a folder of its own because its kinds share the places and the load book but nothing else of the planner depends on them. The host class is apart from `PlannerWriter` (already 1,500 lines), which stays the only place that writes.

**UI** (`/ui-design` first for the variants, dark theme, 700 px; the owner approves before view code). Each new component is looked for in `baby-ui`, `shadcn` and `spectrum-ui` before building it:

| Component / screen     | Path    | Reference                                       | States                                                                                                       |
| ---------------------- | ------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| SuggestionsPanel       | variant | old `SuggestionsPanel`; today's board at 700 px | list, one kind, filtered by a pin, nothing found, reading, a kind not read, the 30-day foot                  |
| PlannerHeader: button  | variant | today's header (059/FR-006), the Changes button | none, N, open, with the filter bar in use, one row and two rows                                              |
| ReleaseStrip: end date | port    | its `marks`, already built                      | no date, date set, near today's flag, date past                                                              |
| SuggestionCard         | port    | old `SuggestionCard`                            | folded, selected, reading writes, no option, secondary button, locked, applying, applied, plan changed, menu |
| SuggestionPins         | port    | old `SuggestionPins`                            | number, selected, light bulb with count, on a faded card                                                     |
| PreviewLayer           | port    | old `PreviewLayer`                              | move in the lane, move to another Feature, dates stretched, arrow removed, change of person (no move)        |

## Decisions

- **The finder runs on the host**, from the model, the built items and `CapacityData`: the page has no sign-in names, team field values or unread children. Rejected: the page, which would need all three sent at each load.
- **When it runs**: after every `plan` or capacity change, panel open or not, since it asks nothing. So the button always has a count, and it grows when the panel's own reads arrive (FR-011).
- **Opening the panel** is a third reason to need capacity (`wantsCapacity.suggestions`, beside the two boards), and calls `readMissingChildren` for the plan's Features and Epics. Closing it, or hiding the planner, ends both. The children read must carry the teams' fields, which are not always `System.AreaPath`.
- **Places by days** (FR-003, FR-004): `places.ts` lists the created sprints of the item's team from its current one. Each is tested with `dependencyBadge` against the item's open predecessors and successors, both ways. A pair that is already late may stay as it is, but no new one appears.
- **Load book**: one cell per person, team and sprint and per activity pool, team and sprint, from the same functions as the Capacity planner. That is why the pool's free room moves from `capacityBoard.ts` to the core: two formulas would let a card disagree with the meter it talks about. The "No activity" pool has no capacity and is never over.
- **A pool is helped by a later sprint only.** Moving an item also changes the free room of its pool's people, so every cell of the touched sprints is evaluated again, as in the old book.
- **Splitting the writer**: `drop`, `assignDrop` and `dropOnFeature` keep their checks, messages and dialogs, and call new `plan…` methods that read fresh and return the plan or a refusal. Suggestions call those. The split changes no behaviour: the existing writer tests pass untouched, in a commit of its own before the feature. Rejected: a second planner of writes for suggestions, which would drift from the drag.
- **Parent fixes have their own plan** (`parentFix.ts`): no drag sets a team field value without changing the parent, or sends several items to an iteration outside the release. It builds the same steps (`setField`, `writeRequest`) and reuses `readMoveDates` for the derived dates. FR-007's option 2 is `dropOnFeature`'s plan for several items, in each one's own lane, one lane at a time, in one group.
- **The part in this release** (FR-007) is `suggestPart` over the plan's own card-level items, so finding it asks nothing. "Several" gives no option 2.
- **Signature of the writes**: ids, operations and expected revisions of the steps. Apply takes the writer's busy flag, plans again, compares, and either writes or sends the new lines with "changed". The group's title starts with "Suggestion:".
- **Signature of a suggestion**: kind, ids, sprint paths, assignee, estimate, load and capacity of its cell, and the end date for Release fit. Titles are left out: a renamed item does not bring a dismissed card back.
- **Preview**: the host assembles the model again with the edited iteration, parent or assignee on copies of the built items, and sends it. The page draws it with the same layout code and puts the ghost, arrow and frames over it. No state is kept on the host, so a load or a write simply drops the preview. Rejected: editing the model in the page, which would repeat the placement and badge rules.
- **Selecting twice quickly**: answers carry the suggestion's key, the option and a sequence number; late ones are ignored.
- **Docked panel**: a 380 px sidebar beside the board, which narrows while it is open, so the last sprints are never under it (owner, 2027-01-02). Opening and closing keep the board's first visible day and row where they are; the reveal works in the narrower view. 059/FR-001 is about edit mode only, which still moves nothing.
- **The end date is an entry of the release menu**, which is VS Code's own picker: it asks for a day as "Date range…" does (empty clears it), and the strip shows it with its existing `marks`. It is saved in the user settings, or in the workspace's when they already hold it, so a team that shares it keeps one copy. Its setting maps a release's key (`releaseKey`, as the change log) to a day; a value that is not a day is ignored.
- **Counted as applied** only when the whole group was written. A partial group is in Changes with its error, as for any other edit.

## Data

```ts
type SuggestionKind = "dependency" | "capacity" | "parent" | "fit";

type SuggestionEdit =
  | { type: "move"; id: number; sprint: string } // iteration path of a sprint of its team
  | { type: "assign"; id: number; person: string } // person key
  | { type: "teamValue"; parentId: number; ids: number[] }
  | { type: "toParentIteration"; parentId: number; ids: number[] }
  | { type: "reparent"; partId: number; ids: number[] };

interface Suggestion {
  key: string; // the same problem keeps its key between two lists
  signature: string; // what a dismissal depends on
  kind: SuggestionKind;
  n: number;
  targetIds: number[];
  title: string;
  why: string;
  options: { text: string; edit: SuggestionEdit; impact: string[] }[];
  secondary?: { type: "split" | "moveRelease"; featureId: number; target?: string };
  from?: Day; // for the order
}

interface SuggestionLog {
  dismissed: Record<string, { signature: string; verdict: "notNow" | "wrong"; at: number }>;
  applied: number[];
}
```

## Messages

- Page → host: `suggestionsOpen { visible }`, `selectSuggestion { key, option, seq }`, `applySuggestion { key, option, signature }`, `dismissSuggestion { key, verdict }`, `suggestionSecondary { key }`.
- Host → page: `suggestions { items, stats, reading, unread }` (`unread`: the kinds that could not be read), `suggestionPlan { key, option, seq, lines, signature?, refusal?, changed?, preview? }`, `suggestionApplied { key, group, at }`. The end date travels in `plan`.
- Setting: `romeo-azdo.planner.workEndsBy`, an object from release key to `YYYY-MM-DD`, default `{}`.

## Checks

On the test organization, in each of the four projects unless said otherwise:

1. Plan a predecessor after its successor, in teams of two cadences: preview and apply each option, then undo it in Changes.
2. In PBI estimates, overload a person: both options leave nobody over in the Capacity planner; with Task hours or Off there is no Capacity kind.
3. Give a PBI an area no planner team owns, and share a Feature between two teams: only the first gets a card, and its fix brings the Tasks along.
4. Put a PBI's Feature in another release: try both options, with a part of the Feature in this release and without.
5. Set "Work must end by", open the split from a card, then clear the date.
6. Select an option, change the item in Azure DevOps, apply: nothing is written and the card shows the new writes. Dismiss a card, reload, then move its item: it returns.
