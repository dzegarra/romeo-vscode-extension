# Implementation Plan: Cards

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

Port the old cards, card models, builders and actions, the Track rules, hover cards and badges, generalized (port first), as approved on the canvas. Models are built in `src/core/cards/` from facts the stores hold; the components replace the rebuilt cards and `Track` in the sidebar and Details; the timeline takes the track rules and hover cards.

## Technical Context

New dependency: `@radix-ui/react-popover` (Decisions). **Requests** (FR-009): 0 per refresh beyond today's, except threads re-read every ~10 min while the PRs tab is visible; the CI run opens only through 017's Open last CI run. **Scope**: ~16 components, 3 webviews.

## Constitution Check

- I: Done from the category (+ `resolvedCountsAsDone`), the one-type "Ready to Test" dropped; `kind: 'BUG' | 'PBI'` → level + type name; team initials and colour from the name; priority only by setting.
- II: unknown facts leave a station not reached and hide a chip, badge or PersonCard line. III: cards write nothing; the state pill runs 017's command. IV: FR-009, SC-002. VI: models, builders, track rules pure in `src/core/`, tested on the four projects' fixtures.
- IX: design approved 2026-12-01 (UI table).

## Project Structure

```text
src/core/cards/      models.ts, workItemCard.ts, pullRequestCard.ts, prChip.ts, teamInitials.ts, person.ts (+ tests)
src/core/track/      track.ts, stations.ts (+ tests); replaces src/core/sidebar/track.ts
src/core/sidebar/    viewModel.ts (no state sections), prs.ts; core/details/viewModel.ts, core/timeline/rows.ts → core/track
src/core/pullRequests/facts.ts, core/myWork/fields.ts  keep uniqueName and reviewers; ReviewFact.unresolvedComments
src/store/pullRequestStore.ts  thread TTL ~10 min (PRs tab visible)
src/webview/components/    WorkCard, WorkItemCard (+ TasksLine, TaskFold), PullRequestCard, MiniTrack, TrackBars, TrackSteps, Popover, PersonCard, StateButton, RefBadge, Avatar, TeamBadge, MetaBadge, ZzBadge; SprintGroup; StatusSection removed
src/webview/         myWork/ (WorkTab, NowTab, prCards, page.css: gutter), details/App.tsx, timeline/App.tsx, motion.tsx, protocol.ts; TimelineRow, DependencyList (hover)
package.json         romeo-azdo.cards.asleepAfterDays, romeo-azdo.cards.priorityField
```

**Used today → replaced**: `WorkItemCard` (+ `WaitingTooltip`) in `WorkTab.tsx`, `NowTab.tsx`; `PullRequestCard` in `prCards.tsx`; `Track` on cards and in `details/App.tsx`; `StatusSection` inside `SprintGroup` (Work tab); `core/sidebar/track.ts` in `sidebar/viewModel.ts`, `details/viewModel.ts`, `details/targets.ts`, `timeline/rows.ts`. Removed after the swap: `Track`, `WaitingTooltip`, `StatusSection`. Kept: `TaskRow` (Details), `TypeMarker`, `StateMarker`, `DensityToggle`, `Tooltip`.

**UI**: approved 2026-12-01, canvas v181, board "Cards (spec 018)" (the reference for every row; old sources in `src/webview-shared/components/`).

| Component                          | Path         | Source                                    | States                                   |
| ---------------------------------- | ------------ | ----------------------------------------- | ---------------------------------------- |
| WorkCard (shell)                   | [UI:port]    | `WorkCard/` (no confetti)                 | skeleton, faded, selected, compact 48 px |
| WorkItemCard, TasksLine, task fold | [UI:port]    | `WorkItemCard/` (no PR rows, no YouPill)  | no tasks, no PR, unknown, compact        |
| PullRequestCard                    | [UI:port]    | `PullRequestCard/` (no foot, size, clock) | draft, merged, no reviewers, ring hover  |
| MiniTrack, TrackBars               | [UI:port]    | same names                                | each station state, removed              |
| TrackSteps (Details)               | [UI:variant] | TrackBars                                 | unknown, "+N PRs"                        |
| RefBadge PR chip                   | [UI:variant] | ours `RefBadge`                           | draft, in review, CI failed, ready, done |
| StateButton                        | [UI:variant] | `StateButton/`                            | enabled, pressed, read-only              |
| Avatar `lg` 44 px, `xs`            | [UI:variant] | ours `Avatar`                             | photo, initials, empty                   |
| PersonCard                         | [UI:new]     | board                                     | no photo, no email, reviewer, copied     |
| Popover (3 views)                  | [UI:port]    | `Popover/`, `sidebarPopovers.ts`          | id only, no chain, hidden ≤ 260 px       |
| TeamBadge, MetaBadge, ZzBadge      | [UI:variant] | same names                                | –                                        |
| SprintGroup (Work tab)             | [UI:variant] | ours `SprintGroup`                        | in-progress first                        |

## Logic ported (old `src/` → new)

- `webview-shared/cardModels.ts`, `workCardTypes.ts` → `core/cards/models.ts`: `kind` → level + type name; PR rows → fold rows with a PR chip; `you` verb → a your-move flag; no CI foot (022), rule notes (023), clock or size (020).
- `workItems/workItemCard.ts` (+ test) → `core/cards/workItemCard.ts`: tasks by task category; team from followed teams.
- `pullRequests/pullRequestCard.ts` (+ test) → `core/cards/pullRequestCard.ts`: from `PullRequestFact` and review facts; people → 016 person keys; reviewers required first.
- `pullRequests/pullRequestCard.ts` `prStatusOf` → `core/cards/prChip.ts`: the five chip states from the PR fact.
- `webview-shared/cardActions.ts` → `core/cards/`: chip click → open the PR; ID → `openDetails`.
- `rules/track.ts`, `shared/trackStations.ts` (+ tests) → `core/track/`: FR-004; `broken` unused until 023.
- `shared/popoverPlacement.ts`, `popoverDelay.ts` → `webview/popover/` as is; chain sprints through `core/timeline/sprintShort.ts`.

## Decisions

- `@radix-ui/react-popover` for hover cards and PersonCard: their lines and copy button are clickable, which a tooltip forbids.
- The old track module replaces `core/sidebar/track.ts`, keeping 010's ownership, unknown and `isFinish` rules; rejected keeping both.
- Hover and PersonCard data, 0 requests: cards from the `WorkItemCard` the view holds (predecessors from the batch already read; successors titled when in the list, else id only); a Details dependency row from its own row; PersonCard from `AvatarStore`, `teamPeopleStore`, `daysOffStore` and reviewer facts; email = `uniqueName` from answers already read (PR `createdBy`/`reviewers[]`, item identities, team people), shown only when known (owner). Keyed freshness of policies, links, CI: 019b.
- Motion: `motion.tsx` tokens (`DURATION`, `EASE`, `FOLD`, `CHILD_STAGGER`); values and the stagger cap of 4 per the board; the ring is a CSS transition.
- Gutter: on the sidebar's scroll container; a browser test checks a card's left edge does not move when the list outgrows the view (SC-005).

## Data

```ts
type StationId = "branch" | "pullRequest" | "ci" | "review" | "readyToMerge" | "done";
type StationState = "passed" | "inFlight" | "yourMove" | "broken" | "notReached";
type PrChipState = "draft" | "inReview" | "ciFailed" | "ready" | "completed";
// Station { id, state, note? }; card models: old cardModels.ts, generalized as above
```

## Messages

- Settings: `romeo-azdo.cards.asleepAfterDays` (number, 0 = off), `romeo-azdo.cards.priorityField` (string, empty = off).
- Page → host: existing `openDetails`, `openPullRequest`; `copyEmail` uses the clipboard of the webview; state pill → `romeo-azdo.menu.changeState`.

## Checks

1. Four projects: only ported cards and tracks in the sidebar and Details; Work tab without separators.
2. One item per station: sidebar strip and Details track agree.
3. Request log of a refresh before and after 018: same count, plus the thread re-reads.
4. A PR in each chip state: chip, tooltip, click opens the PR, menu opens the CI run.
5. Hover a waiting chip, a timeline row, a Details dependency row, an avatar: cards show; none at 260 px.
