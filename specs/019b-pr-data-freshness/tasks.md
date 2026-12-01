---
description: "Tasks of 019b: PR data freshness"
---

# Tasks: PR data freshness

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: `src/core/` modules test first (constitution VI) on the four projects' recorded answers; store changes extend `src/store/pullRequestStore.test.ts` and the request-budget test in `src/store/myWorkStore.test.ts`.

**Organization**: by story; US1 is the MVP. No UI task: the here mark (018) and Open last CI run (017) are built and approved (plan UI). `OLD = /home/dzegarra/Projects/vscode-azdo-workitems/src`; port = copy and adapt, not rebuild.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- Paths from the repository root; tests next to their module.

---

## Phase 1: Setup

- [x] T001 Verify on the test org (dzegarra.visualstudio.com, four projects) that the active PR list carries `lastMergeTargetCommit` and that a policy evaluation carries `context.isExpired` (build) and `context.buildId`; add them to the API-PR-7 / API-PR-3 rows of `docs/azure-devops-api.md` with the date (constitution V). Differences go into plan.md.
- [x] T002 [P] Add `lastMergeTargetCommit?` to `PullRequestAnswer` and `context.isExpired?` to `PolicyEvaluation` in `src/core/answers.ts` (plan Project Structure).

---

## Phase 2: Foundational (blocks every story)

- [x] T003 Request budget, test first in `src/store/myWorkStore.test.ts`: keep the first sidebar refresh at 25 requests (018 pin) and add an unchanged second refresh at 0 evaluation reads (SC-001). It stays green after every later task.
- [x] T004 Test first, then `src/core/pullRequests/refresh.ts` (+ `refresh.test.ts`): port `OLD/pullRequests/pullRequestRefresh.ts` and its test (`CachedPart`, `isFresh` with the TTL as a parameter, `PolicyInputs`, `policyKey` order-free, `policiesSettled` with enabled evaluations only, `shouldReadCompleted`) per plan Logic ported and Data: + merge status and auto-complete setter, `runs` dropped, unknown unresolved count / linked ids → `null` slot (FR-002, constitution II). Tests on the four fixtures.
- [x] T005 In `src/core/pullRequests/facts.ts`: build the `PolicyInputs` of a PR (source and target commit, draft, merge status, reviewers, auto-complete setter) and keep `fingerprint` as an alias of the key without unresolved count and links, for 009's iterations (+ test).

---

## Phase 3: User Story 1 - PR status that stays right without extra reads (P1) 🎯 MVP

**Goal**: evaluations re-read when their policy key changes, or after 10 min while the PRs tab is shown; threads keep 018's re-read in the same model.

**Independent Test**: recorded answers: only the target head (or unresolved count) changed → that PR's evaluations read once; nothing changed → none.

- [x] T006 [US1] Tests first in `src/store/pullRequestStore.test.ts` for US1 scenarios 1-4: target commit moved → 1 evaluation read for that PR (SC-002); unresolved count changed by a thread re-read → its evaluations read in the same cycle; nothing changed → 0; PRs tab hidden → 0 age re-reads, shown → only parts past 10 min; failed read keeps the part (spec Edge Cases); PR leaves the shown set → its parts dropped; another project → all cleared.
- [x] T007 [US1] `src/store/pullRequestStore.ts`: `DetailsEntry` → `{ evaluations: CachedPart, threads: CachedPart }` (plan Data, Decisions): evaluations read when `!isFresh` by `policyKey` (unresolved count from the threads held, linked ids from `workItemsOf` or `null`); pending ones every 60 s via `policiesSettled` (the store's `PENDING` moves to `refresh.ts`); `fp`/`threadsAt` removed. Port of `OLD/pullRequests/pullRequestExtras.ts` `fetchPolicies` stays project-scoped.
- [x] T008 [US1] Same file and `src/store/sidebarFacts.ts`: `rereadStaleThreads` → `rereadStale` (FR-003, FR-004): same PRs-tab-shown hook, reads threads and settled evaluations past 10 min (`THREADS_TTL_MS` kept), then evaluations whose key moved because the unresolved count changed. Update callers and the `sidebarFacts` deps list.
- [x] T009 [US1] FR-008: replace the `COMPLETED_EVERY_MS` checks in `src/store/pullRequestStore.ts` with `shouldReadCompleted` (`OLD/pullRequests/pullRequestRefresh.ts`): also re-read my completed PRs when an active one of mine left the active list; 0 extra on the first refresh (+ test).
- [x] T010 [US1] Request costs, tests in `src/store/myWorkStore.test.ts` (FR-007): first refresh still 25; a key change (target commit, unresolved count) adds exactly 1 evaluation read for that PR; with the PRs tab shown, one 10-min step adds ≤ 1 evaluation and ≤ 1 thread read per shown PR; hidden, 0.

**Checkpoint**: US1 complete; tests, `npm run lint` and type check pass.

---

## Phase 4: User Story 2 - The here mark on PR cards (P2)

**Goal**: `hereKind` of PR cards from branch facts already held (FR-005, 0 requests).

**Independent Test**: fixture branch facts on a PR's source branch → `current`; in another worktree → `worktree`; same name in another repository or no git facts → none.

- [x] T011 [P] [US2] Test first, then `prHereKind(pr, branches)` in `src/core/cards/pullRequestCard.ts` (+ test): port `pullRequestHereKind` of `OLD/pullRequests/pullRequestCard.ts` (and its test) on `BranchFacts.current` / `worktrees` (repository id + branch), not the old git model; US2 scenarios 1-3.
- [x] T012 [US2] `src/core/sidebar/prs.ts`, `src/core/sidebar/viewModel.ts`: pass the branch facts to `prCard`, `reviewCard`, `reviewedCard` and set `hereKind` from `prHereKind` (+ tests on mine, review and reviewed cards).

---

## Phase 5: User Story 3 - "Open last CI run" in the sidebar (P2)

**Goal**: the run of a PR target from the team runs held, else from the build-policy evaluations held (FR-006, 0 requests).

**Independent Test**: a PR with a build-policy evaluation naming a build, no team runs: the entry shows and opens that build's page.

- [x] T013 [P] [US3] Test first, then `policyRunToOpen(evaluations)` in `src/core/actions/lastRun.ts` (+ test): only evaluations with `context.buildId` (no policy type id or name, constitution I), a rejected one first, then the highest `buildId`; none named (draft without build) → undefined; US3 scenarios 1-3.
- [x] T014 [US3] `policyRunsOf(key)` in `src/store/pullRequestStore.ts` from the held evaluations (+ test); in `src/extension.ts` `hasRun` and `lastRunUrl`: `runToOpen(teamWork.runsOf(key))` first (017's choice, scenario 4), else `policyRunToOpen(policyRunsOf(key))`, URL from API-BLD-2; same for the PR chip of a work item card.

---

## Phase 6: Polish

- [x] T015 Drop the high-contrast boards from `design/canvas.ts`: the `hc-dark` / `hc-light` entries of the process columns (scrum 260 → `dark`, custom 300 → `light`, as on the live canvas) and `hc-dark` of the `parts-${theme}` loop; narrow `ThemeId` to `dark | light` and remove the HC themes from `design/tokens.ts` only if nothing else uses them; `npm run design:build` builds no `hc` board (docs/design-system.md: dark and light only).
- [x] T016 Live checks on the test org dzegarra.visualstudio.com, request log on (plan Checks 1-5): 25 requests first refresh, idle refresh 0 evaluations; resolve a comment → evaluations once; merge into a target with a build policy → re-read, CI passed gone; here and worktree marks on the four projects; Open last CI run with the timeline never opened. Results and differences into plan.md.
- [x] T017 `npm test`, `npm run lint`, type check, `npx oxfmt` on changed files; tick the spec's Status; regenerate third-party notices only if a dependency changed.

---

## Dependencies

- Setup (T001-T002) → Foundational (T003-T005) → US1, US2, US3. US2 needs only T002; US3 needs T007 (evaluations held as a part).
- T003's budget test stays green after each task; T010 after T007-T009.
- Polish after the stories; T015 is independent and can run any time.

## Implementation Strategy

US1 first (MVP: correct status, same budget), then US2 and US3 (both small, 0 requests), then Polish with the live checks.
