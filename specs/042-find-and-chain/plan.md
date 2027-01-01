# Implementation Plan: Find and the chain

**Branch**: `042-find-and-chain` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/042-find-and-chain/spec.md`

## Summary

The old `plannerSearch.ts`, `plannerChain.ts` and `plannerTipChain.ts` are ported as pure modules, split so that the three boards share the matcher, the walk and the search box, and each board has its own small "what matches, what opens, where it is" module. Everything runs in the page on the model it already has. The host only learns to open the Release planner on an item: which release, and why the item is not there.

## Technical Context

**Storage**: the search of each page goes in its `vscode.setState` (FR-005); no setting but `romeo-azdo.planner.filterArrows`.

**Performance Goals**: SC-001, SC-002 on the 3,000-item fixture (`largeFixture.ts`). Requests: FR-020.

**Constraints**: a search must not redraw every card. Only cards whose lit state changes render again, and only drawn ones (the boards are windowed).

**Scale/Scope**: 3,000 items on the planners; about 30 people and 500 rows on the timeline.

## Constitution Check

- I: levels, badges by date and no type, state or field name; the skill filter and the UX lane stay out. ✅
- II: an item that cannot be read gives no reason, only "not on the board" (FR-016). ✅
- III: nothing is written to Azure DevOps. ✅
- IV: no request to search; one small read to open the planner on an item. ✅
- V: API-WI-1 and API-TEAM-20, both verified. ✅
- VI: matching, opening, ordering, chain and release choice are pure and tested on the recorded plans of the four processes. ✅
- VIII, IX: the variants of FR-021 need approval first (blocking design task). ✅

## Project Structure

```text
src/core/find/
├── query.ts                 # new: matcher (id, title, person), MIN_QUERY (+ test)
└── walk.ts                  # new: current match kept or dropped, next, previous, count text (+ test)
src/core/planner/
├── find.ts                  # new: findMatches, badgeCounts, targets, folds to open and to keep (+ test)
├── chain.ts                 # new: chainOf(items, id); the hover card's chain by dates (+ test)
├── show.ts                  # new: the release of an iteration, why an item is not on the board (+ test)
└── people/find.ts           # new: matches, groups and rows to open, targets (+ test)
src/core/timeline/find.ts    # new: matching rows, lit headers, the path to open for a row (+ test)
src/core/cards/hoverCard.ts  # HoverChain: an optional "more" line
src/store/plannerStore.ts    # releaseFor(iteration)
src/views/plannerPanel.ts    # open(id) sends `focus` once the plan holds the item
src/views/detailsPanels.ts, src/extension.ts, src/vscode/settings.ts, package.json
src/webview/plannerProtocol.ts, src/webview/detailsProtocol.ts
src/webview/find/useFind.ts  # new: typed and settled text, Ctrl + F, saved state, the walk (+ browser test)
src/webview/components/
├── FindBox/                 # new folder: the box of the three headers
├── BadgeFilter/             # new folder: the Badges button and its list (Release planner only)
├── PlannerHeader/, CapacityHeader/, TimelineHeader/   # a slot for the search
├── PlanCard/, PlanCardItem/, TeamsBoard/, PeopleBoard/, TimelineRow/, Board/   # lit, faded, current
├── ArrowLayer/              # strengths of FR-009 and FR-010
├── Popover/WorkItemHover.tsx   # the click on a chain line, plain lines, the "more" line
└── DependencyList/          # "Show in Release planner"
src/webview/planner/App.tsx, CapacityPlanner.tsx; src/webview/timeline/App.tsx; their Screens stories
docs/guide/release-planner.md, people-and-capacity.md, sprint-timeline.md, work-item-details.md, settings.md
specs/README.md, specs/018-cards/spec.md, specs/033-feature-moves-dates/spec.md
```

**Structure Decision**: the matcher and the walk know nothing of planners, so they sit in `src/core/find`. What opens differs per board, so each board keeps that in its own area.

**UI** (`/ui-design` first, dark theme, 700 px; the owner approves before view code). `FindBox` and `BadgeFilter` are looked for in `baby-ui`, `shadcn` and `spectrum-ui` before building them:

| Component / screen         | Path    | Reference                                             | States                                                                                                 |
| -------------------------- | ------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| FindBox                    | variant | old `PlannerSearch`; `SearchField`                    | empty, typing, "N matches", "n of N", no match, not shown on this board, chip, chip and text, disabled |
| BadgeFilter                | variant | old `PlannerBadgeFilter`; `PopoverPanel`, `PlanBadge` | none ticked, one, several ("+1"), a row at 0, no badges on the board                                   |
| The three headers          | variant | today's headers                                       | 700 px and wide; loading; Members capacity (no box)                                                    |
| Cards, rows, group headers | variant | old fading; today's cards and rows                    | lit, faded, current (ring), picked and current together                                                |
| ArrowLayer                 | port    | old `ArrowLayer`                                      | resting, full, chain                                                                                   |
| Hover card with chain      | port    | 018's chain list                                      | in order, red with its line, amber, plain line, "+N more"                                              |
| DependencyList: the button | port    | old Dependencies card; catalogue `Button`             | with and without dependencies                                                                          |

## Decisions

- **Fading by exception**: while something is lit, the board's root carries a "finding" attribute that fades its cards in CSS, and the lit ones carry a mark. The boards pass each card a boolean, so memoized cards that do not change are not drawn again. Rejected: a class on every faded card, which redraws the whole board at each letter.
- **Parents are lit, not transparent**: a Feature box holds its PBIs, and opacity on it would fade a lit child. The fade therefore goes on the card faces and bars, never on a container.
- **Folds in two layers** (FR-007, FR-017): the page's folds plus those the search adds. Epics and Features are written into the page's own folds at once; lanes, finished groups, activity groups, people and "+N more" rows live only in the added layer. The layer is never saved nor sent to the host, so the lead's folds cannot be lost. A badge's layer is merged into the folds when it is unticked.
- **Folding by hand while searching**: a lane or group opened by the search cannot be folded until the search ends, as in the old planner. An Epic or a Feature can: it opens again only when the matches change.
- **The timeline opens on the walk only** (FR-018): its folds are kept by the host, and an opened row can ask for pull request histories. Typing would open dozens of people at once. The walk uses the page's existing `jump`, which learns to open the item around a Task or pull request row. Rejected: an added layer as on the planners, whose rows would have no history until the host knew of them.
- **One scroll and flash**: the walk, a chain line, the tag of a long link and the footer ids use the same two helpers (`goTo` with `flashItem` on the planners, `jump` on the timeline). The unused `src/core/planner/flash.ts` is deleted.
- **The walk waits for the layout**: opening what hides an item changes the boxes, so the scroll runs after the layout that follows, from the item's new box and not from the DOM (it may not be mounted).
- **Keeping the view still** (FR-002): when a search opens something above, the board would shift. The page holds the card nearest the middle of the view with `usePlannerAnchor`, as a fold does.
- **Chain in the hover card** (FR-012): its own builder in `core/planner/chain.ts`, since the planner compares sprints by 032/FR-009's dates and 018's `buildChain` compares finish days of one item's sprint. Both give the same `HoverChain`, so the component is one.
- **A click on a chain line** (FR-013): `WorkItemHoverCard` takes a separate callback for lines, and may be told which lines are plain. Without it, a line opens the Details panel as today.
- **Click and drag**: the chain hangs on `onSelect`, which already fires only for a press that did not move. An open Feature's own click still folds it.
- **Opening on an item** (FR-014, FR-015): Details sends its id; the host reads id, type, state, parent, iteration and team field (API-WI-1), and replaces a Task by its parent. If the plan shown holds the item, it stays. Else `releaseFor` takes the deepest node of the release menu at or above the iteration and calls `chooseRelease`. The panel then waits for the load, as it does today, and sends `focus`.
- **Same path for the command**: `romeo-azdo.planner.open` with an id does the same, so the old generic `NOT_ON_BOARD` text goes.
- **The Task level**: known from the process model's task category, never from a type name. A Task with no parent counts as not on the board.
- **`filterArrows`** (FR-009): read with the other planner settings and sent among the plan's options. It is not in the options panel, as in the old project.
- **Esc**: one listener per page. The box handles its own; outside it, Esc ends the chain and the picks together, and a dialog or popover closes first.

## Data

```ts
type FindBadge = BadgeKind | "noSprint";
type FindState = { text: string; badges: FindBadge[]; focus?: { id: number; chain: boolean } };
type FindResult = {
  hits: ReadonlySet<string>; // tokens of the board: item:12, feat:3, epic:4, or a timeline row id
  lit: ReadonlySet<string>; // the hits and what contains them
  open: { cards: Set<number>; groups: Set<number>; lanes: Set<string>; done: Set<string> }; // Release planner
  undrawn: boolean; // something matched that this board does not draw
};
type FindTarget = { token: string; x: number; y: number; w: number; h: number };
```

The Capacity planner's result has `folds` and `rows` instead of `open`; the timeline's has none, and gives the path to open for one row.

## Messages

- Details page → host: `showInPlanner` (the panel's own item).
- Host → planner page: `focus { id, chain }`, sent after the plan that holds the item.
- Setting `romeo-azdo.planner.filterArrows`: `resting` (default) or `full`; `PlanOptionValues` carries it.

## Checks

1. Scrum project, everything folded: find a PBI by id, by an accented name typed without accents, and by its assignee; clear, and see what stays open.
2. Tick `late`, then "No sprint", then untick; the same with `filterArrows` set to `full`.
3. Click a PBI with links in two teams, locked and with Edit plan on; drag it; Shift + click another; use the chain lines of its hover card.
4. From Details, show a Task of another release, an Epic, an item outside the planner teams' areas and a Removed one.
5. Capacity planner, By team and By person: find a card behind "+N more"; clear; change to Members capacity and back.
6. Timeline in Whole team: walk to a Task of a folded person; switch tab and come back. Agile, CMMI and Basic: find by id and see a chain.
