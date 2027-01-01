# Implementation Plan: Board filters

**Branch**: `062-board-filters` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/062-board-filters/spec.md`

## Summary

042's search state changes its ticked badges for a list of filters. One pure module decides whether an item passes them, and the three find modules ask it beside the text. The pages filter on the model they hold, so each item gains its state name, its tags and the values of the added fields. The host learns which fields a project offers, and remembers the added ones.

## Technical Context

**Storage**: the filters go in each page's `vscode.setState`, with the search (FR-023). The added fields go in `globalState` under `romeo-azdo.filterFields`, per organization and project (FR-021). No setting.

**Performance Goals**: SC-001 and SC-002 on the 3,000-item fixture (`largeFixture.ts`). Requests: FR-026.

**Constraints**: a tick must not redraw every card (042's "fading by exception" stays), and the counts are worked out only while a list is open.

**Scale/Scope**: 3,000 items, and some hundreds of tags, people and fields, on the planners; about 500 rows on the timeline.

## Constitution Check

- I: types, states and fields come from the process; the code names only `System.*` fields. Effort is found by its role. ✅
- II: unread fields filter nothing and give no "None" (FR-007, FR-022). ✅
- III: nothing is written to Azure DevOps. ✅
- IV: batch reads only, once per added field; the field lists are kept for an hour. ✅
- V: API-WI-1, 13, 14 and API-PROCX-7, 20, 26, all verified. ✅
- VI: matching, values, order, value texts and the offered fields are pure, tested on the four processes. ✅
- VIII, IX: every new look needs the owner's approval first (blocking design task). ✅

## Project Structure

```text
src/core/find/
├── query.ts                 # FindState: `filters` replaces `badges`
├── filters.ts               # new: does an item pass; AND / OR, "None", ranges (+ test)
├── filterValues.ts          # new: the values of a property, counts and order; their texts (+ test)
└── filterFields.ts          # new: kinds, and which fields More filters… offers (+ test)
src/core/planner/find.ts, people/find.ts, snapshot.ts, items.ts
src/core/timeline/find.ts, rows.ts, types.ts
src/store/
├── fieldCatalogue.ts        # new: a project's fields and each type's, kept an hour; out of plannerStore (+ test)
├── filterFieldsStore.ts     # new: the added fields, with a change event (+ test)
├── plannerStore.ts          # tags and added fields in the batch; reads a field just added
└── timelineController.ts    # the values of the rows
src/views/plannerPanel.ts, the timeline's and the Capacity planner's hosts, src/extension.ts
src/webview/plannerProtocol.ts, src/webview/timelineProtocol.ts
src/webview/find/useFind.ts, useFilters.ts (new)
src/webview/components/
├── FilterBar/               # new: the one field of the header; opens the list of BoardFilter
├── BoardFilter/             # the list: the properties, the values, More filters…; its button goes
├── BadgeFilter/, FindBox/   # deleted
└── PlannerHeader/, CapacityHeader/, TimelineHeader/
src/webview/planner/App.tsx, CapacityPlanner.tsx, useReleaseFind.ts, useCapacityFind.ts
src/webview/timeline/App.tsx; the Screens stories of the three boards
docs/guide/release-planner.md, people-and-capacity.md, sprint-timeline.md
specs/README.md, specs/042-find-and-chain/spec.md, specs/035-people-capacity/spec.md
```

**Structure Decision**: a filter knows nothing of boards, so it sits in `src/core/find` beside the text matcher. What a match lights or opens stays in each board's own find module.

**UI** (`/ui-design` first, dark theme, 700 px; the owner approves before view code). `BoardFilter` is looked for in `baby-ui`, `shadcn` and `spectrum-ui` before building them:

| Component / screen | Path    | Reference                                   | States                                                                                                       |
| ------------------ | ------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| FilterBar          | new     | the approved board (T021)                   | empty, text, one and several filters, both, chain, no match, not shown, largest numbers, disabled; list open |
| BoardFilter (list) | variant | `BadgeFilter`; `PickerPopover` and its rows | properties; values short, long, ticked, at 0, "None"; range valid and not; reading, failed                   |
| More filters…      | variant | `PickerPopover`                             | loading, list, no result, failed with Retry, an added field to remove                                        |
| Filters in use     | variant | `BoardFilter`, `PlanBadge`                  | values in the row with ×, long values, badges, range, not applied; the tooltip in the bar                    |
| The three headers  | variant | today's headers                             | 700 px and wide; loading; Members capacity (no bar)                                                          |
| The three boards   | variant | 042's lit, faded and current looks          | filtered; filtered with text; a folded container that holds a match; no match                                |

## Decisions

- **Filters in `FindState`**: the chain, the text and the filters are narrowed together and saved together. Rejected: a second state beside it, since every find module would need both. A page state saved with `badges` is read as no filters.
- **Opening follows the text, not the result** (FR-011): the find modules keep saying what hides each match, but the hooks apply it at once only when there is text or a chain. With filters alone they apply it for one match, when the walk goes to it, in the same added layer, so 042's closing rules hold unchanged.
- **Walking to what is not drawn**: the Release planner's walk lists only drawn cards today. A hidden match now takes the place of the nearest drawn box around it, then the order inside it, so the count and the order do not depend on the folds. The Capacity planner's and the timeline's targets already list hidden ones.
- **Values travel with the item**: the host sends state, tags and added values with each item, and the page does the rest. Rejected: filtering in the host, a round trip at each tick.
- **Keys of values**: types and states by name, people by identity key, tags without capitals, numbers and days as numbers. The label is kept apart, so a renamed person stays one value.
- **Tags for everyone** (FR-026): `System.Tags` joins `ITEM_FIELDS`, and the capacity tag rule stops asking for it. The disk copy is keyed by the field list, so the first load after the update reads every item once more.
- **A field just added** (FR-026): the planner asks the reader for that field alone for the items it holds, and merges it into the plan. From then on it is in the batch. Removing it changes nothing until the next load.
- **One catalogue of fields**: `plannerStore` already keeps the project's fields and each type's for an hour, for its date fields. That cache moves to `fieldCatalogue.ts`, which also serves the timeline and "None".
- **The timeline's values**: its items are read with every field, so the host copies the wanted ones onto the item and Task rows, each by its own project.
- **Dates**: the host turns a date into the local day, as the planner does for its date fields; the page compares days as numbers. The range uses the date input of `DaysOffBand`.
- **One filter bar** (FR-001, FR-018): text, filters, chain and matches are one component, because they narrow the same thing and one × must end them all. Rejected by the owner: the search box with the Filter button beside it, with the count in the box or between the two; a Filter button that grows into a pill, since typing needs its list open over the board. No row of chips either, so the header keeps its height and the board does not move.
- **`FilterBar` is its own composition** on the installed input group and popover: no library has text, filters and matches in one field. It does not use `SearchField`, which stays for the lists that filter by text; the count's words stay in `countText`.
- **The sidebar's `FilterPanel` and `FilterChip` are not reused**: they say what is hidden, and this one says what is picked.

## Data

```ts
type PropertyId = "type" | "state" | "tags" | "badges" | "assignee" | "effort" | `field:${string}`;
type PropertyKind = "values" | "number" | "date";
type Filter = {
  property: PropertyId;
  values: string[]; // keys
  none?: true;
  from?: number; // a number, or a day
  to?: number;
};
type FindState = { text: string; filters: Filter[]; focus?: { id: number; chain: boolean } };
type FilterField = {
  ref: string;
  name: string;
  kind: PropertyKind;
  order?: string[]; // a picklist's own order
  types: string[]; // the types that have it: "None"
};
/** On PlanItem and on the item and Task rows of the timeline. */
type FilterValues = {
  state?: string;
  tags?: string[];
  fields?: Record<string, string | number | { key: string; name: string }>;
};
```

## Messages

The same on the three pages:

- Page → host: `filterFields` (More filters… opened, or Retry), `addFilterField { ref }`, `removeFilterField { ref }`.
- Host → page: `filterFields { state: "loading" | "ready" | "failed", offered }`. The added fields, each with its own reading or failed state, travel with the model, as do the items' values.

## Checks

1. Scrum project, everything folded: tick a tag, walk with Enter, clear; compare the layout and the footer numbers before and after.
2. Tick two types, a state and "None" in Assignee, then type a name; remove the filters one by one with the keyboard.
3. Add a picklist, a person and a date field; set a range; reload the window, open the other two boards and see the fields there; remove them.
4. Capacity planner, By team and By person: a card behind "+N more"; Members capacity and back.
5. Timeline in Whole team, with two projects: a tag only a Task has, a Task that has a pull request, and an added field that one project lacks.
6. Agile, CMMI, Basic and an inherited process: Type, State and Effort show the process's names. The request log shows nothing while ticking.
