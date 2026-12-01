# Implementation Plan: Sidebar: Work and Now tabs

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

Port the old Work and Now tabs' rules onto 018's cards: a pure sort and filter model in `src/core/sidebar/`, the working-on rule extended with the PR source branch (019b) and three settings, page-held task-list state with Expand all / Collapse all, and one shared card wrapper for both tabs. No new request.

## Technical Context

**Requests** (FR-011): 0 per refresh; the first sidebar refresh stays 25. Inputs already held: process states (002), priority (018/FR-012), predecessor and duplicate links (005), PR chip states (018), PR source branch (019b), worktrees (007). Retry: one read of the failed source, on click only (reviews, my PRs or linked PRs: the read the refresh already does for it).

**Scale**: up to ~200 listed cards (the unfolded and task-list caps).

## Constitution Check

- I: order by the state's index in the type's process states and by category; chips from the listed items; Waiting and Duplicates from link type reference names only; priority only through the setting. No type or state name in code.
- II: unknown predecessors leave an item out of both Waiting chips; no repository leaves working-on empty; a state not in the process sorts last in its category.
- III: nothing writes. IV: FR-011. VI: `sort.ts`, `filters.ts`, `workingOn.ts` pure, tested on the four fixtures.
- IX: every UI row below has a path and a reference; none is built before the owner approves the canvas round (a design task blocks every UI task).

## Project Structure

```text
src/core/sidebar/   sort.ts (new, + test), filters.ts (groups, exemptions), workingOn.ts (PR source, settings), viewModel.ts (sort, prStatusOf wired, now dedupe)
src/core/myWork/viewModel.ts  ordered() → sort.ts
src/store/sidebarStore.ts      FilterSet migration (FR-003); retry by source
src/views/                     settings read, `retry` message
src/webview/protocol.ts        FilterSet, FilterPanelModel groups, UiState task lists, retry
src/webview/myWork/            SidebarCards.tsx (new), WorkTab.tsx, NowTab.tsx, App.tsx (UiState)
src/webview/components/        FilterPanel, FilterChip, SprintGroup, NeedsYouQueue, WorkItemCard (TasksLine controlled), Fold (new)
package.json                   romeo-azdo.workingOn.ignoreFilters, .showWorktrees, .includeLinked
```

**UI** (old files in `src/views/sidebar/webview/components/`): one board "Work and Now tabs (spec 019)", dark and light, generic data.

| Component               | Path         | Reference (old / ours)                 | Designer draws                                                                  |
| ----------------------- | ------------ | -------------------------------------- | ------------------------------------------------------------------------------- |
| FilterPanel, FilterChip | [UI:port]    | `Filters.tsx`; FilterPanel, FilterChip | State, PR (5 tones + No PR), Priority, Waiting, Duplicates rows; counts; 260 px |
| Expand / Collapse all   | [UI:port]    | `WorkTab.tsx` list tools               | two icon buttons in the Work toolbar (Q4); disabled                             |
| SprintGroup collapsed   | [UI:variant] | `WorkTab.tsx` Iteration; SprintGroup   | folded header with here and worktree cards still under it                       |
| Work tab sorted         | [UI:variant] | 018 board                              | two in-progress states and priorities; "N hidden by filters"                    |
| Here mark pulse         | [UI:port]    | old pulse badge CSS                    | pulse on the here mark and compact dot (Q3); none under reduced motion          |
| NeedsYouQueue Retry     | [UI:variant] | `NowTab.tsx` EmptyMessage              | Retry link on each failed source line; busy                                     |
| Now working-on folded   | [UI:variant] | NeedsYouQueue, WorkItemCard            | a Compact "Working on" card beside a Normal one                                 |
| Fold                    | [UI:port]    | `Fold.tsx`, `motion.tsx` FOLD          | nothing (motion only, clips while moving)                                       |
| SidebarCards (wrapper)  | [UI:port]    | `SidebarCards.tsx`                     | nothing (no visual change)                                                      |

States for stories: loading (skeleton cards), empty (no match, all hidden), error (failed source), disabled (buttons with no tasks).

## Logic ported (old `src/` → new)

- `rules/priority.ts` `sortWorkItems`, `rules/states.ts` `stateRank` → `core/sidebar/sort.ts`: the configured state list becomes the process state index within the category order; priority from the setting's field, not a fixed one; severity dropped (one process).
- `views/sidebar/viewModel.ts` `isVisible`, `webview/workList.ts` (`isCardVisible`, `toggledFilter`), `webview/components/Filters.tsx` counting → `core/sidebar/filters.ts`: groups Priority (`rules/priority.ts` values), Waiting (`workItems/predecessors.ts`), Duplicates (`workItems/duplicates.ts`); `onlyAlerts` and `alwaysShowAlerts` wait for 023.
- `rules/workingOn.ts` (`workItemsOfBranch`, `workingOnLevels`, `splitWorkingOn`) → `core/sidebar/workingOn.ts` on top of 007's `itemsOfBranch`: PR source match, `includeLinked`, `showWorktrees`; status bar parts stay with 011.
- `webview/taskRows.ts` `isTasksOpen`, `sidebarState.ts` (`expandedTasks`, `collapsedTasks`, `flipCard`, `MAX_FLIPPED_CARDS`), `sidebar.tsx` `setTasksExpanded` → `webview/myWork/` UiState helpers; alert-driven opening waits for 023.
- `webview/components/SidebarCards.tsx` `SidebarWorkItemCard` → `webview/myWork/SidebarCards.tsx`; PR wrappers are 020's.
- `webview/components/NowTab.tsx` (dedupe against the queue, `EmptyMessage` retry per source) → `NowTab.tsx`, `NeedsYouQueue`.
- Not ported: `Banners.tsx` (the sprint strip, built in 010), the alerts banner (023), the card animations and the fun countdown.

## Decisions

- Sort and filters run on the host, as 010 does, so the counts and the list agree; rejected sorting on the page.
- `TasksLine` takes `open` and `onToggle` (controlled); the page keeps `tasksOpen: number[]` and `tasksClosed: number[]`, capped at 200 each; rejected keeping its internal state (Expand all could not reach it).
- Working-on PR match: a PR of `pullRequests.mine` or `linked` that is active, whose repository id and source branch equal the current or a worktree branch; its linked work item ids are marked. Same facts as 019b's `prHereKind`.
- FilterSet gains `hiddenStates` (Q2 A) or keeps `hiddenCategories` (Q2 B), plus `hiddenPriorities`, `hiddenWaiting`, `hiddenDuplicates`; a stored set missing a key reads as empty.
- Retry: `{ type: "retry", source }` re-runs that store's read; rejected a full refresh (more requests).

## Data

```ts
interface FilterSet {
  hiddenTypes: string[];
  hiddenStates: string[]; // Q2 A; else hiddenCategories
  hiddenPrStatuses: string[]; // PrChipState | "none"
  hiddenPriorities: string[]; // value, or "none"
  hiddenWaiting: ("open" | "none")[];
  hiddenDuplicates: "duplicates"[];
}
interface WorkingOnSettings {
  ignoreFilters: boolean;
  showWorktrees: boolean;
  includeLinked: boolean;
}
// UiState: tasksOpen?: number[]; tasksClosed?: number[]; foldedWorking?: number[]
```

## Messages

- Settings: `romeo-azdo.workingOn.ignoreFilters`, `.showWorktrees`, `.includeLinked` (boolean, default true).
- Page → host: `retry` with `source: MissingSource`. Existing `setFilters`, `resetFilters`, `setSearch` unchanged.

## Checks

1. Four projects: order follows each type's workflow; chips show only process names.
2. Request log: first refresh 25, an unchanged refresh as before.
3. Check out a linked PR's source branch: the item is here, stays under a collapsed group and with its state hidden.
4. Expand all, reload: lists open; Collapse all closes them.
5. Fail the reviews read: Retry reads only it.
6. A finish item on the checked-out branch shows once in Now.
