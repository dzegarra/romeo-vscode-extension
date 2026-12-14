# Tasks: Team iterations

**Input**: [spec.md](./spec.md), [plan.md](./plan.md)

**Organization**: by user story. Tick with a lowercase `[x]`, in the same commit as the work.

## Phase 1: Setup

- [x] T001 Check the four unverified facts of spec Assumptions on the test organization (a team selects a node that holds other teams' sprints; that node has dates and is listed by the team iterations; its Capacity tab reads and writes like a sprint's; one team selects a node and its child). Record them in `docs/azure-devops-api.md` as new `API-TEAM-n` rows with date and project (constitution V). If one fails, stop and tell the owner: the spec changes.

## Phase 2: Foundational

- [x] T002 Fixtures in `src/core/planner/plannerFixture.ts`: a team that selected the release node (UX: `MVP R3`, dated), two teams with sprints under it, and a team with a nested selection (`MVP R3` and `MVP R3\Sprint 127`). Used by every story below.

## Phase 3: User Story 1 - A team that works on the release node (P1)

**Goal**: the UX team shows one sprint, `MVP R3`, with its PBIs in it; other teams are unchanged.
**Independent test**: spec Story 1 with the T002 fixture.

- [x] T003 [US1] `src/core/planner/release.ts`: `sprintsInRelease` keeps the node's own sprint (FR-002); `releaseNodes` and `releaseRange` keep their rules. Update `release.test.ts`.
- [x] T004 [US1] `src/core/planner/items.ts`: `placementOf` looks for the owner's own sprint before the release-node exclusion (FR-003, plan Decisions). Tests: UX PBI on `MVP R3` placed; Platform PBI on `MVP R3` stays "No sprint" and the `model.ts` count is unchanged for it; dependency `same` badge with a Platform predecessor (`items.test.ts`, `risks.test.ts`).
- [x] T005 [US1] Check the lane, cadence rows and drop with the fixture: `src/core/planner/cadences.ts`, `drop.ts`, `model.ts`, `featureShift.ts`. A UX row with one sprint, a drop on the UX lane lands in `MVP R3`. Fix what the test shows; tests in the matching `*.test.ts`.

## Phase 4: User Story 2 - Its capacity (P1)

**Goal**: capacity, meters, Assign to… and the conversion treat `MVP R3` like any sprint of the team.
**Independent test**: spec Story 2.

- [x] T006 [US2] Capacity reads and base: `src/store/plannerStore.ts` (`sharedBase`, capacity pages), `src/store/capacityStore.ts`. A UX person with 6 h/day on `MVP R3` gets the meter and day bars; the "no capacity" mark names `User Experience Team · MVP R3` when there is no entry (FR-004). Store tests with the fixture.
- [x] T007 [P] [US2] `src/core/planner/people/assign.ts`: assigning a UX PBI on `MVP R3` to a UX person gives no iteration move (`move` is false when the target is the item's own path). Test in `assign.test.ts` and the preview text.
- [x] T008 [P] [US2] `src/store/capacityUnitConvert.ts`: the conversion reads `MVP R3` for a team that selected it (capacities and Task Remaining Work). Test with the fixture.

## Phase 5: User Story 3 - Nested selections are refused for that team (P2)

**Goal**: a nested team has no sprints, an error and no writes; other teams are unchanged.
**Independent test**: spec Story 3.

- [x] T009 [US3] `src/core/planner/release.ts`: `nestedSelections(team, sprints)` and `NestedSelection` (plan Data); path-under check, not depth (FR-005). The caller passes the release sprints plus `lastPastSprints`. Tests: nested; sibling; R2 nesting outside the window (Story 3 scenario 3).
- [x] T010 [US3] `src/store/plannerStore.ts`, `src/webview/plannerProtocol.ts`: empty the nested team's sprints before the model, the capacity base and the cadences are built; add `nested?` to the plan (plan Messages). Test: a nested team has no sprints or bars, other teams equal a run without it (SC-003).
- [x] T011 [P] [US3] `src/core/planner/drop.ts`, `multiMove.ts`: a nested team's lane refuses with the nested-selection reason instead of "There is no sprint there." (plan Decisions). Tests in `drop.test.ts` and `multiMove.test.ts`.
- [x] T012 [P] [US3] `src/store/capacityUnitConvert.ts`: a nested team is left out of the reads and listed as skipped with the reason in the preview and the dialog (FR-007). Test.
- [x] T013 [P] [US3] `src/core/planner/cadences.ts`: a regression test that `teamOverlaps` still reports sibling overlaps and never a nested pair (FR-008).
- [x] T014 [US3] [UI:variant] Design the error level of `SprintOverlapNotice` with `/ui-design`: nested only, nested with overlaps, two teams, folded; dark. Owner approval before T015. Approved 2026-12-14: board "Capacity planner · Iteration overlap warning (046) and nested iterations error (050)", Capacity planner page, row "Error: nested iterations (050)", <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>.
- [ ] T015 [US3] [UI:variant] `src/webview/components/SprintOverlapNotice/`: the error entries (team, both paths, the fix), README and stories (dark and light) for the T014 states. Reference: the approved T014 board (Capacity planner page, "Capacity planner · Iteration overlap warning (046) and nested iterations error (050)", row "Error: nested iterations (050)") and the 046 notice. Hand the component-library rule to the sub-agent (baby-ui, shadcn, spectrum-ui first). Self-check: ui-check.
- [ ] T016 [US3] Wire `nested` into `src/webview/planner/App.tsx` and `CapacityPlanner.tsx` beside `overlaps`; a browser test per view.

## Phase 6: Polish

- [x] T017 Update `docs/guide/release-planner.md` and `docs/guide/people-and-capacity.md`: a team that works on the release node, and the nested-selection error with its fix.
- [ ] T018 Run the Checks of plan.md on the test organization; `npm run check` once, then `npx oxfmt` on the changed files.

---

## Dependencies & Execution Order

- T001 first: its result can change the spec. T002 before every other task.
- US1 (T003 → T004 → T005) before US2 (same files). T007 and T008 are independent of each other.
- US3: T009 → T010; T011, T012, T013 after T010. T014 can run any time after T002; T015 needs T014 approved; T016 needs T010 and T015.
- T017 and T018 last.

## Implementation Strategy

MVP is US1 and US2 together (the team is only useful with its capacity). US3 follows. Do T014 early, in its own chat, so approval does not block T015.

## Implement chats

1. **Chat A: T001–T002** (Setup + Foundational): the API check and the fixtures. Done by hand with the test organization; short.
2. **Chat B: T003–T008** (US1 + US2): same files (`release.ts`, `items.ts`, `plannerStore.ts`, `assign.ts`, `capacityUnitConvert.ts`). If heavy, move T006–T008 to their own chat.
3. **Chat C: T014** (design only, `/ui-design`, owner approval). Can run any time after A.
4. **Chat D: T009–T013** (US3 logic): the nested rule, the store, the refusals; touches `plannerStore.ts` after B, so it comes after B.
5. **Chat E: T015–T018** (US3 UI + polish): needs C approved and D done.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
