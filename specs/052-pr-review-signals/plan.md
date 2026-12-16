# Implementation Plan: PR review events

**Branch**: `052-pr-review-signals` | **Date**: 2026-12-15 | **Spec**: [spec.md](spec.md)

## Summary

A pure module turns each PR's threads, PR answer, held evaluations, CI runs and stored record into events and states (FR-001 to FR-008), ported from the old `pullRequestNotifier` (`detectEvents`, `detectReviewEvents`) and generalized. A new store keeps the records in the global state, runs the poll (FR-013) through a new read method of `PullRequestStore`, and routes each event by kind (FR-009) to the cards, the badges, notifications and the two ported status bar items.

## Technical Context

Shared stack: docs/architecture.md. No new dependency.

**Performance Goals**: FR-015: 1 + N per poll and window (N = PRs covered), default every 10 min, plus an evaluation read only on a policy key change and a completed-PR read only when one of mine left the list. With the PRs tab shown, the poll replaces 019b's 10-minute thread re-read (SC-003).

**Scale/Scope**: one project; typically 0–20 PRs covered.

## Constitution Check

- I Any process: the merged offer uses the task category and the Completed and Removed state categories (FR-007), never "Task" or "Done". Pass.
- II Unknown means silent: no threads means no comment or waiting event; evaluations unknown means no ready event; a PR's first poll sets the record with no event. Pass.
- III Read first: writes only from notification buttons (Complete… through 008's confirmed flow; complete tasks and delete branch with a revision test). Pass.
- IV Request budget: **exception**: the poll runs while the sidebar is hidden (Complexity Tracking). Its visible surfaces are the activity badge and the status bar.
- V Verified facts: API-PR-4, 7, 12, 13. The `ReviewersUpdate` properties (added, removed, declined, required changed: API-PR-12) and the force push (API-PR-13: iteration `reason: push`, a `RefUpdate` thread with `CodeReviewRefNewCommitsCount` 0) are recorded in `test/fixtures/agile/reviews/`. Not verified: a normal push's `CodeReviewRefNewCommitsCount`.
- VI Pure logic: `src/core/pullRequests/events.ts` and `routing.ts`, tested with recorded threads (`test/fixtures/agile/reviews/`) plus new recordings.
- VII Secrets: the record holds ids, counts, statuses, votes, a commit id and dates; no comment text. Pass.
- IX UI: two webview variants with a blocking design task (`/ui-design`, owner approval); the status bar items are a faithful `[UI:port]`.

## Project Structure

```text
src/
├── core/pullRequests/events.ts          # NEW pure: record, events of FR-003..008, states, first-poll rule (+ test)
├── core/pullRequests/routing.ts         # NEW pure: kinds, defaults, settings → per-PR badge / notification lists (+ test)
├── core/pullRequests/statusBarModels.ts # NEW pure, port of the two old status bar models (+ test)
├── core/sidebar/prs.ts                  # card notes; tab count
├── store/pullRequestStore.ts            # NEW poll(): list, threads of covered PRs, evaluations on key change, completed on leave
├── store/prEventsStore.ts              # NEW records (global state), timer, open / dismiss, events per poll (+ test)
├── vscode/prNotifier.ts                 # NEW notifications, summary picker, buttons (+ test)
├── vscode/prStatusBar.ts                # NEW port of myPullRequestsStatusBar + reviewStatusBar (+ test)
├── commands/menu.ts, pullRequests.ts    # mark opened; Complete… from a notification; dismiss command
├── extension.ts                         # wiring; badge source "prs"
└── webview/
    ├── components/PullRequestCard/      # notes, dismiss, compact dot (stories)
    └── myWork/App.tsx, PrsTab.tsx       # tab count, dismiss message
package.json                             # settings, command
specs/019b…, specs/006…, specs/README.md # FR-016 edits
```

**Structure Decision**: The events are pure next to `facts.ts` and `reviewNotes.ts` (whose `myComments` and `latestVoteMoment` they absorb). The poll lives in its own store because it outlives the sidebar's visibility, while `PullRequestStore` reads only when asked (010/FR-011). Notifications and status bar are thin VS Code wrappers over pure models.

**UI**:

| Component / screen                           | Path    | Reference                                                          | States                                                                                           |
| -------------------------------------------- | ------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| PullRequestCard: notes, dismiss, compact dot | variant | PullRequestCard's approved board + new canvas round (`/ui-design`) | each note, several, dismissed, both waiting states, compact, threads unknown; dark/light, 300 px |
| PRs tab label count                          | variant | the sidebar tab bar's board + the same canvas round                | 0, 1, 9+                                                                                         |
| My PRs / reviews status bar items            | port    | old `myPullRequestsStatusBar.ts`, `reviewStatusBar.ts`             | hidden at 0; error, warning, default backgrounds                                                 |
| Notifications, summary picker                | port    | old `pullRequestNotifier.ts`                                       | one PR, several events, summary (> 3)                                                            |

## Decisions

- **Poll path**: `PullRequestStore.poll(covered)` reads the active list, the threads past the poll age of the covered PRs, the evaluations of my PRs whose policy key moved, and 019b/FR-008's completed read; all into the same held parts, so the cards use them at once. Rejected: running the sidebar refresh while hidden (work items, age-driven evaluations).
- **Tab-shown re-read**: while `pollMinutes > 0`, the store's 10-minute thread TTL under `prsTabVisible` is off and the poll is the only age-driven thread re-read; at 0 the 019b behaviour stays.
- **Timer**: one `setInterval` in `prEventsStore`, started on connect, restarted on a `pollMinutes` change, paused while the gateway reports throttling. Focus ignored (owner).
- **Records**: `prEvents:<org>` in the global state, a map `"<repoId>/<prId>"` → record, lowercase like `seenKey`. Read just before comparing and written right after (as the old notifier did), so a write failure only delays events to the next poll. No cross-window lease (FR-013).
- **Two marks**: events for the cards are computed against `card`; events to notify against `notified`. A poll moves `notified` to the current state after routing; `card` moves on open, dismiss or (with `nextRead`) each poll.
- **"Opened"**: `romeo-azdo.openPullRequest`, Open in browser on a PR target, opening a PR in Details and the notification's Open PR call `prEvents.opened(key)`.
- **Ready event**: fires on the transition to 020's `ready` (status.ts `statusId: "ready"`) with no auto-complete; Complete… calls `romeo-azdo.completePullRequest` with the PR key and the source commit of the poll, so 008/FR-004's "head the user saw" refusal applies.
- **Merged offer**: the linked work items come from `pullRequestWorkItemIds` (one read, on the button press only) and the states from the process model already held (002); the state write goes through the existing work item writer with its revision test.
- **Reviewers event**: from new `ReviewersUpdate` threads not by me (MYPR-NOTIF-4); with no thread explaining it, a reviewer list different from the record.
- **Badge**: `ActivityBadge.set("prs", count, lines)` next to 024's `branches` and 025's `rules`; a PR counts once (FR-010).
- **Summary**: more than 3 notifications in a poll → one notification with "Show" opening a QuickPick of the events (MYPR-NOTIF-7).
- **Compact card**: one dot with the notes in its native tooltip (`title`: a webview tooltip cannot leave the sidebar); dismiss through the card menu's "Dismiss events".

## Data

```ts
type EventKind =
  | "newComments"
  | "openCount"
  | "reopened"
  | "vote"
  | "reviewers"
  | "readyToMerge"
  | "merged"
  | "replied"
  | "resolved"
  | "newCommits"
  | "requested"
  | "dueSoon"
  | "overdue"
  | "digest";
type StateKind = "needsMe" | "toReview" | "waitingForFeedback" | "waitingForReviewers";
type Route = "both" | "notification" | "badge" | "none";

interface PrMark {
  commentIds: string[]; // "<threadId>:<commentId>", text, by others
  openCount: number;
  threadStatus: Record<number, string>; // text threads
  votes: Record<string, { vote: number; required: boolean }>;
  sourceCommit?: string;
  status: "active" | "completed" | "abandoned";
  ready: boolean;
  clock?: { stage: "dueSoon" | "overdue"; at: string };
  at: string;
}
interface PrRecord {
  card: PrMark;
  notified: PrMark;
  lastDigestDay?: string;
}
```

Card model: `PullRequestCardModel.events?: { notes: EventNote[]; dismissible: boolean }`; `reviewNotes.myComments.replied` goes (replaced by the `replied` note).

## Messages

- Page → host: `{ type: "dismissPrEvents", key }`. Host → page: `SidebarViewModel.prs.eventCount`.
- Settings: `romeo-azdo.pullRequests.events.clearWhen` (`openOrDismiss` | `dismiss` | `nextRead`); `romeo-azdo.pullRequests.events.pollMinutes` (10, min 5, 0 = off); `romeo-azdo.pullRequests.alerts` (object kind → route, FR-009 defaults); `romeo-azdo.pullRequests.showInStatusBar` (true); `romeo-azdo.reviews.showInStatusBar` (true); `romeo-azdo.reviews.remindOverdueEveryHours` (4, 0 = once).
- Command: `romeo-azdo.pullRequests.dismissEvents` (card menu, PR target).

## Checks

1. Second identity comments and votes on my PR, sidebar closed: within 10 min the badge counts 1 and the card shows both notes; opening it from Romeo clears them.
2. I vote -5, the second identity force-pushes and replies: new commits, replied, waiting for my feedback; record the `RefUpdate` (API-PR-13); voting clears waiting.
3. Approvals make my PR ready: one notification; Complete… opens 008's strategy and options picks.
4. My PR merged by auto-complete with an open linked task: the offer completes the task and deletes the branch.
5. Added as required reviewer: "requested"; a review past its clock: overdue, repeated after 4 working hours; next day's first poll: the digest.
6. Request log over 30 min, tab shown then sidebar closed: 1 list + 1 thread read per covered PR per poll in both.

## Complexity Tracking

| Violation                                            | Why Needed                                                                                         | Simpler Alternative Rejected Because                                                                  |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| IV: reads while no view is visible (also 006/FR-006) | Events and notifications while working in the editor (US5); badge and status bar are their surface | Reading only while the PRs tab is shown shows nothing when it's needed most; capped at 1 + N per poll |
