# Implementation Plan: Tracks per pull request

**Branch**: `038-pr-tracks` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/038-pr-tracks/spec.md`

## Summary

`core/track` stops building a six-station track per work item. Instead it builds an **item track**:

- the item's PRs in FR-003 order, each with `pullRequestStations` (the PR card's own stations, so SC-002 holds by construction);
- the merged count;
- the branch hint (FR-005);
- one **next step** (FR-006, FR-007).

The last station becomes `merged` (FR-002). The sidebar card, the popover and the timeline row read the item track; Details drops its Track section (US3). The UI variants wait for a canvas round.

Order:

1. Core: item track and next step, tested on the five fixture processes.
2. The core consumers: card model, timeline rows, Details.
3. The design round.
4. The UI.

## Technical Context

**Performance Goals**: no request added (FR-010, SC-004). Everything comes from `PullRequestFacts`, `BranchFacts` and the cards that are already read.

**Scale/Scope**: up to about 10 PRs per item. The cards draw at most 3 (FR-004).

## Constitution Check

- I Any process: a Proposed state, the first InProgress state and Completed come from the state category and `firstInProgressState`, never from state names. Pass.
- II Unknown means silent: a PR that hasn't been read isn't drawn. If every PR is unread, the card shows today's "not known" line. An unknown station has no caption. With unknown branch facts there is no hint. Pass.
- IV Budget: no request. Pass.
- VI Pure logic: `itemTrack.ts` and `nextStep.ts` are pure and tested with the fixtures. Pass.
- IX UI: the four `[UI:variant]` rows below. The design task blocks their code.

## Project Structure

```text
src/core/track/
├── stations.ts        # StationId "done" → "merged", STATION_NAMES.merged = "Merged"
├── stationDates.ts    # done → merged
├── track.ts           # pullRequestStations (merged station) and followedPullRequest stay;
│                      # buildTrack and its per-item station rules go
├── itemTrack.ts       # new: PR order (FR-003), open/merged split, branch hint (FR-005), removed, notKnown
└── nextStep.ts        # new: FR-006 ranking, FR-007 reopened, the words
src/core/cards/        # models.ts (card track shape), workItemCard.ts (tone from the next step), pullRequestCard.ts (station id)
src/core/sidebar/viewModel.ts            # trackOf builds item tracks
src/core/timeline/rows.ts, types.ts      # next line and hover from the item track; BARE_STATIONS goes
src/core/details/viewModel.ts, actions.ts # no track (US3); actions call followedPullRequest via targets.ts
src/webview/detailsProtocol.ts           # track field removed
src/webview/protocol.ts                  # PullRequestCardModel.track (old, never filled) removed
src/webview/components/
├── MiniTrack/         # one PR's track labelled "!123", the stack, "2 merged", "+N more", the card caption
├── TrackSteps/        # removed (only Details used it)
├── TrackBars/         # TrackCaption without the "Done" lines; trackText and storyTracks.ts: merged
├── WorkItemCard/, Popover/WorkItemHover.tsx, TimelineRow/   # take the item track
src/webview/timeline/fixtures.ts         # station ids "done" → "merged"
```

Tests that change with the rename: `track.test.ts`, `stations.test.ts`, `trackBars.test.tsx`, `TrackSteps.test.tsx`, `workItemCard.test.ts`, `pullRequestCard.test.ts`, `timeline/viewModel.test.ts`, `sidebar/viewModel.test.ts`, `details` tests. A fixture test covers SC-001: no `done` station and no caption that starts with "Done".

**Structure Decision**: item track and next step are new modules next to `stations.ts`. The PR card and the 027 board read them too, so they don't belong in `cards`.

**UI**:

| Component / screen                       | Path    | Reference                           | States                                                            |
| ---------------------------------------- | ------- | ----------------------------------- | ----------------------------------------------------------------- |
| MiniTrack (stack)                        | variant | new canvas board (design task)      | 1–3 open, +N more, merged only, hint, not known, removed, compact |
| TrackBars / TrackCaption                 | variant | existing stories, "Done" → "Merged" | as today                                                          |
| WorkItemCard, WorkItemHover, TimelineRow | variant | the MiniTrack board                 | your move, in flight, reopened, no next step                      |

The stories are listed under "Components" in the spec. All in both themes at 300 px.

## Decisions

- **Stations of a PR = `pullRequestStations(pr)`** on every PR. SC-002 then holds by construction. Rejected: an item-level branch station per PR, because it would duplicate the PR card's rules.
- **Ranking (FR-006)**: every `yourMove` station of every PR is a candidate, not just the first one per PR. The candidates rank in this order:
  1. fix CI (`ci`);
  2. answer review (`review`);
  3. fix team rule (`pullRequest` "team rule", `readyToMerge` "auto-complete");
  4. complete (`readyToMerge` "ready");
  5. finish;
  6. in flight (each PR's first `inFlight` station).

  Within one kind, FR-003's order decides. Example: PR !A has a team rule and failed CI, PR !B has changes requested. The step is "Fix CI · !A", because a rule's station comes before CI on the track but ranks after it here.

- **Whose move (US2-4)**: the 018/FR-004 rule stays. A PR action is the user's move when the user made the PR (`p.mine`). Finish is the user's move only on an item assigned to them (`isFinish`). The card's stations and its caption therefore never disagree. US2-4 holds for an item that is someone else's and whose PRs are someone else's.
- **Captions**: "Fix CI · !123", "Answer review · !123", "Fix team rule · !123", "Complete · !123", "Finish", "Reopened after merge". An in-flight step gives the station name and its lead, with the PR number: "Review · waiting for votes · !124", "CI · running · !123". Someone else's move uses the station's `detail`. The design round may change these words (see Assumptions in the spec).
- **FR-007** reuses the reopened condition that `buildTrack` checks today: `movedAfterMerge`, a Proposed state or the first InProgress state, and no open PR. It is checked after finish; `isFinish` is already false in that case.
- **`resolvedCountsAsDone`** stays an input. When it is on, a Resolved item counts as Completed: it has no next step and its tone is green.
- **No next step** (a Completed item; a Resolved item past its first state with everything merged; nothing known): no caption. The tone comes from `toneOf` as today: green for Completed, neutral otherwise.
- **Branch hint in the timeline**: a started item with no PR shows its hint in the "next" line with tone `notReached`, as "Branch · no branch yet" does today. When the branch facts are unknown there is no hint (II).
- **Details actions** stop reading `track.followed`. `buildActions` takes the followed PR from `details/targets.ts` (`followedPullRequest`), so the buttons keep 010 R4's choice (see Assumptions in the spec).
- **The station id `done` becomes `merged`** everywhere: PR card, dates, fixtures, stories. Rejected: changing only the label, because the id would keep the old meaning and SC-001 is checked on the ids.

## Data

```ts
interface PrTrack {
  key: string;
  id: number;
  title: string;
  status: "active" | "draft" | "completed";
  stations: Station[]; // pullRequestStations
}
type NextKind =
  | "fixCi"
  | "answerReview"
  | "fixRule"
  | "complete"
  | "finish"
  | "inFlight"
  | "reopened";
interface NextStep {
  kind: NextKind;
  pr?: number;
  text: string;
  yourMove: boolean;
}
interface ItemTrack {
  prs: PrTrack[]; // FR-003 order; known and not abandoned
  open: number; // active + draft
  merged: number; // "2 merged"
  hint?: string; // FR-005: "No branch yet" | "Local branch" | the branch name
  next?: NextStep;
  notKnown?: boolean; // the item links PRs and none has been read
  removed?: boolean;
}
```

The card model has `track: ItemTrack & { more: number }`, with `prs` cut to the open PRs, 3 at most (FR-004). Details gets no track. The timeline's `hover.stations` becomes `hover.track`.

## Checks

1. Sidebar on the test organization: an item with two open PRs at different stations shows two labelled tracks, and the caption names the most urgent action.
2. Bug 62972, or another item reopened after its PR merged: "1 merged", its state and "Reopened after merge", not amber.
3. An item assigned to me, all its PRs merged, still in its first state: "Finish", amber.
4. Details of an item with an active and a merged PR: no Track section; its PR buttons act on 010 R4's PR.
5. The timeline row and its hover match the sidebar card of the same item.
6. Request log (006): the same counts as on `main` for one sidebar refresh and one timeline refresh.
