# Implementation Plan: Sprint timeline (first slice)

**Branch**: `main` | **Date**: 2026-11-27 | **Spec**: [spec.md](spec.md)

## Summary

An editor-tab webview that draws 004's items on a working-days axis, with their state history, their PRs' phases and events, and the reviews waiting for the user. The old project's timeline is ported: its pure modules move into `src/core/timeline/` (generalized from state names to state categories and process colours), and its React components into `src/webview/components/` as CSS Modules on the design tokens. The data is mostly read already (004 items, 008 PRs, 009 reviews, 012's updates reader); the timeline adds keyed, cached history reads.

## Technical Context

TypeScript 7 strict, React 18, CSS Modules, Motion; no new dependency. 

**Performance Goals**: the budget of spec "Request budget" (SC-002, SC-003); at most 6 history reads in flight (TIMELINE-29).

**Scale/Scope**: up to 50 items, 3 PRs each, a 3-week axis.

## Constitution Check

- I: the old code keyed on `Committed`, `Done`, `Ready to Test`, `PBI`/`BUG` and "Task". The port replaces each with the state category (002), the process state and type colours, 002's type marker, and the task level of the team backlog. A test greps the timeline modules for state names of the four processes (SC-004).
- II: unknown history is drawn approximate, never a warning (FR-005).
- III: no new write; actions reuse 008, 009, 012 (FR-007).
- IV: every read keyed and cached; none while hidden (spec budget).
- V: the PR commits endpoint is verified first (task 1) and written in docs/azure-devops-api.md as API-PR-16.
- VI: axis, spans, phases, layout, zoom and the view model are pure, tested with fixtures of the four projects.
- IX: every UI row below has a path and a reference; the ports are drawn on the canvas and approved before their code (design-approval-flow).

## Project Structure

```text
src/
├── azdo/endpoints/pullRequests.ts   # + pullRequestCommits (new); threads, iterations exist
├── core/timeline/                   # pure, each with *.test.ts
│   ├── axis.ts        # port timelineAxis: days, margins, weekends, NOW, position
│   ├── zoom.ts        # port timelineZoom: fit, limits, ×1.25 steps
│   ├── layout.ts      # port timelineLayout + webview/placement: merge spans, pack marks
│   ├── states.ts      # generalize workItemStateHistory: updates → spans by category
│   ├── phases.ts      # port prLifecycle + phaseLayout + pullRequestPhases: PR phases, events
│   ├── codingStart.ts # port branches/codingStart
│   ├── asleep.ts      # zZ spans and footer list (opt-in)
│   ├── sections.ts    # Done this sprint, Waiting for review, folded summaries
│   └── viewModel.ts   # rows, labels, side info
├── store/timelineStore.ts           # history reads, keys, disk cache, in-flight limit, visibility
├── commands/timeline.ts             # ado.timeline.open
├── views/timelinePanel.ts           # the single WebviewPanel host
└── webview/
    ├── timelineProtocol.ts
    ├── timeline/                    # the page: useZoom, expansion state, mounts components
    └── components/Timeline*/        # one folder per component below
```

**Structure Decision**: same split as 012 (details): pure model in `core`, one store, one panel host, one page. The old `TimelineContext` becomes props; the old global `media/timeline/*.css` becomes one `.module.css` per component.

**UI** (all "port and generalize", design-system.md; old code in `vscode-azdo-workitems/src/views/timeline/webview/components/`, old canvas Timeline boards):

| Component / screen | Path | Reference | States |
| --- | --- | --- | --- |
| TimelineHeader (sprint title, density, zoom, legend, collapse, refresh, options) | port | old `TimelineHeader.tsx`; reuse `Button`, `DensityToggle`, `FilterPanel` | loading, zoom at limits |
| TimelineAxis + NowLine | port | old `Axis.tsx`, NowLine, TimeAxis | weekends on/off, no dates |
| TimelineRow (label, bar, finish badge) | port | old `WorkItemRow`, `Label`, `Bar`, `Mark`; reuse `TypeMarker`, `StateMarker` | approximate, history loading, compact, dimmed, flashed |
| TimelineChildRows (PR, task) | port | old `ChildRows`, `Action`, `PRSideInfo`, `WiSideInfo` | events at rest / hover, reading, failed, merged |
| TimelineSection | port | old `Sections.tsx` | folded, open, empty |
| TimelineLegend | port | old `Legend.tsx` | open |
| TimelineFooter | port | old Footer | loading text, asleep list |
| Screens/Timeline | port | old canvas | first load (skeletons, `ViewState`), empty, no dates, normal, compact |

## Decisions

- One merged axis (owner, 2026-11-27): the sprint that ends first among the user's current team sprints; items of other sprints are drawn on it. Rejected: a team switch.
- States by category: Proposed hatched; InProgress and Resolved in their process colour; Completed and Removed as a badge. "In review" is InProgress after the first PR publication (TIMELINE-36 generalized). Rejected: a per-state table (constitution I).
- Updates read: reuse `workItemUpdates` (012), cached on disk by `id:rev` (006/FR-005). PR history: `pullRequestThreads`, `pullRequestIterations`, `prBuilds`, keyed by last commit + votes + draft flag; closed PRs once per session.
- Implementation start: earliest of first commit and task activation (old default), commits read on first hover (FR-006). No setting for the source: one rule is enough.
- zZ kept as opt-in (owner): `ado.timeline.asleepAfterDays`, 0 by default. "Updated" means the item's or a task's `System.ChangedDate`.
- Components ported, not redrawn: the canvas boards for approval are the old components rebuilt with our tokens and components (`TypeMarker`, `StateMarker`, `Button`, `Tooltip`, `ViewState`), so the approval is about fidelity and the generalization, not a new look.
- Tooltips use the existing `Tooltip` (Radix) instead of the old `Popover` hover card.

## Data

```ts
type Axis = { days: AxisDay[]; before: number; after: number; now?: number; weekends: boolean };
type Span = { from: number; to: number; kind: "state" | "phase"; label: string;
  colour?: string; hatched?: boolean; dashed?: boolean; approximate?: boolean; asleep?: boolean };
type Mark = { at: number; kind: "push" | "ci" | "reviewer" | "vote" | "comment" | "autoComplete" | "conflict" | "finish";
  tone?: "ok" | "warn" | "bad"; count: number; tooltip: string[] };
type TimelineRow = { id: string; kind: "item" | "pr" | "task" | "review"; label: RowLabel;
  spans: Span[]; marks: Mark[]; side?: SideInfo; action?: RowAction; dimmed: boolean;
  expandable: boolean; children?: TimelineRow[]; busy?: boolean; error?: string };
type TimelineModel = { title: string; axis?: Axis; sections: Section[]; footer: Footer; state: "loading" | "empty" | "noDates" | "ready" };
```

## Messages

- Command `ado.timeline.open` (sidebar title button, palette).
- Settings: `ado.timeline.zoom` (50–300), `ado.timeline.density` (`normal` | `compact`), `ado.timeline.groupCompleted`, `ado.timeline.eventsAlwaysVisible`, `ado.timeline.showWeekends`, `ado.timeline.dimCompleted`, `ado.timeline.zoomModifier`, `ado.timeline.asleepAfterDays`.
- Page → host: `ready`, `expand {ids}`, `hoverPr {key}`, `openItem {id}`, `openPr {key}`, `createPr {taskId}`, `checkout {key}`, `refresh`, `setOption {name, value}`.
- Host → page: `model {TimelineModel}`, `patch {rows}` (a history arrived).

## Checks

1. Agile, Scrum, CMMI, Basic: open the timeline; every sidebar item has a row whose spans match its history in Azure DevOps.
2. `playground`: expand an item with a merged and an open PR; phases and events match the PR page; hover reads the commits once (usage report).
3. Second identity: a PR waiting for review shows under WAITING FOR REVIEW; Checkout works.
4. Zoom, density and view options survive a reload; the sideways scroll keeps the labels.
5. Set `asleepAfterDays` to 1 with a stale InProgress item: zZ and the footer entry show; the click flashes the row.
6. Reopen the tab: the usage report shows no new updates reads.
