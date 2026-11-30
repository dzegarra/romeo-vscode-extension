# Implementation Plan: Cards

**Branch**: `sidebar-upgrade` | **Date**: 2026-11-30 | **Spec**: [spec.md](spec.md)

## Summary

Port the old cards, card models, builders and actions, the Track (rules and four drawings), hover cards and badges, generalized (port first). Models are built in `src/core/cards/` from facts the stores hold; the components replace the rebuilt cards and `Track` in the sidebar and Details; timeline rows take the ported track rules.

## Technical Context

One new dependency: `@radix-ui/react-popover` (Decisions). **Requests** (FR-009): 0 per refresh beyond today's; a status-icon click opens a run id the store holds (API-BLD-8), else runs 017's Open last CI run (its own read). **Scope**: ~15 components, 3 webviews, every card of the followed teams.

## Constitution Check

- I: no type, state, team or field name: Done from the category (+ `resolvedCountsAsDone`); old "Ready to Test" for one type dropped; `kind: 'BUG' | 'PBI'` → the level and the process type name; TeamBadge's fixed team colours → colour from the name; priority only through a setting (FR-012).
- II: an unknown fact leaves a station not reached and hides its row or badge. III: cards write nothing; the state pill runs 017's command. IV: FR-009, checked by SC-002. VI: models, builders, track rules pure in `src/core/cards/`, tested on the four projects' fixtures.
- IX: every UI row below has a path and a reference; the ported look is redrawn on the canvas with `/ui-design` and approved before any view code (blocking design task).

## Project Structure

```text
src/core/cards/        models.ts, workItemCard.ts, pullRequestCard.ts, actions.ts, statusKinds.ts (+ tests)
src/core/track/        track.ts, stations.ts (+ tests); replaces src/core/sidebar/track.ts
src/core/sidebar/      viewModel.ts, prs.ts build the ported models; src/core/details/viewModel.ts, src/core/timeline/rows.ts use core/track
src/store/sidebarFacts.ts  keeps reviewers [{ id, vote, isRequired }] of API-PR-7 on PullRequestFact
src/webview/components/    WorkCard, WorkItemCard (+ TasksBar, TasksLine), PullRequestCard, cardParts/, MiniTrack, TrackBars, TrackSteps, TrackStrip, Popover, ZzBadge, MetaBadge, TeamBadge, StateButton, YouPill
src/webview/myWork/    WorkTab, NowTab, prCards; src/webview/details/App.tsx; src/webview/protocol.ts
package.json           settings of FR-011, FR-012
```

**Structure Decision**: old `webview-shared/cardModels.ts`, `cardActions.ts`, `cardParts/statusKinds.ts` and the builders `workItems/workItemCard.ts`, `pullRequests/pullRequestCard.ts` → `core/cards/` (pure); `rules/track.ts`, `shared/trackStations.ts` → `core/track/`. Removed after the swap: `components/Track`, `WaitingTooltip` (into Popover).

**Used today → replaced**: `WorkItemCard` (+ `WaitingTooltip`) in `myWork/WorkTab.tsx`, `NowTab.tsx` → ported card, `CardModel` (protocol), `sidebar/viewModel.ts`. `PullRequestCard` in `myWork/prCards.tsx` → ported card, `sidebar/prs.ts`. `Track` on cards and in `details/App.tsx` → MiniTrack/TrackBars on cards, TrackSteps in Details. `core/sidebar/track.ts` in `sidebar/viewModel.ts`, `details/viewModel.ts`, `details/targets.ts`, `timeline/rows.ts` → `core/track/` (the timeline keeps its rows).

`TaskRow`/`DetailsTaskRow` stay for the Details panel; the card's task rows are the ported TasksLine. Ours kept where equal (design-system.md): `Avatar` (016), `TypeMarker`, `StateMarker`, `DensityToggle`, `Tooltip`.

**UI** (reference: the old look, screenshots outside the repo, redrawn on the canvas board "Cards (spec 018)"; approval pending):

| Component                                              | Path         | Old source (`src/webview-shared/components/` unless said)          | States                                     |
| ------------------------------------------------------ | ------------ | ------------------------------------------------------------------ | ------------------------------------------ |
| WorkCard (shell: tone, faded, dashed, current)         | [UI:port]    | `WorkCard/` (no CardConfetti)                                      | loading (skeleton), faded, selected        |
| WorkItemCard + TasksBar, TasksLine, PR rows, no-PR row | [UI:port]    | `WorkItemCard/`, `cardParts/` (HereIcon, StatusIconButton)         | empty tasks, no PR, unknown facts, compact |
| PullRequestCard (reviewer line, status icon, note)     | [UI:port]    | `PullRequestCard/` (foot, size, clock left out)                    | draft, merged, no reviewers, compact       |
| MiniTrack, TrackBars, TrackStrip                       | [UI:port]    | `MiniTrack/`, `TrackBars/`, `TrackStrip/`                          | each station state, removed                |
| TrackSteps (Details)                                   | [UI:port]    | `TrackSteps/`, `views/details/webview/components/TrackSection.tsx` | unknown, "+N PRs"                          |
| Popover (hover card, chain)                            | [UI:port]    | `Popover/`, `views/sidebar/webview/sidebarPopovers.ts`             | id only (unread), no chain                 |
| StateButton (pill)                                     | [UI:port]    | `StateButton/`                                                     | enabled, read-only                         |
| TeamBadge                                              | [UI:variant] | `TeamBadge/` (fixed teams → colour from name)                      | –                                          |
| MetaBadge, ZzBadge, YouPill                            | [UI:port]    | `MetaBadge/`, `ZzBadge/`, `YouPill/`                               | –                                          |

## Logic ported (old `src/` → new)

- `webview-shared/cardModels.ts`, `workCardTypes.ts` → `core/cards/models.ts`: `kind` → level + type name; no CI foot (022), rule notes (023), clock or size (020).
- `workItems/workItemCard.ts` (+ test) → `core/cards/workItemCard.ts`: tasks by task category; team from followed teams; blockers: waiting, tags.
- `pullRequests/pullRequestCard.ts` (+ test) → `core/cards/pullRequestCard.ts`: from `PullRequestFact` and review facts; people → 016 person keys.
- `webview-shared/cardActions.ts`, `cardParts/statusKinds.ts` → `core/cards/`: messages → `openDetails`, `openRun`, 017's Open last CI run.
- `rules/track.ts`, `shared/trackStations.ts` (+ tests) → `core/track/`: FR-004; `broken` unused until 023.
- `shared/popoverPlacement.ts`, `popoverDelay.ts` → `webview/popover/` as is. `cardParts/densityToggle.ts`: not ported (ours).

## Decisions

- Add `@radix-ui/react-popover` (same family and version line as the tooltip we have): chain lines are clickable, which a tooltip forbids; rejected building it on `react-tooltip`.
- Track rules: the old module replaces `core/sidebar/track.ts`; 010's ownership and unknown rules (FR-004) and 010's `isFinish` for "Done is your move" are kept; rejected keeping both (two answers for one item).
- Reviewers come from the PR list answer already read (API-PR-7): 0 requests; photos from 016's `AvatarStore`.
- Chain lines for items the store has not read show the id only (FR-009); no batch read for them.

## Data

```ts
type StationId = "branch" | "pullRequest" | "ci" | "review" | "readyToMerge" | "done";
type StationState = "passed" | "inFlight" | "yourMove" | "broken" | "notReached";
interface Station {
  id: StationId;
  state: StationState;
  note?: string;
}
// WorkItemCardModel, PullRequestCardModel: old cardModels.ts as generalized above
```

## Messages

- Settings: `romeo-azdo.cards.asleepAfterDays` (number, 0 = off), `romeo-azdo.cards.priorityField` (string, empty = off).
- Page → host: `openRun { runId }`, existing `openDetails`; state pill → 017's `romeo-azdo.menu.changeState`.

## Checks

1. Work, Now, PRs tabs and Details on the four projects: only ported cards and tracks.
2. One item per station: sidebar strip and Details track agree.
3. Request log of a refresh before and after 018: same count.
4. Two followed teams: team badges show; one team: none.
5. Hover a waiting chip: chain with a red out-of-order line; click opens Details.
