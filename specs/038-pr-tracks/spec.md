# Feature Specification: Tracks per pull request

**Feature Branch**: `038-pr-tracks`

**Created**: 2026-12-08

**Status**: Draft

**Input**: Owner decision (2026-12-08): the stations (Branch, PR, CI, Review, Ready, Done) stop placing a work item. A work item shows one track per pull request, its own progress is its state, and its next step is the most urgent action across its PRs and its state. Comes before the Track board (027), whose columns will be the work item's state.

## Why

Today a work item has one track (018/FR-004). The track follows one pull request, the "followed" one (010 research R4), and shows "+N PRs" for the rest. Done comes from the state category. This breaks in two ways:

- An item with several PRs is at several stations at once, and one track can't say so.
- An item sent back after its PR merged (bug 62972, reopened by a tester) keeps every station passed. The "moved after merge" rule (owner, 2026-12-08, already in `core/sidebar/finish.ts`) stops the false "Done · your move", but the track still can't show the new work.

The pipeline (branch → PR → CI → review → ready → merged) belongs to one pull request. Each team configures the work item's lifecycle in its Azure states, and that lifecycle can go backwards. This spec stops mixing the two.

**Not changed**: the PR card's track (`pullRequestStations`) apart from its last station's name (FR-002); the Now queue and its verbs (010); the finish rule (010 research R3, with the moved-after-merge rule); what is read and when.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - A track for each open pull request (Priority: P1)

On a work item card (sidebar, timeline hover, work item popover), the user sees one small track per open pull request of the item. Merged PRs are a short note. That way an item with two PRs at different stages reads correctly.

**Why this priority**: it fixes the wrong picture for items with several PRs, and the Track board (027) builds its cards on it.

**Independent Test**: a card with one active PR whose CI failed and one draft PR shows two tracks with the PR number on each. A card whose PRs are all merged shows "2 merged" and no track.

**Acceptance Scenarios**:

1. **Given** an item with PRs !123 (active, CI failed) and !124 (draft), **When** the card is drawn, **Then** it shows two tracks: !123 with CI as the user's move, !124 with Pull request in flight ("draft").
2. **Given** an item with one active PR and two merged ones, **When** the card is drawn, **Then** it shows one track and the note "2 merged".
3. **Given** an item whose only PR is merged, **When** the card is drawn, **Then** it shows "1 merged" and no track.
4. **Given** bug 62972 (ReOpened, its only PR merged before the reopen), **When** the card is drawn, **Then** it shows "1 merged" and its state "ReOpened", and nothing on it says Done.

---

### User Story 2 - The next step is the most urgent action (Priority: P1)

The card's tone (your move, in flight) and its next-step caption (sidebar card, timeline row) come from the most urgent action across the item's PRs and its state. The first station of a single track no longer decides them.

**Why this priority**: the caption is the reason stations existed: it tells the user what to do next. It has to stay right with several PRs and after a reopen.

**Independent Test**: an item with !123 (CI failed, mine) and !124 (waiting for votes) has the caption "Fix CI · !123" and the your-move tone.

**Acceptance Scenarios**:

1. **Given** an item with !123 (changes requested, mine) and !124 (ready, mine), **When** the caption is built, **Then** it is the action that comes first in the action order (FR-006), with its PR number.
2. **Given** an item whose PRs are all merged and that passes the finish rule, **When** the caption is built, **Then** it says "Finish" with the your-move tone.
3. **Given** an item moved back to a starting state after its last merge, **When** the caption is built, **Then** it says "Reopened after merge", with no your-move tone.
4. **Given** an item that isn't assigned to the user, **When** the caption is built, **Then** no action is the user's move (018/FR-004 rule kept).

---

### User Story 3 - The Details panel drops its Track section (Priority: P2)

The Details panel no longer draws a track (owner, 2026-12-08). The old project's PR timeline (each PR's history, with the Sprint timeline's PR rows) takes its place in a later spec.

**Why this priority**: a work item's track no longer exists; the panel must not keep the old one.

**Independent Test**: an item with an active and a merged PR opens with no Track section, and its PR buttons still act on 010 R4's PR.

**Acceptance Scenarios**:

1. **Given** an item with linked PRs, **When** the panel opens, **Then** there is no Track section.
2. **Given** an item with several PRs, **When** the panel's PR actions are built, **Then** they act on the PR that 010 R4 picks.

### Edge Cases

- A linked PR not yet read: its track isn't drawn and the card adds no "not known" claim (constitution II). If every PR is unread, the card shows today's "not known" line.
- An abandoned PR: never drawn, never counted.
- A PR linked to a task row of the item: it counts as the item's own (010 research R4).
- An item not yet started and with no PR: no track and no hint.
- A Removed item: no track; the card says "removed" as today.
- An item with more open PRs than fit (FR-004): the first ones are drawn, then "+N more".

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A work item has no station of its own. The six stations describe one pull request. The work item's progress is its state and its state category, which the card already shows.
- **FR-002**: The last station is **Merged**, passed when the PR is completed. It replaces "Done" on every track, PR cards included. The other five stations and their rules stay as 018/FR-004 and 025 define them.
- **FR-003**: The PRs of an item are those linked to it and to its task rows (010 research R4), without abandoned ones. Order: active before draft before completed; among equals, the PR of the repository open in VS Code first, then the most recent.
- **FR-004**: A card (sidebar, timeline hover, work item popover, later the Track board) draws one compact track per active or draft PR, at most 3, then "+N more". Each track names its PR ("!123"). Completed PRs are only counted ("2 merged"). The Details panel draws no track (US3).
- **FR-005**: A started item (category InProgress or Resolved) with no PR shows a one-line branch hint instead of a track: "No branch yet", "Local branch" or the pushed branch's name, from the same facts as today (story 3.1 of 018). An item not started shows nothing.
- **FR-006**: **Next step**: the most urgent action across the item's PRs and its state, in this order:
  - the user's moves on their own PRs: fix CI, answer changes requested, fix a team rule (025), complete a ready PR;
  - then finish (010 research R3);
  - then anything in flight (CI running, waiting for votes, someone else's move).

  Within one kind, FR-003's order decides. The caption names the action and the PR ("Fix CI · !123"). The card's tone is your move when that action is the user's, otherwise in flight.

- **FR-007**: An item moved back to a Proposed state or its type's first InProgress state after its last merge (the moved-after-merge rule) has the caption "Reopened after merge" in the warning tone (amber, not the user's move), unless one of its PRs is open. In that case FR-006 applies.
- **FR-008**: The timeline row's "next" line (014) and its hover use FR-004 and FR-006. A row with no next step shows no line, as today.
- **FR-009**: The Track board (027) builds on this spec: its columns are the work item's state, and its cards use FR-004 and FR-006. This spec doesn't build the board.
- **FR-010**: No new request: everything comes from the PR facts, branch facts and work items already read (constitution IV).

### Components

- **MiniTrack** (variant): only its compact form stays. A work item card draws one quiet row per open PR: "!123", the compact MiniTrack, the station name; then the caption with "2 merged" and "+N more".
- **TrackBars**: the PR card's track. "Done" becomes "Merged"; the "Done · removed" and "Done · PR merged, every task done" lines go away.
- **TrackSteps**: removed with the Details Track section (US3).
- Not-reached stations use a new token `--station-idle` (bg + fg 35 %), so they show on the card surface.
- **WorkItemCard**, **WorkItemHover**, **TimelineRow**: take the stack and the new caption.
- Stories to add: one open PR; two open PRs at different stations; open + merged; only merged; reopened after merge; no PR with each branch hint; more than 3 open PRs. All in both themes at 300 px.

### Key Entities

- **PR track**: the six stations of one pull request, its number and title, and whether it is open or merged.
- **Next step**: one action (kind, PR or "finish"), its words and whether it's the user's move.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: On the five fixture processes, no work item card, popover, Details panel or timeline row shows a "Done" station or the caption "Done · …".
- **SC-002**: An item with N open PRs (N ≤ 3) shows N tracks, and each track's stations match the PR card of the same PR.
- **SC-003**: Bug 62972's case (Proposed state, PR merged before the last state change) shows "Reopened after merge" in the warning tone and never "your move".
- **SC-004**: Building the sidebar or the timeline sends no more requests than before (the request log of 006 shows the same counts).

## Assumptions

- `[UI:variant]`: MiniTrack, TrackBars on the PR card and the card's track area get canvas designs (`/ui-design`) and the owner's approval before any UI code.
- 018's "+N PRs" note and the "followed PR" go away. The followed PR stays only where something else uses it (PR filter "main PR", 010 R4).
- The words of the captions ("Fix CI", "Answer review", "Complete", "Finish", "Reopened after merge") are a starting point and the design round may change them.
