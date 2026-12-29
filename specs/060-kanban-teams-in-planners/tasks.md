# Tasks: Kanban teams in the planners

**Input**: `/specs/060-kanban-teams-in-planners/` (spec.md, plan.md)

**Tests**: no separate test tasks; a task updates or adds the tests next to the modules it changes.

**UI**: no new component, colour or look, so no canvas round (plan, Constitution Check). The reference of each UI task is in the plan's UI table. Stories in dark and light.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependencies)
- **[UI:variant]**: the plan's UI table

## Phase 1: Setup

- [ ] T001 Confirm on the test organization that API-TEAM-19, 21 and 23 answer for an iteration that has children, with a non-member's entry (reads only; the write is in T010's checks). Record the date and project in `docs/azure-devops-api.md` (constitution V).

---

## Phase 2: User Story 1 - Plan a team that works without sprints (P1) 🎯 MVP

**Independent Test**: one release-long team and one with sprints: the first has a header row, placed cards, a meter, and a badge and lane in Members capacity; nothing changes for the second.

- [x] T002 [US1] The rule (FR-001, FR-003, FR-004; plan "The rule lives in `sprintsInRelease`", "Release menu and default"): `wholeRelease` on `TeamSprint`, set by `sprintsInRelease` team by team; `releaseNodes` and `defaultRelease` in `src/core/planner/release.ts`; no projected sprint after a marked one in `cadences.ts`. Tests: a release-long team, a team with sprints under the node, no dates, a date range.
- [x] T003 [US1] Items (FR-002, FR-013; plan "Placement", "Comparisons skip the mark", "Derived dates skip it too"): the mark on `PlannerItem`, `PlanItem` and `SharedSprint` (`src/webview/plannerProtocol.ts`). `placementOf` in `items.ts` (untrimmed dates); no `late`/`same` or special line in `risks.ts` and `links.ts` (check `linkEdits.ts` passes the mark); `snapshot.ts`; a drop is `null` in `move.ts`; no derived place in `src/store/plannerDates.ts`; `src/webview/planner/board.ts` keeps it for the arrows. Depends on T002.
- [x] T004 [US1] Capacity (FR-005, FR-011): in `src/store/plannerStore.ts`, `sharedBase` carries the mark and finished items of a marked sprint are left out before `outsideCards`. Test that a release-long team costs no more than the 3 requests, and none before the capacity is asked for. Depends on T002, T003.
- [x] T005 [US1] [UI:variant] Members capacity start and cut bars (FR-006; plan "Start of Members capacity", "Cut bars"): `drawnFrom` in `src/webview/planner/sharedBoard.ts` and `src/webview/components/SharedCapacity/model.ts`; bar, card anchor and keyboard day use it in `SprintBarView.tsx`; label and "Set capacity…" stick beside the people column (`overflow: clip`) in `SharedCapacity.module.css`. Story "bar cut at the start" (`sharedFixtures.ts`, `SharedCapacity.stories.tsx`), README. Depends on T003. Reference: the sprint name in `BoardAxis`. Self-check: ui-check
- [x] T006 [P] [US1] [UI:variant] Stories with a release-long team beside teams with sprints, for the Release planner and By team (FR-012): `src/webview/planner/fixtures.ts`, `Screens.stories.tsx`. Depends on T003. Reference: today's screens; the timeline's header row. Self-check: ui-check
- [x] T007 [P] [US1] Docs: edit in place `specs/032-release-planner/spec.md` ("No sprint", release menu and default, projected sprints, badges), `specs/033-feature-moves-dates/spec.md` (FR-002) and `specs/045-*/spec.md` (FR-001, FR-019); `docs/guide/release-planner.md` and `people-and-capacity.md` (teams without sprints).

**Checkpoint**: a team without sprints plans like the others.

---

## Phase 3: User Story 2 - See everyone who has open work (P2)

**Independent Test**: assign an open PBI to someone in no planner team and with no entry: they are in Members capacity, "not a member", and "Set capacity…" gives them hours.

- [x] T008 [US2] Members read team by team (FR-010; plan "Members team by team"): the `members` dependency of `src/store/sharedCapacity.ts` takes one team; the class gathers them, and a failed team is absent from `data.members`, not empty; adapt `src/extension.ts`. Tests: one of two teams fails.
- [x] T009 [US2] [UI:variant] Assignees and "not a member" (FR-007–FR-009, FR-012; plan "Assignees come from the page's plan", "Open", "Not a member"): `useSharedCapacity.ts` passes the open assignees and names; `sharedBoard.ts` takes `work` and sets `notMember`; `model.ts`, `PersonLane.tsx` and the CSS show it in the secondary text style. Story "assignee, not a member, no hours", README. Edit 045 FR-003 (and the person list) and `people-and-capacity.md`. Depends on T005, T008. Reference: the "Team days off" line of the lane label. Self-check: ui-check

**Checkpoint**: everyone with open work can be given hours.

---

## Phase 4: Polish

- [ ] T010 ui-check on Release planner, By team, By person and Members capacity; `npm run check`; the Checks of plan.md (the owner does the steps typed in Azure DevOps).

---

## Dependencies & Execution Order

- T001 before T004. T002 → T003 → T004, T005, T006.
- US2 works without US1's behaviour, but T009 edits the same files as T005, so it comes after.

## Implementation Strategy

MVP is US1. US2 then adds people to the view US1 already changed.

## Implement chats

1. **Both stories** (T001–T010): they share `sharedBoard.ts`, `model.ts`, the fixtures and spec 045. Tasks go to Sonnet sub-agents; tick them here, and the owner commits. If the chat gets heavy, move US2 and T010 (T008–T010) to a second chat after US1's commit.
