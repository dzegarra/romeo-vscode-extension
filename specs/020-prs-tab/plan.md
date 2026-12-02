# Implementation Plan: Sidebar: PRs tab

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Status**: design approved 2026-12-02 (canvas v211; boards prs-020-1-dark/-light, prs-020-2-dark/-light; PR glyph also on cards-018); Stage C (implement) next.

## Summary

Port the old PrPanels onto 018's PullRequestCard: two boxes, each with counts, options and a layout; pure models (Next, behind, retarget, clock, review notes, phases) in `src/core/`; two confirmed writes in 017's menu and the card; one new read (branch stats) on 019b's freshness.

## Technical Context

**Requests** (FR-012): first refresh = today's pin (26, `src/store/myWorkStore.test.ts`) + 1 branch-stats read per repository and target of my active PRs (API-GIT-5, no `name`: one request per target); new pin set by the test. Again only when a source commit of those PRs changes, or after 10 min while the PRs tab is shown (019b `CachedPart`, key = the source commits). Completed PR threads: once each. Writes: click only, 1 re-read + 1 PATCH each. Notes, clock, Next, periods: 0.

## Constitution Check

- I: Next and notes read policy evaluations by blocking, status and the built-in reviewer policy type ids; items to verify by category ids (`Microsoft.RequirementCategory`, `Microsoft.BugCategory`); base branch from the repository.
- II: unknown evaluations: no Next, no "completes it"; unknown threads: no mini timeline, no comment note; unknown stats or base: no behind or retarget note; no working days: Mon–Fri.
- III: two writes, each confirmed, revision-tested (FR-004), never in the background.
- IV: FR-012. V: Restart merge (`PATCH { mergeStatus: "queued" }`) is not verified: check 4 records it as an API fact before it ships; Retarget is API-PR-11; branch stats API-GIT-5.
- VI: `next.ts`, `behind.ts`, `retarget.ts`, `clock.ts`, `reviewNotes.ts`, `phases.ts` pure, tested on the four fixtures.
- IX: every UI row is on the approved boards (v211).

## Project Structure

```text
src/azdo/endpoints/git.ts            branchStats (new, + test)
src/azdo/endpoints/pullRequests.ts   restartMerge, retarget (new, + test)
src/core/pullRequests/               next.ts, behind.ts, retarget.ts, phases.ts, phaseLayout.ts (new)
src/core/reviews/                    clock.ts, reviewNotes.ts (new); waiting.ts (working ms)
src/core/sidebar/prs.ts              boxes: options, counts, periods, optional split, notes, mine order (FR-014)
src/core/actions/ + src/commands/pullRequests.ts   Restart merge, Retarget (017 catalogue)
src/store/pullRequestStore.ts        behind part, completed threads, writes' re-read
src/views/sidebar.ts                 settings read and written, messages
src/webview/protocol.ts              box models, PR card fields
src/webview/myWork/PrsTab.tsx        boxes (port of PrPanels)
src/webview/components/              PrBox, PeriodSelect, PhaseTimeline (ports); PullRequestCard, RefBadge
package.json                         settings, menu entries
```

**UI** (boards prs-020-1/-2; `sb/` = old `src/views/sidebar/webview/components/`; "hist." = that file before the old commit "Using WorkItemCard and PullRequestCard in the sidebar"):

- PrBox [UI:port] (`sb/PrPanels.tsx` Panel): title · count, sub line, options row; loading, empty, failed with Retry; no tab toolbar
- Show optional / drafts, "Optional" and "Reviewed · N" dividers [UI:port] (`sb/PrPanels.tsx` ReviewList, ReviewedList); reviewed at full strength
- PeriodSelect [UI:port] (`sb/PrPanels.tsx` PeriodSelect): Reviewed, Completed
- Layout per box [UI:port] (`sb/PrPanels.tsx` LayoutButton as our DensityToggle)
- PullRequestCard Next line [UI:variant] (018; old `pullRequests/pullRequestCard.ts` `next`): blocked; none when ready, auto or unknown
- Behind + Restart merge, retarget + Retarget notes [UI:variant] (hist. `sb/MyPullRequestCard.tsx` Notes, Warnings): busy, refused
- Review clock row [UI:port] (old `webview-shared/components/PullRequestCard` Clock): fresh, due soon, overdue, CI running; compact 48 px, due text replaces status (amber, red)
- Card states [UI:variant] (018 PullRequestCard): no fading; completed 2 px green frame; ready 1 px green edge and tint
- RefBadge [UI:variant] (018): git-pr glyph for every state but draft and abandoned; card head, fold chips, timeline PR rows, Details branch list
- Review notes [UI:variant] (old PullRequestCard notes, hist. `sb/ReviewCard.tsx`)
- PhaseTimeline [UI:port] (hist. `sb/MyPullRequestCard.tsx` PhaseTimeline): completed card; no threads: hidden

## Logic ported (old `src/` → new)

- `pullRequests/myPullRequestSteps.ts` (nextStep, feedbackReviewers, countApprovals, lacksFirstApproval) → `core/pullRequests/next.ts`.
- `pullRequests/myPullRequests.ts` (behindCount, isCompletedWithin, completedWindowMs, phaseTotals) → `behind.ts`, `prs.ts`; `myPullRequestsWatcher.ts` behind cache → store part (019b freshness).
- `pullRequests/myPullRequestWarnings.ts` (retargetWarnings) → `retarget.ts`; `commands/retargetPullRequest.ts`, `commands/restartPullRequestMerge.ts`, `azdo/azdoPullRequests.ts` (restartPullRequestMerge) → commands and endpoints.
- `pullRequests/reviewRequests.ts` (splitOptional, waitingMs, timeLeftMs, reviewUrgency, countLate), `reviewDue.ts` (describeDue, bar texts), `rules/workingTime.ts` → `core/reviews/clock.ts`.
- `pullRequests/reviewCard.ts` (approvalCompletes, myCommentsLine, workItemsToVerify, AUTO_COMPLETE note), `reviewThreads.ts` → `reviewNotes.ts`.
- `reviewedRequests.ts` (ReviewedPeriod) → `prs.ts`.
- `pullRequestPhases.ts`, `phaseLayout.ts`, `pullRequestTimeline.ts` (pullRequestStamps) → `phases.ts`, `phaseLayout.ts`.
- Generalized: types to verify → categories; hours → `overdueAfterDays`; base branch → repository default; periods ≤ 14 days.
- Not ported: per-box "Check now"; team-rule warnings (023); notifications, status bar (026); CI foot (022).

## Decisions

- Next: the old join of steps; "Fix the warnings" waits for 023.
- Behind by one stats read per (repository, target) (the source branch's row); rejected the old read per PR.
- Clock: due = publication + `overdueAfterDays` × 24 h of working time (old `addWorkingMs`), due soon from 24 h before; overdue bar full red; no clock while a PR CI run is queued or running (old PRCARD-3).
- Writes re-read the PR (`pullRequestById`); Retarget refuses on a changed `targetRefName` or `lastMergeSourceCommit`, Restart merge on the latter.
- Layout per box in `UiState` (Q4); each box's DensityToggle replaces the PRs tab's toolbar. Reviewed cards move into the reviews box; PrsTab's "Reviewed recently" fold goes.

## Data

```ts
type Period = "hidden" | "day" | "week" | "fortnight"; // Reviewed adds "active"
// PrBoxModel: title, count, overdue?, dueSoon?, hidden? { drafts, completed, optional }, cards | loading | failed
// PullRequestCardModel adds: next?, behind? { count, target }, retarget? { reason, base },
//   clock? { pct, tone, at }, reviewNotes? { completes, myComments, autoComplete }, verify?, phases?
// UiState adds: prLayout?: { reviews?: Density; mine?: Density }
```

## Messages

- Settings: `romeo-azdo.reviews.includeOptional` (false), `romeo-azdo.reviews.reviewedPeriod` ("hidden"), `romeo-azdo.pullRequests.completedPeriod` ("day"), `romeo-azdo.pullRequests.showDrafts` (true).
- Page → host: `setPrOption { key, value }` (writes the setting); `restartMerge { key }`, `retarget { key }`; `openDetails` reused for "to verify".
- Commands: `romeo-azdo.restartPullRequestMerge`, `romeo-azdo.retargetPullRequest`; 017 menu flags `canRestartMerge`, `canRetarget`.

## Checks

1. Four projects: Next and notes name no type or state.
2. Request log: first refresh = pin + 1 stats read per repository and target; idle second refresh 0 more.
3. Push to a PR's target: "1 commit behind"; Restart merge, confirm: the merge reruns, the note stays until a push to the source (API-PR-18).
4. Restart merge on the test org: record the answer as an API fact (constitution V).
5. Complete a base PR: the stacked PR offers Retarget; change its target in the web first: Retarget refuses.
6. A review over a weekend: clock and due agree with the working days.

**Live results (2026-12-02)**, test org, real Gateway, PullRequestStore and the Restart merge and Retarget flows (fake UI):

1. Five projects, 45 cards: no type or state name; behind and Build/Draft steps match raw reads.
2. First refresh: Agile 37 = 019b's 36 + 1 stats (one pair); Basic, CMMI, Custom 28, Scrum 34, 1 stats each; three pairs, 3. Idle: 1 list, 0 stats.
3. PR 86: a target push shows "1 commit behind" at the next 10-min re-read; Restart merge reruns (new lastMergeCommit), note stays; a source push re-reads that pair only and clears it.
4. After PR 87 completed, stacked PRs 88, 89 offer Retarget to `main`; 89's target changed first: refused, nothing changed; 88 retargeted. Deleted target (PR 90): 404, Retarget offered.
5. Required review published Sun 11-15: waiting time and due agree with a by-hand Mon–Fri count (25 cases). Fixed: a due moment at the end of Friday read "Mon 00:00"; "1 commits" in the modal.
   Periods: all Completed/Reviewed periods, drafts and optional on five projects (clocks moved; real completed PRs are 16 days old); the tab count equals the shown cards.
