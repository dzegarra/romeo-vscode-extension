# Implementation Plan: Sidebar: Work and Now tabs

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

Port the old Work and Now tabs' rules onto 018's cards: a pure sort and filter model in `src/core/sidebar/`, the working-on rule extended with the PR source branch (019b) and three settings, page-held task lists with Expand / Collapse all, one card wrapper for both tabs, a whole-sprint progress bar (one count request per shown sprint) and sticky toolbar and sprint header.

## Technical Context

**Requests** (FR-011): +1 per shown sprint (Analytics), else +3 (WIQL). The scrum fixture shows one sprint: first refresh 26; on the fallback 29 the first time (the refused request counts), then 28. The budget test in `src/store/myWorkStore.test.ts` pins `total: 26` with `count: 1`, plus a fallback case at 29, then 28. No count query exists (WIQL answers ids only): new `sprintCounts` in `src/azdo/endpoints/analytics.ts`, OData `WorkItems?$apply=filter(iteration, team areas)/groupby((StateCategory),aggregate($count as Count))` (API-ANA-1, `baseUrl` analytics.dev.azure.com). 015's team data (members' items, not the area's): unused. All else is held. Retry (click only): 1 to 9 warm, 19–21 cold (FR-011).

## Constitution Check

- I: order by the state's index in the type's process states and by category; chips from the listed items; Waiting and Duplicates from link type reference names only; priority only through the setting. No type or state name in code.
- II: unknown predecessors leave an item out of both Waiting chips; no repository leaves working-on empty; a state not in the process sorts last in its category; no sprint count (no Analytics access, failure): the user's bar alone.
- III: nothing writes. IV: FR-011. VI: `sort.ts`, `filters.ts`, `workingOn.ts` pure, tested on the four fixtures.
- IX: design approved 2026-12-01 (v196); views follow the board.

## Project Structure

```text
src/azdo/endpoints/analytics.ts  sprintCounts (new, + test)
src/core/sidebar/   sort.ts (new), filters.ts, workingOn.ts, viewModel.ts (sort, prStatusOf, now dedupe, sprint counts)
src/core/myWork/viewModel.ts  ordered() → sort.ts
src/store/sidebarStore.ts      FilterSet migration; retry; sprint counts
src/views/                     settings read, `retry` message
src/webview/protocol.ts        FilterSet, FilterPanelModel groups, UiState task lists, retry
src/webview/myWork/            SidebarCards.tsx (new), WorkTab.tsx, NowTab.tsx, App.tsx (UiState)
src/webview/components/        FilterPanel, FilterChip, SprintGroup, NeedsYouQueue, WorkItemCard, Fold (new)
package.json                   romeo-azdo.workingOn.ignoreFilters, .showWorktrees, .includeLinked
```

**UI**: board "Work and Now tabs (spec 019)" (canvas v196) is the reference of every row; old files in `src/views/sidebar/webview/components/`.

- WorkItemCard head [UI:variant] (018, `src/webview/components/WorkItemCard/`): Normal: id, team, avatar, priority, then here mark, state pill; tags own line. Compact: id, avatar, title, then here mark, state dot
- FilterPanel, FilterChip [UI:port] (`Filters.tsx`): State, PR, Priority, Waiting, Duplicates; counts; FR-013 panel (T029): Fold, pure `openGroup.ts`, choice in App memory
- Expand / Collapse all [UI:port] (`WorkTab.tsx`): two icon buttons after a hairline, between density and funnel; hidden < 340 px; disabled
- Work toolbar, SprintGroup sticky [UI:variant] (010): FR-015; collapsed headers too
- SprintGroup header [UI:variant] (`WorkTab.tsx`): edges on the cards; whole-sprint bar, user share solid, 12/40, tooltip both; collapsed with here cards under it
- SprintGroup empty [UI:variant] (010): dashed "Every card of this sprint is hidden by filters.", "N hidden by filters"
- Here mark pulse [UI:port] (pulse CSS): here mark only (board 5); none under reduced motion
- NeedsYouQueue Retry [UI:variant] (`NowTab.tsx`): Retry per failed source; busy: glyph only < 340 px (container)
- Now working-on folded [UI:variant] (`NowTab.tsx`): click on the head folds to Compact
- Fold, SidebarCards [UI:port] (`Fold.tsx`, `SidebarCards.tsx`): motion only; wrapper

Story states: loading, empty (no match, all hidden), error, disabled.

## Logic ported (old `src/` → new; files and functions per task in tasks.md)

- Sort: the configured state list becomes the process state index within the category order; priority from the setting's field; severity dropped (one process).
- Filters: `onlyAlerts`, `alwaysShowAlerts` wait for 023. Working on: status bar parts stay with 011. Task lists: alert-driven opening waits for 023. PR card wrappers are 020's.
- Not ported: `Banners.tsx` (010's sprint strip), the alerts banner (023), the card animations, the fun countdown.

## Decisions

- Sort and filters run on the host, as in 010, so counts and list agree.
- `TasksLine` takes `open` and `onToggle` (controlled); the page keeps `tasksOpen: number[]` and `tasksClosed: number[]`, capped at 200 each; rejected keeping its internal state (Expand all could not reach it).
- Working-on PR match: a PR of `pullRequests.mine` or `linked` that is active, whose repository id and source branch equal the current or a worktree branch; its linked work item ids are marked.
- FilterSet gains `hiddenStates` (Q2), plus `hiddenPriorities`, `hiddenWaiting`, `hiddenDuplicates`; a stored set missing a key reads as empty.
- Sprint counts: Analytics (PAT-verified only, ~30 s behind). On 401/403 the store falls back for that sprint to 3 `queryIds` (iteration, team areas, `[System.State] IN` the category's process states; count = ids) and remembers the refusal for the session: later refreshes go straight to WIQL.
- Retry: `{ type: "retry", source }` re-runs that store's read. A failed list keeps the held details (shown as missing). Branches ask refused repositories again; no Retry when the PR list is the cause.

## Data

```ts
interface FilterSet {
  hiddenTypes: string[];
  hiddenStates: string[]; // Q2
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
- Page → host: `retry` with `source: MissingSource`; host → page: `retryEnded`, however it ends. Existing `setFilters`, `resetFilters`, `setSearch` unchanged.

## Checks

1. Four projects: order follows each type's workflow; chips show only process names.
2. Request log: first refresh 26 (one sprint), the counts once per sprint per refresh.
3. Check out a linked PR's source branch: the item is here, stays under a collapsed group and with its state hidden.
4. Expand all, reload: lists open; Collapse all closes them.
5. Fail the reviews read: Retry reads only it.
6. A finish item on the checked-out branch shows once in Now.
7. Sprint counts with the Microsoft sign-in, a PAT and one without `vso.analytics` (WIQL, then no Analytics request).

**Live results (2026-12-01)**, test org, real Gateway and stores, PAT:

1. Five projects: order follows each workflow (few pairs; only Custom has two states in one category); chips show only process names.
2. My Scrum, one sprint: 38 with 6 context reads the fixture stubs; counts once per shown sprint per refresh, equal to a direct WIQL count. Over 26: 10 PRs not 9, one by-id, one refs read. Second refresh 7.
3. Real PR and item, synthetic git: here, worktree, filter skipped, kept when folded (model only), settings off.
4. Not run live (no VS Code window): browser tests.
5. Simulated failures, real Retry: warm 1, 7 past 60 s, 9 past 10 min; cold 24 (10 PRs, one by-id); branches 403 asked again on Retry only.
6. A finish item with its branch checked out (synthetic git) shows once, in the queue.
7. PAT with Analytics: real. Simulated 403: 3 WIQL, then no Analytics, same counts. Not run: Microsoft sign-in, a real PAT without `vso.analytics`.
