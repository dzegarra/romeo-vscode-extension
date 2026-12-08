---
description: "Tasks for 038 Tracks per pull request"
---

# Tasks: Tracks per pull request

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: unit tests of the core modules and the stories are part of the tasks (the repo's checks need them).

Tasks cite the spec (FR-xxx) and the plan (Decisions, Data) instead of restating them. Checks per task: `npm run test`, `npm run lint`, type check, `npx oxfmt <changed files>`.

## Phase 1: Foundational (core, blocks every story)

- [x] T001 Rename the station id `done` → `merged`, name "Merged" (FR-002): `src/core/track/stations.ts`, `stationDates.ts`, `track.ts` (`pullRequestStations`), `cards/pullRequestCard.ts`, `webview/timeline/fixtures.ts`, `TrackBars/trackText.ts`, `TrackBars/storyTracks.ts`, and the tests and stories that name it (plan Structure). `buildTrack` keeps compiling until T012.
- [x] T002 [P] Add `src/core/track/itemTrack.ts` with `ItemTrack` and `PrTrack` (plan Data): the item's PRs as FR-003 orders them (abandoned out, unread out), open and merged counts, the FR-005 hint (none when branch facts are unknown), `removed`, `notKnown`. Reuse `followedPullRequest`'s repo-open test and `recent`. Tests in `itemTrack.test.ts`: US1 scenarios 1–4, the edge cases of the spec.
- [x] T003 Add `src/core/track/nextStep.ts` (plan Decisions: ranking, whose move, captions, reopened, `resolvedCountsAsDone`). Every `yourMove` station of every PR is a candidate; ranks fix CI, answer review, fix team rule, complete, finish (`isFinish`), in flight; FR-003 order breaks ties; FR-007 uses `movedAfterMerge`. Tests in `nextStep.test.ts`: US2 scenarios 1–4, a PR with a rule and failed CI against one with changes requested, the five fixture processes. Depends on T002.

**Checkpoint**: the core gives an `ItemTrack` with its `NextStep`; nothing reads it yet.

---

## Phase 2: User Story 1 - A track for each open pull request (P1) 🎯 MVP

**Goal**: the cards show one track per open PR and a note for the merged ones (FR-001, FR-004).

**Independent Test**: a card with an active PR (CI failed) and a draft PR shows two tracks with their numbers; a card with only merged PRs shows "N merged" and no track.

- [x] T004 [US1] Card model: `src/core/cards/models.ts` (`track: ItemTrack & { more }`, prs cut to the open ones, 3 at most), `workItemCard.ts` (`yourMove`, `inFlight` and tone from `next`; `card.track` carries the cut item track), `src/core/sidebar/viewModel.ts` (`trackOf` builds item tracks; the unread case keeps `UNREAD_TRACK` semantics). Update `workItemCard.test.ts` and `sidebar/viewModel.test.ts`.
- [x] T005 [US1] [UI:variant] Design the MiniTrack stack on the canvas with `/ui-design` (the `ui-designer` agent, Opus): one PR's track with its "!123" label, a stack of up to 3, "2 merged", "+N more", the branch hint, not known, removed, compact; plus the card caption (FR-006 words) and the reopened state. Owner approves; record the board and canvas link here. 300 px, dark theme. Approved 2026-12-08: board "Tracks on cards (038)" (`tracks-on-cards.dc.html`), page Sprint sidebar, <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>. The PR card uses TrackBars; work item cards (normal, compact), hover and timeline use one quiet row per open PR (id + compact MiniTrack + station name) and one caption; reopened in the warning colour; not-reached bars use the new token `--station-idle` (bg + fg 35 %). FR-007/SC-003 edited in chat 3 (reopened = warning tone, not the user's move).
- [x] T006 [US1] [UI:variant] MiniTrack keeps only its compact form (`src/webview/components/MiniTrack/`); `WorkItemCard/WorkItemCard.tsx` (full and compact faces) and `Popover/WorkItemHover.tsx` draw one row per open PR (id + compact MiniTrack + station name) and the caption; the PR card takes `TrackBars`; add `--station-idle` to `design/tokens.ts` and use it for not-reached bars; `TrackBars/TrackCaption.tsx` loses the "Done" lines. Stories for the seven cases of the spec's Components list. Depends on T004, T005. Reference: T005's board. Self-check: ui-check

**Checkpoint**: sidebar cards and the popover show one track per open PR.

---

## Phase 3: User Story 2 - The next step is the most urgent action (P1)

**Goal**: caption and tone of the card, and the timeline's next line, come from `ItemTrack.next` (FR-006, FR-007, FR-008).

**Independent Test**: an item with !123 (CI failed, mine) and !124 (waiting for votes) says "Fix CI · !123" in the your-move tone.

- [x] T007 [US2] Timeline: `src/core/timeline/rows.ts` and `types.ts` build the next line, its tone and `hover.track` from the item track (the branch hint is the next line with tone `notReached`, plan Decisions); drop `BARE_STATIONS`. Update `timeline/viewModel.test.ts` and the timeline fixtures. Depends on T003.
- [x] T008 [US2] [UI:variant] Take `hover.track` in `src/webview/components/TimelineRow/` and its hover (`WorkItemHover` is done in T006); a stories pass for your move, in flight and reopened. Reference: T005's board. Self-check: ui-check. Depends on T006, T007.

**Checkpoint**: the sidebar and the timeline agree on the next step of every item.

---

## Phase 4: User Story 3 - The Details panel drops its Track section (P2)

**Goal**: Details draws no track (owner, 2026-12-08); the old project's PR timeline comes in a later spec.

**Independent Test**: an item with an active and a merged PR opens with no Track section; its PR buttons act on 010 R4's PR.

- [x] T009 [US3] Details core: `src/core/details/viewModel.ts` builds the full item track (all PRs of FR-003, not cut); `actions.ts` takes the followed PR from `details/targets.ts` instead of `track.followed` (plan Decisions); `webview/detailsProtocol.ts` `Track` → `ItemTrack`. Remove the unused `track?: Track` of `PullRequestCardModel` in `webview/protocol.ts`. Update the details tests. Depends on T002.
- [x] T010 [US3] Dropped (owner, 2026-12-08): no TrackSteps design; its exploration board was removed from the canvas.
- [x] T011 [US3] Remove the Track section from `webview/details/App.tsx`, the track field T009 added to `webview/detailsProtocol.ts` and `core/details/viewModel.ts`, and delete `src/webview/components/TrackSteps/` (with its export in `components/index.ts` and its entry in `design/previewMeta.ts`). Keep `actions.ts`'s followed PR. Update the details tests. Depends on T009.

**Checkpoint**: the card, popover and timeline read the item track; Details has none.

---

## Phase 5: Polish

- [x] T012 Remove `buildTrack`, `Track` and the per-item station rules from `src/core/track/track.ts` (keep `pullRequestStations` and `followedPullRequest`); delete the old tests and stories that only covered them.
- [x] T013 Fixture test for SC-001 (on the five fixture processes: no `done` station id and no caption starting with "Done") in `test/`; keep `test/noProcessNames.test.ts` green.
- [x] T014 Run the Checks of plan.md and `npm run check`. Say in the closing message whether spec, plan or tasks exceed their limits.

---

## Dependencies & Execution Order

- Phase 1 first. T002 and T001 can run together; T003 needs T002.
- T004 needs T002 and T003. T006 needs T004 and T005. T007 and T009 need only core tasks.
- Design tasks T005 and T010 block their UI tasks and wait for the owner. T012 comes last, after T006, T007, T008, T009 and T011.

## Implementation Strategy

MVP is Phase 1 plus User Story 1: the sidebar cards show the tracks per PR. US2 and US3 come after, each with its own UI task.

Core chat note: T004, T007 and T009 add the item track next to the old shapes (`card.itemTrack`, `hover.track`, Details `itemTrack`) so the webview keeps compiling before the design round; T006, T008, T011 switch the components and T012 removes the old fields.

## Implement chats

1. **Core** (T001–T004, T007, T009): all pure code and tests, same `core/track`, `core/cards`, `core/timeline` and `core/details` files, no UI. Sonnet sub-agents; commit at the end with the tasks ticked.
2. **Design** (T005, T010): one `/ui-design` round with owner approval. A chat of its own, because it waits for feedback.
3. **UI** (T006, T008, T011, T012–T014): the components, stories, then cleanup and checks. Move T011 out to its own chat if this one gets heavy.
