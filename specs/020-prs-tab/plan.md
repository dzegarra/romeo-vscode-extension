# Implementation Plan: Sidebar: PRs tab

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Status**: design approved 2026-12-02 (canvas v211; boards prs-020-1-dark/-light, prs-020-2-dark/-light, PR glyph on cards-018); Stage C next.

## Summary

Port the old PrPanels onto 018's PullRequestCard: two boxes (counts, options, layout); pure models in `src/core/`; two confirmed writes in 017's menu and the card; one new read (branch stats) on 019b's freshness.

## Technical Context

**Requests** (FR-012): first refresh = today's pin (26, `src/store/myWorkStore.test.ts`) + 1 branch-stats read per repository and target of my active PRs (API-GIT-5, no `name`); new pin set by the test. Again only when a source commit of those PRs changes, or after 10 min while the tab is shown (019b `CachedPart`, key = source commits). Completed threads: once each. Writes: click only, 1 re-read + 1 PATCH. Notes, clock, Next, periods: 0.

## Constitution Check

- I: Next and notes read policy evaluations by blocking, status and built-in reviewer policy type ids; items to verify by category ids (`Microsoft.RequirementCategory`, `Microsoft.BugCategory`); base from the repository.
- II: unknown evaluations: no Next, no "completes it"; unknown threads: no timeline, no comment note; unknown stats or base: no behind or retarget note; no working days: Mon–Fri.
- III: two writes, confirmed, revision-tested (FR-004), never in the background.
- IV: FR-012. V: Restart merge (`PATCH { mergeStatus: "queued" }`) unverified: check 4 records it as an API fact before it ships; Retarget API-PR-11; branch stats API-GIT-5.
- VI: `next.ts`, `behind.ts`, `retarget.ts`, `clock.ts`, `reviewNotes.ts`, `phases.ts` pure, tested on four fixtures.
- IX: every UI row is on the approved boards (v211).

## Project Structure

```text
src/azdo/endpoints/git.ts            branchStats (new, + test)
src/azdo/endpoints/pullRequests.ts   restartMerge, retarget (new, + test)
src/core/pullRequests/               next.ts, behind.ts, retarget.ts, phases.ts, phaseLayout.ts (new)
src/core/reviews/                    clock.ts, reviewNotes.ts (new); waiting.ts (working ms)
src/core/sidebar/prs.ts              boxes: options, counts, periods, optional split, notes, mine order (FR-014)
src/core/actions/, src/commands/pullRequests.ts   Restart merge, Retarget
src/store/pullRequestStore.ts        behind part, completed threads, re-read
src/views/sidebar.ts, src/webview/protocol.ts   settings, messages, models
src/webview/myWork/PrsTab.tsx        boxes (port of PrPanels)
src/webview/components/              PrBox, PeriodSelect, PhaseTimeline; PullRequestCard, RefBadge
package.json                         settings, menus
```

**UI** (boards prs-020-1/-2; `sb/` = old `src/views/sidebar/webview/components/`; "hist." = that file before the old commit "Using WorkItemCard and PullRequestCard in the sidebar"):

- PrBox [UI:port] (`sb/PrPanels.tsx` Panel): title · count, sub line, options; loading, empty, failed with Retry
- Show optional / drafts, "Optional" and "Reviewed · N" dividers [UI:port] (`sb/PrPanels.tsx` ReviewList, ReviewedList)
- PeriodSelect [UI:port] (`sb/PrPanels.tsx`): Reviewed, Completed
- Layout per box [UI:port] (`sb/PrPanels.tsx` LayoutButton as DensityToggle)
- PullRequestCard Next line [UI:variant] (old `pullRequests/pullRequestCard.ts` `next`): blocked; none when ready, auto or unknown
- Behind + Restart merge, retarget + Retarget [UI:variant] (hist. `sb/MyPullRequestCard.tsx`): busy, refused
- Review clock row [UI:port] (old `webview-shared/components/PullRequestCard` Clock): fresh, due soon, overdue, CI running; compact 48 px, due text replaces status
- Card states [UI:variant] (018): no fading; completed 2 px green frame; ready 1 px green edge and tint
- RefBadge [UI:variant] (018): git-pr glyph except draft and abandoned; card head, fold chips, timeline, Details branch list
- Review notes [UI:variant] (hist. `sb/ReviewCard.tsx`)
- PhaseTimeline [UI:port] (hist. `sb/MyPullRequestCard.tsx`): completed card; no threads: hidden

## Logic ported (old `src/` → new)

- `pullRequests/myPullRequestSteps.ts` (nextStep, feedbackReviewers, countApprovals, lacksFirstApproval) → `next.ts`.
- `pullRequests/myPullRequests.ts` (behindCount, isCompletedWithin, completedWindowMs, phaseTotals) → `behind.ts`, `prs.ts`; `myPullRequestsWatcher.ts` cache → store part.
- `pullRequests/myPullRequestWarnings.ts` (retargetWarnings) → `retarget.ts`; `commands/retargetPullRequest.ts`, `restartPullRequestMerge.ts`, `azdo/azdoPullRequests.ts` → commands, endpoints.
- `pullRequests/reviewRequests.ts` (splitOptional, waitingMs, timeLeftMs, reviewUrgency, countLate), `reviewDue.ts`, `rules/workingTime.ts` → `clock.ts`.
- `pullRequests/reviewCard.ts` (approvalCompletes, myCommentsLine, workItemsToVerify, AUTO_COMPLETE), `reviewThreads.ts` → `reviewNotes.ts`; `reviewedRequests.ts` → `prs.ts`.
- `pullRequestPhases.ts`, `phaseLayout.ts`, `pullRequestTimeline.ts` (pullRequestStamps) → `phases.ts`, `phaseLayout.ts`.
- Generalized: types to verify → categories; hours → `overdueAfterDays`; base → repository default; periods ≤ 14 days.
- Not ported: "Check now"; team warnings (025); notifications, status bar (028); CI foot (024).

## Decisions

- Next: the old join of steps; "Fix the warnings" waits for 023.
- Behind: one stats read per (repository, target), the source branch's row; old read per PR rejected.
- Clock: due = publication + `overdueAfterDays` × 24 working h (old `addWorkingMs`), due soon from 24 h before; overdue bar full red; no clock while CI is queued or running (PRCARD-3).
- Writes re-read the PR (`pullRequestById`); Retarget refuses on a changed `targetRefName` or `lastMergeSourceCommit`, Restart merge on the latter.
- Layout per box in `UiState` (Q4); each box's DensityToggle replaces the tab toolbar. Reviewed cards move into the reviews box; "Reviewed recently" fold goes.

## Data

```ts
type Period = "hidden" | "day" | "week" | "fortnight"; // Reviewed adds "active"
// PrBoxModel: title, count, overdue?, dueSoon?, hidden? { drafts, completed, optional }, cards | loading | failed
// PullRequestCardModel adds: next?, behind? { count, target }, retarget? { reason, base }, clock? { pct, tone, at },
//   reviewNotes? { completes, myComments, autoComplete }, verify?, phases?
// UiState adds: prLayout?: { reviews?: Density; mine?: Density }
```

## Messages

- Settings: `romeo-azdo.reviews.includeOptional` (false), `.reviews.reviewedPeriod` ("hidden"), `.pullRequests.completedPeriod` ("day"), `.pullRequests.showDrafts` (true).
- Page → host: `setPrOption { key, value }`; `restartMerge { key }`, `retarget { key }`; `openDetails` reused for "to verify".
- Commands: `romeo-azdo.restartPullRequestMerge`, `romeo-azdo.retargetPullRequest`; menu flags `canRestartMerge`, `canRetarget`.

## Checks

1. Four projects: Next and notes name no type or state.
2. Request log: first refresh = pin + 1 stats per repository and target; idle refresh 0 more.
3. Push to a PR's target: "1 commit behind"; Restart merge: merge reruns, note stays until a source push (API-PR-18).
4. Restart merge on the test org: record the answer as an API fact.
5. Complete a base PR: stacked PR offers Retarget; target changed in the web first: refuses.
6. Review over a weekend: clock agrees with working days.

**Live results (2026-12-02)**, test org, real Gateway and store, both write flows:

1. Five projects, 45 cards: no type or state name; behind, steps match raw reads.
2. First refresh = 019b + 1 stats per pair (Agile 37 = 36 + 1; Basic, CMMI, Custom 28, Scrum 34: +1 each); idle: 1 list, 0 stats.
3. PR 86: target push shows "1 commit behind" at the next 10-min re-read; Restart merge reruns, note stays; a source push clears it (that pair only).
4. PRs 88, 89 offer Retarget to `main` after 87 completed; 89 changed first: refused; 88 retargeted; deleted target (90): 404, Retarget offered.
5. Weekend review: waiting and due match a Mon-Fri count (25 cases). Fixed: due at end of Friday read "Mon 00:00"; "1 commits". Periods, drafts, optional pass on five projects; tab count = shown cards.
