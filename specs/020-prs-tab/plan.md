# Implementation Plan: Sidebar: PRs tab

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

## Summary

Port the old PrPanels onto 018's PullRequestCard: two boxes with head counts, an options row and a layout each; pure models for Next, behind and retarget, the review clock, the review notes and the completed PR phases in `src/core/`; two confirmed writes (Restart merge, Retarget) wired into 017's menu and the card; one new read (branch stats) on 019b's keyed freshness.

## Technical Context

**Requests** (FR-012): first refresh = today's pin (26, `src/store/myWorkStore.test.ts`) + 1 branch-stats read per repository and target of my active PRs (API-GIT-5, without `name`: every branch against that target in one request); the fixture's new pin is set by the test. Again only when a source commit of those PRs changes, or after 10 min while the PRs tab is shown (019b `CachedPart`, key = the source commits). Completed PR threads: once per completed PR shown, kept (a closed PR cannot change). Writes: click only, 1 re-read + 1 PATCH each. Notes, clock, Next, periods: 0 (held policies, threads, links, reviewers).

## Constitution Check

- I: Next and notes read policy evaluations by their generic shape (blocking, status, type id of the three reviewer policies shared by every project); items to verify by category ids (`Microsoft.RequirementCategory`, `Microsoft.BugCategory`); base branch from the repository, no branch name in code.
- II: unknown evaluations: no Next, no "completes it"; unknown threads: no mini timeline, no comment note; unknown stats or base: no behind or retarget note; no working days: Mon–Fri.
- III: two writes, each confirmed, revision-tested (FR-004), never in the background.
- IV: FR-012. V: Restart merge (`PATCH { mergeStatus: "queued" }`) is not verified: check 4 records it as an API fact before it ships; Retarget is API-PR-11; branch stats API-GIT-5.
- VI: `next.ts`, `behind.ts`, `retarget.ts`, `clock.ts`, `reviewNotes.ts`, `phases.ts` pure, tested on the four fixtures.
- IX: every UI row needs an approved `/ui-design` board before its view code.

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
src/webview/components/              PrBox, PeriodSelect, LayoutToggle, PhaseTimeline (ports); PullRequestCard
package.json                         settings, menu entries
```

**UI** (paths `[UI:…]`; `sb/` = old `src/views/sidebar/webview/components/`; "hist." = that file in the old commit before "Using WorkItemCard and PullRequestCard in the sidebar"):

- PrBox [UI:port] (`sb/PrPanels.tsx` Panel): title · count, sub line (overdue, due soon, N hidden), options row; loading, empty, failed with Retry
- Show optional / drafts, "Optional" divider [UI:port] (`sb/PrPanels.tsx` ReviewList)
- PeriodSelect [UI:port] (`sb/PrPanels.tsx` PeriodSelect): Reviewed, Completed
- Layout per box [UI:port] (`sb/PrPanels.tsx` LayoutButton, old LayoutToggle)
- PullRequestCard Next line [UI:variant] (018; old `pullRequests/pullRequestCard.ts` `next`): ready, auto, blocked, unknown
- Behind + Restart merge, retarget + Retarget notes [UI:variant] (hist. `sb/MyPullRequestCard.tsx` Notes, Warnings): busy, refused
- Review clock row [UI:port] (old `webview-shared/components/PullRequestCard` Clock): fresh, due soon, overdue, CI running
- Review notes [UI:variant] (old PullRequestCard notes, hist. `sb/ReviewCard.tsx`)
- PhaseTimeline [UI:port] (hist. `sb/MyPullRequestCard.tsx` PhaseTimeline): completed card; no threads: hidden

## Logic ported (old `src/` → new)

- `pullRequests/myPullRequestSteps.ts` (nextStep, feedbackReviewers, countApprovals, lacksFirstApproval) → `core/pullRequests/next.ts`.
- `pullRequests/myPullRequests.ts` (behindCount, isCompletedWithin, completedWindowMs, phaseTotals) → `behind.ts`, `prs.ts`; `myPullRequestsWatcher.ts` behind cache → store part (019b freshness).
- `pullRequests/myPullRequestWarnings.ts` (retargetWarnings) → `retarget.ts`; `commands/retargetPullRequest.ts`, `commands/restartPullRequestMerge.ts`, `azdo/azdoPullRequests.ts` (restartPullRequestMerge) → commands and endpoints.
- `pullRequests/reviewRequests.ts` (splitOptional, waitingMs, timeLeftMs, reviewUrgency, countLate), `reviewDue.ts` (describeDue, bar texts), `rules/workingTime.ts` → `core/reviews/clock.ts`.
- `pullRequests/reviewCard.ts` (approvalCompletes, myCommentsLine, workItemsToVerify, AUTO_COMPLETE note), `reviewThreads.ts` → `reviewNotes.ts`.
- `pullRequests/reviewedRequests.ts` (ReviewedPeriod, listsClosedReviews) → `prs.ts`.
- `pullRequests/pullRequestPhases.ts`, `phaseLayout.ts`, `pullRequestTimeline.ts` (pullRequestStamps, sentBackAt) → `phases.ts`, `phaseLayout.ts`.
- Generalized: fixed types to verify → categories; hours settings → `overdueAfterDays` (Q1); base branch setting → repository default (Q3); periods ≤ 14 days (Q2).
- Not ported: per-box "Check now"; team-rule warnings and size cautions (023); notifications, status bar (026); CI foot (022); open criteria on checkout.

## Decisions

- Next: the old join of steps; "Fix the warnings" waits for 023.
- Behind by one stats read per (repository, target) (the source branch's row); rejected the old read per PR.
- Clock: due = publication + `overdueAfterDays` × 24 h of working time (old `addWorkingMs`), due soon from 24 h before; overdue bar full red; no clock while a PR CI run is queued or running (old PRCARD-3).
- Retarget re-reads the PR (`pullRequestById`) and refuses when `targetRefName` or `lastMergeSourceCommit` differ from the shown ones; Restart merge the same test on the source commit.
- Layout per box in `UiState` (Q4), like 019's density; the box layout replaces the tab-level density in the PRs tab.
- Phases from held threads; a completed PR's read once per session.

## Data

```ts
type Period = "hidden" | "day" | "week" | "fortnight"; // Reviewed adds "active"
// PrBoxModel: title, count, overdue?, dueSoon?, hidden? { drafts, completed, optional }, cards | loading | failed
// PullRequestCardModel adds: next?, behind? { count, target }, retarget? { reason, base },
//   clock? { pct, tone, at }, notes?: string[], verify?: number[], phases? { segments, events, total }
// UiState adds: prLayout?: { reviews?: Density; mine?: Density }
```

## Messages

- Settings: `romeo-azdo.reviews.includeOptional` (false), `romeo-azdo.reviews.reviewedPeriod` ("hidden"), `romeo-azdo.pullRequests.completedPeriod` ("day"), `romeo-azdo.pullRequests.showDrafts` (true).
- Page → host: `setPrOption { key, value }` (writes the setting); `restartMerge { key }`, `retarget { key }`; `openWorkItem` reused for "to verify".
- Commands: `romeo-azdo.restartPullRequestMerge`, `romeo-azdo.retargetPullRequest`; 017 menu flags `canRestartMerge`, `canRetarget`.

## Checks

1. Four projects: Next and notes name no type or state; items to verify are requirement and bug level items.
2. Request log: first refresh = pin + 1 stats read per repository and target; idle second refresh 0 more.
3. Push to a PR's target: "1 commit behind"; Restart merge, confirm: the merge reruns, the note leaves.
4. Restart merge on the test org: record the answer as an API fact (constitution V).
5. Complete a base PR: the stacked PR offers Retarget; change its target in the web first: Retarget refuses.
6. A review over a weekend: clock and due agree with the working days.
