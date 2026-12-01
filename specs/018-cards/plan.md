# Implementation Plan: Cards

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

Port the old cards, models, actions, Track rules, hover cards and badges, generalized, as approved: models in `src/core/cards/` from facts the stores hold; components replace the rebuilt cards and `Track` in the sidebar and Details; the timeline takes the track rules and hover cards.

## Technical Context

New dependency: `@radix-ui/react-popover`. **Requests** (FR-009): none beyond today's except the ~10 min thread re-reads (PRs tab visible); the CI run opens only via 017's Open last CI run. **Scope**: ~16 components, 3 webviews.

## Constitution Check

- I: Done from the category (+ `resolvedCountsAsDone`), no "Ready to Test"; `kind: 'BUG' | 'PBI'` → level + type name; team initials and colour from the name or a setting; priority only by setting.
- II: unknown facts leave a station not reached and hide a chip, badge or PersonCard line. III: cards write nothing; the state pill runs 017's command. IV: FR-009, SC-002. VI: models and track rules pure in `src/core/`, tested on the four fixtures.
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
package.json         romeo-azdo.cards.asleepAfterDays, .cards.priorityField, .teams.colors
design/tokens.ts     tasks bar sizes, team palette
```

**Replaced**: `WorkItemCard` (+ `WaitingTooltip`) in `WorkTab`, `NowTab`; `PullRequestCard` in `prCards`; `Track` on cards and in `details/App`; `StatusSection` in `SprintGroup`; `core/sidebar/track.ts` in `sidebar/viewModel`, `details/{viewModel,targets}`, `timeline/rows`. Removed: `Track`, `WaitingTooltip`, `StatusSection`. Kept: `TaskRow` (Details), `TypeMarker`, `StateMarker`, `DensityToggle`, `Tooltip`.

**UI**: approved 2026-12-01, canvas v181, board "Cards (spec 018)" (every row's reference; sources in old `webview-shared/components/`).

| Component                     | Path         | Source                                    | States                                   |
| ----------------------------- | ------------ | ----------------------------------------- | ---------------------------------------- |
| WorkCard (shell)              | [UI:port]    | `WorkCard/` (no confetti)                 | skeleton, faded, selected, compact 48 px |
| WorkItemCard, TasksLine, fold | [UI:port]    | `WorkItemCard/` (no PR rows, no YouPill)  | no tasks, no PR, unknown, compact        |
| PullRequestCard               | [UI:port]    | `PullRequestCard/` (no foot, size, clock) | draft, merged, no reviewers, ring hover  |
| MiniTrack, TrackBars          | [UI:port]    | same names                                | each station state, removed              |
| TrackSteps (Details)          | [UI:variant] | TrackBars                                 | unknown, "+N PRs"                        |
| RefBadge PR chip              | [UI:variant] | ours `RefBadge`                           | draft, in review, CI failed, ready, done |
| StateButton                   | [UI:variant] | `StateButton/`                            | enabled, pressed, read-only              |
| Avatar `lg` 44 px, `xs`       | [UI:variant] | ours `Avatar`                             | photo, initials, empty                   |
| PersonCard                    | [UI:new]     | board                                     | no photo, no email, reviewer, copied     |
| Popover (3 views)             | [UI:port]    | `Popover/`, `sidebarPopovers.ts`          | id only, no chain, hidden ≤ 260 px       |
| TeamBadge, MetaBadge, ZzBadge | [UI:variant] | same names                                | –                                        |
| SprintGroup (Work tab)        | [UI:variant] | ours `SprintGroup`                        | in-progress first                        |

## Logic ported (old `src/` → new)

- `webview-shared/cardModels.ts`, `workCardTypes.ts` → `core/cards/models.ts`: `kind` → level + type name; PR rows → fold rows with a PR chip; `you` verb → a your-move flag; no CI foot (022), rule notes (023), clock or size (020).
- `workItems/workItemCard.ts` (+ test) → `core/cards/workItemCard.ts`: tasks by task category; team from followed teams.
- `pullRequests/pullRequestCard.ts` (+ test) → `core/cards/pullRequestCard.ts`: from `PullRequestFact` and review facts; 016 person keys; reviewers required first. Its `prStatusOf` → `core/cards/prChip.ts`: the five chip states.
- `webview-shared/cardActions.ts` → `core/cards/`: chip → open the PR; ID → `openDetails`.
- `rules/track.ts`, `shared/trackStations.ts` (+ tests) → `core/track/`: FR-004; `broken` unused until 023.
- `shared/popoverPlacement.ts`, `popoverDelay.ts` → `webview/popover/` as is; chain sprints via `core/timeline/sprintShort.ts`.

## Decisions

- `@radix-ui/react-popover` for hover cards and PersonCard: their lines and copy button are clickable (a tooltip forbids it).
- The old track module replaces `core/sidebar/track.ts`, keeping 010's ownership, unknown and `isFinish` rules; rejected keeping both.
- Hover and PersonCard data, 0 requests: from the card the view holds (predecessors from the batch read; successors titled when listed, else id only); a Details dependency row from its row; PersonCard from `AvatarStore`, `teamPeopleStore`, `daysOffStore` and reviewer facts; email = `uniqueName` (in every identity answer already read; T002), shown when known; team people and days off are read only for the timeline and team view, elsewhere shown once read. Keyed freshness of policies, links, CI: 019b.
- Motion: `motion.tsx` tokens (`DURATION`, `EASE`, `FOLD`, `CHILD_STAGGER`), values and stagger cap 4 per the board; the ring is a CSS transition.
- Gutter: on the sidebar's scroll container; a browser test pins a card's left edge as the list outgrows the view (SC-005).
- Owner, after US1: the head follows the board (FR-002; built so). The tasks bar (56 × 4 px) and compact signals line (14 px) become size tokens (T038). The six team colours become palette tokens; `romeo-azdo.teams.colors` (0 requests) overrides them, else `teamColour(name)` picks one (T039–T041).

## Data

```ts
type StationId = "branch" | "pullRequest" | "ci" | "review" | "readyToMerge" | "done";
type StationState = "passed" | "inFlight" | "yourMove" | "broken" | "notReached";
type PrChipState = "draft" | "inReview" | "ciFailed" | "ready" | "completed";
// Station { id, state, note? }; card models: old cardModels.ts, generalized as above
```

## Messages

- Settings: `romeo-azdo.cards.asleepAfterDays` (number, 0 = off), `romeo-azdo.cards.priorityField` (string, empty = off), `romeo-azdo.teams.colors` (object, team → `#rrggbb`, default `{}`).
- Page → host: existing `openDetails`, `openPullRequest`; `copyEmail` uses the clipboard of the webview; state pill → `romeo-azdo.menu.changeState`.

## Checks

1. Four projects: only ported cards and tracks; Work tab without separators.
2. One item per station: sidebar strip and Details track agree.
3. Request log of a refresh: same count, plus the thread re-reads.
4. A PR per chip state: chip, tooltip, click opens it, menu opens the CI run.
5. Hover an ID badge (card, waiting line, timeline, Details) or avatar: cards show; none at 260 px.
