# Implementation Plan: Sprint timeline (first slice)

**Branch**: `main` | **Date**: 2026-11-27 | **Spec**: [spec.md](spec.md) | **Designs**: approved 2026-11-28, canvas page "Sprint timeline"

## Summary

An editor-tab webview drawing the user's items of the chosen iterations on a days axis (spec US1–US5). The old timeline is ported: pure modules into `src/core/timeline/` (state names → categories and process colours), React components into `src/webview/components/` on the tokens. Most data is read already (004, 008, 009, 012's updates reader); the timeline adds keyed, cached history reads.

## Technical Context

TypeScript strict, React 18, CSS Modules, Motion; no new dependency. **Performance**: spec budget (SC-002, SC-003); at most 6 history reads in flight (TIMELINE-29). **Scale**: up to 50 items, 3 PRs each, a 3-week axis.

## Constitution Check

- I: the old `Committed`, `Done`, `PBI`/`BUG`, "Task" become state categories, process colours, process icon ids and the team's task level; a test greps for the four processes' state names (SC-004).
- II: unknown history is drawn approximate, never a warning. III: no new write (FR-007).
- IV: every read keyed and cached; none while hidden. V: PR commits endpoint verified first, recorded as API-PR-16.
- VI: `core/timeline` is pure, tested with the four projects' fixtures. IX: designs approved on the canvas.

## Project Structure

```text
src/
├── azdo/endpoints/pullRequests.ts   # + pullRequestCommits (new)
├── core/timeline/                   # pure, each with *.test.ts
│   ├── axis.ts        # port timelineAxis; + iteration brackets, gap days
│   ├── zoom.ts        # port timelineZoom
│   ├── layout.ts      # port timelineLayout + placement
│   ├── states.ts      # updates → spans by category
│   ├── phases.ts      # port prLifecycle + phaseLayout + pullRequestPhases
│   ├── codingStart.ts # port codingStart
│   ├── asleep.ts      # zZ (opt-in)
│   ├── sections.ts    # In progress, Done, Waiting for review
│   └── viewModel.ts   # rows, labels (next step from core/sidebar/track.ts), side info
├── store/timelineStore.ts           # history reads, keys, disk cache, in-flight limit, visibility
├── commands/timeline.ts             # romeo-azdo.timeline.open
├── views/timelinePanel.ts           # the single WebviewPanel host
└── webview/ timelineProtocol.ts, timeline/ (page), components/Timeline*/
```

**UI** (old code in `vscode-azdo-workitems/src/views/timeline/webview/components/`; reference: the approved boards):

| Component / screen                                                       | Path                                                                                                                                                                       | States                                                                                                                       |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Tokens: `--warning-fg` (amber text; dark = `--warning`, light `#8a6200`) | variant of `design/tokens.ts`                                                                                                                                              | dark, light                                                                                                                  |
| Icons: zoom-in, zoom-out, zoom-reset, info, collapse-all, sliders        | variant of `icons.tsx`                                                                                                                                                     | —                                                                                                                            |
| RefBadge (every WI and PR id)                                            | port old `webview-shared/components/RefBadge`; then variant in `WorkItemCard`, `TaskRow`, `DetailsHeader`, `DependencyList`, `Breadcrumb`, `BranchList`, `PullRequestCard` | sm 16, md 20; neutral; each category (Removed struck); PR draft, active, needs you, merged, abandoned; unknown icon id = dot |
| TimelineHeader                                                           | port old `TimelineHeader.tsx`; `Button`, `DensityToggle`                                                                                                                   | loading, zoom at limits                                                                                                      |
| IterationPicker                                                          | new (board)                                                                                                                                                                | by team, no dates, several ticked, Reset to current sprints                                                                  |
| OptionsPanel                                                             | port                                                                                                                                                                       | switches                                                                                                                     |
| TimelineAxis + NowLine + brackets                                        | port old `Axis.tsx`; brackets new                                                                                                                                          | weekends on/off (solid band), stacked, current (2 px `--link`)                                                               |
| TimelineRow                                                              | port old `WorkItemRow`, `Label`, `Bar`, `Mark`; `StateMarker`                                                                                                              | normal, compact, approximate, loading, dimmed, flashed, next step by station                                                 |
| TimelineChildRows (PR, task)                                             | port old `ChildRows`, `Action`, `PRSideInfo`                                                                                                                               | events at rest / hover, reading, failed, merged, linked task                                                                 |
| TimelineSection                                                          | port old `Sections.tsx`                                                                                                                                                    | folded with summary, open, empty                                                                                             |
| TimelineLegend, TimelineFooter                                           | port                                                                                                                                                                       | open; loading text, asleep list                                                                                              |
| Screens/Timeline                                                         | port                                                                                                                                                                       | first load (skeletons), empty, no dates, normal, compact                                                                     |

PR ids use `RefBadge`, so `Badge` gets no new size.

## Decisions

- Iterations chosen by the user: default the current sprint of each followed team; list from 003's team iterations; kept in `workspaceState`. Rejected: the old single axis of the sprint ending first.
- Items of a non-current chosen iteration: 004's query (`src/core/myWork/query.ts`) with those paths, then one batch read; on choice change and Refresh.
- Working days: union of the chosen teams' (API-TEAM-4).
- States by category: Proposed solid (18 % of its colour; stronger when an earlier Proposed state shares it; 55 % when overridden, T052); InProgress, Resolved in process colour; Completed, Removed as a badge; "In review" = InProgress after the first PR publication. Rejected: a per-state table.
- Next step: `buildTrack` caption; hidden for a bare station name and for Completed/Removed; colour by the `lookAt` station state (yourMove `--warning-fg`, notReached `--link`, inFlight `--fg-muted`).
- Updates: reuse `workItemUpdates` (012), on disk by `id:rev`. PR history: threads, iterations, `prBuilds`, keyed by last commit + votes + draft; closed PRs once per session.
- Implementation start: earliest of first commit and task activation; commits on first hover.
- zZ opt-in: `romeo-azdo.timeline.asleepAfterDays`, 0 by default; "updated" = the item's or a task's `System.ChangedDate`.
- Our `Tooltip` replaces the old `Popover`; reviewer marks are `Avatar`. Amber text uses `--warning-fg`, amber marks `--warning`; both in docs/design-system.md.

## Data

```ts
type Axis = {
  days: AxisDay[];
  brackets: {
    iterationId: string;
    name: string;
    from: number;
    to: number;
    lane: number;
    current: boolean;
  }[];
  before: number;
  after: number;
  now?: number;
  weekends: boolean;
};
type Span = {
  from: number;
  to: number;
  kind: "state" | "phase";
  label: string;
  colour?: string;
  notStarted?: "light" | "strong" | "custom";
  dashed?: boolean;
  approximate?: boolean;
  asleep?: boolean;
};
type Mark = {
  at: number;
  kind: "push" | "ci" | "reviewer" | "vote" | "comment" | "autoComplete" | "conflict" | "finish";
  tone?: "ok" | "warn" | "bad";
  count: number;
  tooltip: string[];
};
type TimelineRow = {
  id: string;
  kind: "item" | "pr" | "task" | "review";
  label: RowLabel;
  spans: Span[];
  marks: Mark[];
  side?: SideInfo;
  action?: RowAction;
  dimmed: boolean;
  expandable: boolean;
  children?: TimelineRow[];
  busy?: boolean;
  error?: string;
};
type TimelineModel = {
  iterations: IterationChoice[];
  axis?: Axis;
  sections: Section[];
  footer: Footer;
  state: "loading" | "empty" | "noDates" | "ready";
};
```

## Messages

- Command `romeo-azdo.timeline.open`. Settings `romeo-azdo.timeline.`: `completionColour` (`success` | `process`), `zoom`, `density`, `groupCompleted`, `eventsAlwaysVisible`, `showWeekends`, `dimCompleted`, `zoomModifier`, `asleepAfterDays`.
- Page → host: `ready`, `expand {ids}`, `hoverPr {key}`, `openItem {id}`, `openPr {key}`, `createPr {taskId}`, `checkout {key}`, `refresh`, `setOption {name, value}`, `chooseIterations {ids}`, `fold {section}`. Host → page: `model`, `patch {rows}`.

## Checks

1. Agile, Scrum, CMMI, Basic: every sidebar item has a row whose spans match its history.
2. `playground`: expand an item with a merged and an open PR; phases match the PR page; hover reads the commits once.
3. Tick a past and a future sprint of another team: the axis spans both, gap days like any other day; the choice survives a reload.
4. Second identity: a PR waiting for review shows under WAITING FOR REVIEW; Checkout works.
5. Zoom, density and options survive a reload; sideways scroll keeps the labels.
6. `asleepAfterDays` = 1 with a stale item: zZ and the footer entry show; the click flashes the row.
7. Reopen the tab: no new updates reads in the usage report.
