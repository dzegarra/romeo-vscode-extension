# Feature Specification: PR review events

**Feature Branch**: `052-pr-review-signals`

**Created**: 2026-12-15

**Status**: Draft

**Input**: The owner wants to know what changed in a review conversation without opening each PR. On my PRs: a reviewer posted new comments, the count of open comments changed, or I answered everything and am waiting for the reviewers. On PRs I review: new commits, the author replied to or resolved my comments, or the author is waiting for my feedback. The events also come in while the PRs tab or the sidebar is hidden. This spec also ports the old project's PR notifications and PR status bar items (README's 028, folded in here, owner 2026-12-15).

**Ported from** (old project `vscode-azdo-workitems`): `src/pullRequests/pullRequestNotifier.ts`, `src/views/statusbar/myPullRequestsStatusBar.ts`, `src/views/statusbar/reviewStatusBar.ts`, `src/views/statusbar/statusBarOrder.ts`; rules REVIEW-NOTIF, MYPR-NOTIF, MYPR-OFFER, STATUSBAR-MYPR and the reviews item of `docs/rules/7-status-bar.md`. What changes: FR-009 to FR-012 below. The old Summary view and its "Clean board" row are not ported.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - What changed on my PRs (Priority: P1)

A card of mine (020's "My pull requests") says when reviewers wrote something I haven't seen yet ("2 new comments from Ana"), when the open comments count moved ("Open comments 3 → 4"), when a closed thread was reopened, when a reviewer voted, and when the reviewers changed. When nothing on my side is left, it says "Waiting for reviewers".

**Why this priority**: Comments on my PRs are what most often block me without my knowing.

**Independent Test**: A second identity comments on and votes on my PR on the test organization; after the next poll the card shows both notes; opening the PR from Romeo clears them.

**Acceptance Scenarios**:

1. **Given** my PR with a baseline of 2 open threads, **When** a reviewer opens a third one, **Then** the card shows "1 new comment from <name>" and "Open comments 2 → 3".
2. **Given** that note, **When** I open the PR from Romeo or dismiss the note, **Then** it goes and doesn't come back for the same comments.
3. **Given** every open thread of my PR ends with my reply, **When** the card is drawn, **Then** it shows "Waiting for reviewers".

---

### User Story 2 - What changed on the PRs I review (Priority: P1)

A review card (020's "Waiting for your review") says when the author pushed since my last vote or comment, when someone replied to or resolved a thread of mine, and "Waiting for your feedback" until I vote or comment again.

**Why this priority**: The author waiting on me is the most costly wait on the team, and today it's invisible.

**Independent Test**: I vote -5 on a test PR; the second identity pushes and replies to my thread; after the next poll the review card shows the three notes; voting again clears "Waiting for your feedback".

**Acceptance Scenarios**:

1. **Given** I voted -5, **When** the author pushes, **Then** the card shows "New commits since your review" and "Waiting for your feedback".
2. **Given** an open thread of mine, **When** the author resolves it, **Then** the card shows "1 of your comments resolved".
3. **Given** a review I never voted on nor commented on, **When** the author pushes, **Then** no commit note shows.

---

### User Story 3 - Ready to merge, merged (Priority: P2)

When a PR of mine becomes ready to merge, a notification offers **Complete…**, which runs 008's Complete flow (merge strategy, delete source branch, complete linked work items, then the confirmation). When a PR of mine was completed by someone else or by auto-complete, a notification offers to delete its source branch and to move its linked tasks to a completed state (MYPR-OFFER).

**Why this priority**: Completing a ready PR is the last step people forget; it's the action the old notifier was most used for.

**Independent Test**: Approve my test PR with the second identity until its policies pass: one notification "!12 is ready to merge" with Complete…; pressing it opens the strategy pick.

**Acceptance Scenarios**:

1. **Given** my PR becomes ready and has no auto-complete, **When** the poll sees it, **Then** a notification offers Complete… and Open PR.
2. **Given** I press Complete…, **When** the flow opens, **Then** it's 008's flow with the PR head I was notified about (008/FR-004).
3. **Given** my PR merged by auto-complete, with a linked task not completed and its branch still there, **When** the poll sees it, **Then** one notification offers "Complete tasks + delete branch", "Only complete tasks" and "Open task".

---

### User Story 4 - Review requests (Priority: P2)

I'm told when I'm added as a reviewer, when a review is due soon, and when it's overdue (again every few working hours while it stays overdue). On the first poll of a day, a digest of the reviews waiting replaces those notifications.

**Why this priority**: The review clock (020/FR-006) only helps if I see it.

**Independent Test**: Add me as a required reviewer with the second identity: one notification "You're a required reviewer of !34"; a review past its clock: one "overdue" notification, repeated after the reminder interval.

**Acceptance Scenarios**:

1. **Given** a new required review, **When** the poll sees it, **Then** "You're a required reviewer of !34 by Ana" with Open PR and, when the PR's repository is the open one, Checkout.
2. **Given** an overdue review already notified, **When** `remindOverdueEveryHours` working hours pass, **Then** it's notified again; 0 notifies once.
3. **Given** the first poll of a day with 3 reviews shown, **When** the digest is on, **Then** one digest notification replaces that poll's review notifications.

---

### User Story 5 - Choose where each event goes; status bar (Priority: P2)

A setting decides, for each kind of event, whether it shows a notification, counts in the badges, both, or neither. Two status bar items show "N need you · R ready" for my PRs and "N to review" for reviews, with the most urgent review's time left.

**Why this priority**: People differ in how much interruption they accept; the old project let them choose.

**Independent Test**: Set `newComments` to `both`: a new comment raises a notification and the badge; set it to `none`: only the card note.

**Acceptance Scenarios**:

1. **Given** the defaults, **When** a reviewer comments on my PR, **Then** only the badges count it.
2. **Given** one poll finds more than 3 notifications, **When** they're shown, **Then** one summary notification with a picker replaces them (MYPR-NOTIF-7).
3. **Given** a review due in 3 hours, **When** the status bar draws, **Then** "N to review" has the warning background and its tooltip says the time left.

---

### Edge Cases

- First poll of a PR (new install, new review, new PR): its state becomes the baseline, with no event or notification (REVIEW-NOTIF-1, MYPR-NOTIF-1).
- Events that happened while VS Code was closed are shown at the first poll after it starts.
- Threads not readable: no comment, resolution or waiting note; commits fall back to FR-005's stored commit (constitution II).
- A comment edited without a new reply: no event. My own comments, votes and system threads never count.
- A deleted thread or comment lowers the open count; it's not a new comment.
- A vote reset to 0, an optional reviewer added: not an event (MYPR-NOTIF-3, 4).
- A PR that leaves the lists (completed, abandoned, I approved or declined): one last check, then no more reads; its baseline is dropped.
- Throttling: polling pauses as 006 says (006 story 2).
- A draft PR of mine: no signals, no notifications, no reads by the poll.
- Several VS Code windows: each polls and notifies on its own (FR-013).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001** (baseline): For each covered PR, Romeo MUST keep locally a baseline (for the cards) and a "notified up to" mark (for the notifications): the ids of the text comments seen, the open thread count, the statuses of the text threads, the reviewers with their vote and required flag, the source commit, the PR status, and for reviews the review clock stage notified (due soon, overdue and when). No comment text. A PR's first poll sets both with no event.
- **FR-002** (clearing): The card baseline moves on as `romeo-azdo.pullRequests.events.clearWhen` says: `openOrDismiss` (default; I open the PR from Romeo, from Details, Open in browser or the card, or I dismiss the note), `dismiss` (only the note's dismiss), `nextRead` (each poll). The notified mark moves on at each poll: each event is notified once, except overdue reminders (FR-008).
- **FR-003** (mine): On an active, published PR of mine, the events: **newComments** (text comments by others not in the baseline: count, author names, "from 2 people" when several; not those of a reopened thread); **openCount** (020's count, "old → new"); **reopened** (a thread of mine or others' moved from a resolved status back to active or pending, not by me alone); **vote** (a person reviewer other than me has a vote ≠ 0 different from the baseline); **reviewers** (a required reviewer added, a reviewer removed, declined, or switched required/optional, from the `ReviewersUpdate` threads, API-PR-4, API-PR-12 (1)). The state **waiting for reviewers**: at least one text thread exists and every open thread's last comment is mine, or none is open while no reviewer approved or a reviewer's -5 is answered (FR-006); never notified or counted.
- **FR-004** (reviewing): On a PR I review that 020/FR-005 shows, with my vote neither approved (10, 5) nor declined: **replied** (in a thread I started, someone else wrote after my last comment, by count of threads); **resolved** (a thread of mine left active or pending since the baseline); **newCommits** (FR-005; it replaces 009's "Updated since your vote" line); the state **waiting for my feedback**: I voted or commented, and since my last vote or comment there was a push, or every open thread of mine has a later reply from someone else; it stays until I vote or comment, whatever FR-002 says.
- **FR-005** (commits): "Since my review" is the later of my last vote (my `VoteUpdate` thread, API-PR-12 (6)) and my last comment. A push is a `RefUpdate` system thread published after it (API-PR-13). With no vote or comment of mine, no commit event. When the threads aren't held yet, a source commit different from the baseline's (the list's `lastMergeSourceCommit`, API-PR-7) gives the event.
- **FR-006** (my PRs that need me): A state per active, published PR of mine, ported from STATUSBAR-MYPR-2, 3, with the reasons in this order: rejected (names), waiting for author (names, without an answered -5: a push after that reviewer's latest `VoteUpdate` and no thread of theirs active or pending), conflicts, CI failed or partially succeeded (024's runs), unresolved comments (count known, > 0); else **readyToMerge** (020's ready, with no auto-complete set). The **readyToMerge** event fires when a PR enters that state. Its notification offers Complete… (008 US3's flow, at the source commit of the poll that raised it) and Open PR.
- **FR-007** (merged): **merged** fires when a PR of mine left the active list as completed. Its notification follows MYPR-OFFER-1 to 4, with these changes: "tasks" are the linked work items in the task category (`Microsoft.TaskCategory`) whose state isn't in the Completed or Removed category, moved to the first state of the Completed category of their type (constitution I); "Delete branch" only when the branch is deletable (007 story 4); each button is an explicit write with a revision test (III).
- **FR-008** (review requests): Ported from REVIEW-NOTIF-2 to 9: **requested** (a review shown by 020/FR-005 that wasn't there before), **dueSoon** and **overdue** (020/FR-006's clock), the overdue reminder after `romeo-azdo.reviews.remindOverdueEveryHours` working hours (default 4, 0 = once), **digest** (first poll of a local day with a review shown: one notification of all of them that replaces that poll's review notifications). The state **toReview** is every review shown and not yet approved.
- **FR-009** (routing): `romeo-azdo.pullRequests.alerts` maps each kind to `both`, `notification`, `badge` or `none`. Kinds and defaults: newComments, openCount, reopened, vote, reviewers, replied, resolved, newCommits: `badge`; waitingForFeedback, needsMe, toReview: `badge` (states: `badge` or `none` only); requested, dueSoon, overdue, readyToMerge: `both`; merged, digest: `notification` (`notification` or `none` only). A kind set to `none` still draws its card note. An unknown or missing kind takes its default.
- **FR-010** (badges): The PRs tab label and the Romeo activity bar badge count the PRs that hold at least one badge-routed event or state, each PR once. The activity badge adds this to its other sources, including 024's broken base branch, as 024/FR-013 says; its tooltip has one line per PR ("!123 Fix login: 2 new comments").
- **FR-011** (notifications): One notification per event, grouped per PR (one PR, several events: one notification). More than 3 in one poll: one summary "N pull requests need you" with a picker (MYPR-NOTIF-7). Every notification has Open PR; the other buttons are those of FR-006, FR-007, FR-008 (Checkout on dueSoon, REVIEW-NOTIF-9).
- **FR-012** (status bar): Two items ported from STATUSBAR-MYPR-4 to 8 and the old reviews item: **my PRs** ("$(git-pull-request) N need you · $(git-merge) R ready", error or warning background by its worst reason, tooltip one line per PR with its reasons and its 052 events, click opens the PRs tab) under `romeo-azdo.pullRequests.showInStatusBar` (default on); **reviews** ("N to review", warning background when one is due soon, error when one is overdue, tooltip with each review's time left and its 052 events, click opens the PRs tab) under `romeo-azdo.reviews.showInStatusBar` (default on). Hidden at 0. Order with the other items: STATUSBAR-ORDER-1, without the items Romeo doesn't have.
- **FR-013** (poll): Every `romeo-azdo.pullRequests.events.pollMinutes` minutes (default 10, minimum 5, 0 = off: threads read only as 019b/FR-004 says, and notifications only from what the sidebar reads), while VS Code is connected, focused or not, sidebar open or closed, Romeo MUST read the PR lists and the threads of the PRs FR-003 and FR-004 cover. While on, this poll is the threads' 10-minute re-read (019b/FR-004), not a second one. Each window polls on its own: with two windows, the requests and the notifications double (a shared state across windows is a later spec).
- **FR-014** (cards): The notes MUST be drawn as PullRequestCard notes in the approved board: mine after Next, reviews with 020's review notes (they replace 020's "answered" mark). A "new" note has a dismiss control, except when `clearWhen` is `nextRead`. A compact card shows one dot (blue for new notes, amber when waiting for my feedback is all it holds, none for waiting for reviewers alone) with its native tooltip (`title`: a webview tooltip cannot leave the sidebar) listing only the events, one per line, each ending with a period. The PRs tab label shows FR-010's count alone in the accent colour, capped at 9+, in place of the "reviews · mine" counts.
- **FR-015** (requests): Per poll and window: the one list of the project's active PRs (008 and 009 share it), 1 thread read per covered PR, 019b/FR-008's read of my completed PRs only when an active one of mine left the list, and the policy evaluations of a PR of mine only when its policy key changed (019b/FR-002), so needs me and ready hold while hidden. Nothing else of the sidebar cycle (no age-driven evaluation reads, no work items). CI reasons use 024's runs, which 024 already reads; the review clock uses the team's working time already held (009). For example, 6 of my PRs and 4 reviews: 11 requests every 10 minutes, 66 an hour. Events, routing, badges, notifications, status bar: 0. The merged offer's reads (linked items, their states) and writes: only on a button.
- **FR-016** (amended specs): The implement commit MUST edit in place 019b/FR-004 and FR-007 and 006/FR-006 (the poll of FR-013 runs while the sidebar is hidden; its visible surface is the activity bar badge and the status bar), 010 story 1 scenario 6 (the PRs tab count) and 009's "Updated since your vote" (FR-004).

### Key Entities

- **PR record**: one per organization and PR: the card baseline and the notified mark (FR-001), and when each was set. Dropped after the PR's last check.
- **PR events**: for one PR: the events of FR-003 to FR-008 since a mark, and its states (waiting for reviewers, waiting for my feedback, needs me, ready, to review). Pure.

### UI pieces

- **PullRequestCard** `[UI:variant]`: the notes, dismiss, the compact dot. Canvas round before code. Stories: each note, several at once, dismissed, both waiting states, compact, threads unknown; dark and light, 300 px.
- **PRs tab label** `[UI:variant]`: the count next to the tab name, in the same canvas round.
- Activity badge, notifications, the two status bar items, the Complete… quick picks (008): VS Code's own; `[UI:port]` for the status bar items (the old items are the reference); no canvas.

## Success Criteria _(mandatory)_

- **SC-001**: A comment, resolution, vote or push on a covered PR shows on its card within one poll interval (default 10 min), sidebar open or closed.
- **SC-002**: No event is shown for something I did myself, nor on a PR's first poll (constitution II).
- **SC-003**: With the defaults, one window makes at most one thread read per covered PR per interval, and no more requests with the PRs tab shown than hidden.
- **SC-004**: A ready PR of mine can be completed from its notification in the same steps as from its card.
- **SC-005**: Each event is notified at most once per window, except overdue reminders.

## Assumptions

- "Someone else" is any other person, not only the PR's author.
- "Open" is active or pending (020's count); "resolved" is any other status of a text thread.
- Opening a PR straight in the Azure DevOps web page isn't seen by Romeo; with `openOrDismiss` its note then lasts until dismissed.
- The records live in the extension's global state, so they follow the user across workspaces of the same organization; two windows still each notify (FR-013).
- Pushes other than `reason: push` (force push) are assumed to add a `RefUpdate` thread too; to verify during implement (API-PR-13 only saw push).
