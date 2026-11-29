# Research: The sidebar (010)

Each entry is a decision the plan relies on, why it was taken, and what else was considered. Facts about the API are cited by id from [docs/azure-devops-api.md](../../docs/azure-devops-api.md). A fact that is not verified yet says so, and names the task that verifies it.

## R1. Order relative to 007, 008 and 009

**Decision**: build 010 in two slices around the **read** parts of 007–009.

1. **Slice A** (010 stories 1 and 4) needs only the data of 004: the tab frame with the Work tab, the sprint strip, search, filters and density. It can be built now.
2. **Read slices of 007–009.** Each gets its own `/speckit-plan`, limited to what 010 consumes:
   - 007 story 1: branches of an item, and their existence.
   - 007 story 3: the item being worked on.
   - 007 story 4: detecting merged branches. The delete action comes later.
   - 008 story 1: my pull requests, the pull requests linked to my items, and their status.
   - 009 story 1: what waits for my review.
3. **Slice B** (010 stories 2, 3 and 6): the Now queue, the track, "Working on" and the PRs tab, on the data of step 2.
4. **The writes of 007–009** come after: create a branch, check out, delete, create, publish and complete a pull request, vote. They attach to the cards of 010 through the context menu and the actions those specs define.

**Rationale**: 010 adds no data of its own (spec, Assumptions), but stories 2 and 3 cannot show anything without the read models of 007–009. Their write actions, though, do not change what 010 draws. Planning 007–009 in full first would hold back a usable sidebar behind confirmation flows, revision tests and git checkouts that the queue does not need. 010's pure logic consumes plain input shapes ([contracts/inputs.md](contracts/inputs.md)), so the read slices of 007–009 are planned against a fixed target, and 010's logic can be tested before their stores exist.

**Alternatives considered**: (a) plan and build 007, 008 and 009 in full, then 010: the sidebar stays a plain list for the whole of phase two, and their views would be built twice, once alone and once in the tabs. (b) fold the read parts of 007–009 into 010: this breaks "one feature per spec" and the stable ids of those specs.

## R2. The inputs 010 consumes

**Decision**: 010's core modules take four plain inputs: the built list of 004 (`MyWorkList`), `BranchFacts` (007), `PullRequestFacts` (008) and `ReviewFacts` (009). Each fact carries the states "known", "unknown" or "failed" for its source. The shapes are in [contracts/inputs.md](contracts/inputs.md). The stores of 007–009 produce them, and 010 never reads Azure DevOps itself.

**Rationale**: constitution II. Every "unknown" has to reach the pure functions so that they can stay silent: a failed review list must remove review entries and hide the PRs count, not show 0 (spec Edge Cases, FR-003). A single input contract also keeps 010's tests independent of the endpoint shapes.

**Alternatives considered**: reading the stores of 007–009 directly from the view model builder. That mixes freshness state into logic and makes the builder impure.

## R3. Finished station and "finish" verb across processes

**Decision** (every "your move" also requires the item to be assigned to the user, and a pull request station requires the pull request to be the user's; otherwise it is in flight, spec FR-006):

- **Finished is passed** when the item's state category is `Resolved` or `Completed`.
- **Finished is your move** (verb finish) when every linked pull request is completed and every task-level child is `Completed` or `Removed`, and the item is in a `Proposed` state or in the **first** `InProgress` state of its type.
- **Finished is in flight** when the item is in a later `InProgress` state.

"First" is the order of the type's `states` (API-PROC-9, verified on all four processes), as the process model of 002 keeps it.

**Rationale**: a category alone gives false alarms. "Resolved" is `InProgress` on an Agile User Story and a CMMI Requirement, and the inherited "In Review" is `InProgress` too (docs/process-matrix.md, docs/phase-one-validation.md #51). Once an item is past its first `InProgress` state, someone has moved it on, and the sidebar cannot know whose move comes next.

**Alternatives considered**: (a) treating the last `InProgress` state as the end. The user would then be asked to close items that a tester or PO holds. (b) a setting that lists "done for me" states. That breaks constitution I, since it is a team convention, and it can come later as an opt-in rule.

**Check**: the process model of 002 has to keep the per-type order. `core/process/processModel.ts` reads the states per type in the order of the answer. A test on the five fixtures asserts the first `InProgress` state of every requirement and bug type (plan check V1).

**V1 result (2026-11-15)**: holds. `visibleStates` already sorts each type's states by the answer's `order`, so no change to the process model was needed; `firstInProgressState` was added to `core/process/processModel.ts`. On the fixtures: Basic Issue "Doing"; Agile User Story and Bug "Active"; Scrum Product Backlog Item and Bug "Committed"; CMMI Requirement and Bug "Active"; Agile Custom User Story "Active" (the custom "In Review" comes later) and Spike "Active". In Agile Custom, "Resolved" of the User Story is hidden (API-PROCX-17) and so is not a state of the type. Test: `src/core/process/processModel.test.ts`.

## R4. Which pull requests a card follows

**Decision**:

- A card's pull requests are those linked to the item **and** to its task-level rows (relations already read by 004, API-DEV-1). This covers a bug inside a card under `asTasks`.
- The track follows the pull request of the repository open in VS Code, else the most recent active one, else the most recent completed one.
- The main pull request for the filter is the same one.

**Rationale**: spec story 3 scenario 8, FR-019. The pull request links come with the relations of 004, so choosing one costs no request.

**Open for 008's plan (not verified yet)**: reading the status of pull requests linked to my items that I did not create. 008/FR-001 lists only mine. The candidate is one list of the project's active pull requests (`searchCriteria.status=active`, paged), matched by id, instead of one read per pull request. It is verified during seeding (plan check V2), and the fact goes to docs/azure-devops-api.md as API-PR-7. Until then, the card shows "PR !N" without stations, which constitution II allows.

**V2 result (2026-11-15, API-PR-7)**: holds for what the list carries. One paged list of a project's active pull requests returns everyone's, with title, author, draft flag, status, merge status, reviewers' votes (required or not) and auto-complete: enough for the Pull request and Review stations and "changes requested" of a linked PR, in one request per project and cycle. The CI, the policy states (Ready to merge) and the unresolved comments need per-PR reads, the same as for the user's own PRs, and completed PRs a second list (`status=completed`, in 008's slow cycle). 008's plan takes it from there.

## R5. Worktrees for "Working on"

**Decision**:

- **The branch of this window**: from the VS Code git extension API (`repository.state.HEAD`).
- **The branches of the other worktrees**: from `git worktree list --porcelain`, run with the git binary the git extension uses (`gitExtension.getAPI(1).git.path`), read on start, on a HEAD change, and at most once a minute while the sidebar is visible.

**Rationale**: the git extension API of VS Code 1.95, the minimum version (docs/architecture.md), does not list worktrees. Running the same git binary keeps one git, so no second install is needed and the same safe.directory rules apply. It only reads.

**Alternatives considered**: raising the minimum VS Code version to one whose git API lists worktrees. Not verified which version does, and that is a decision for docs/architecture.md, not for a feature.

**Not verified yet**: whether a newer git extension API exposes worktrees (plan check V3). If it does, the plan switches and docs/architecture.md says so.

**V3 result (2026-11-15)**: a newer git extension API does expose them. In VS Code 1.142 (git extension 10.0.0), `getAPI(1)` repositories have `state.worktrees`: `{ name, path, ref, detached, main }[]`, with `ref` a full ref name (`refs/heads/feature/x`) or a commit when `detached`, the main worktree included (`main: true`). The extension reads them from the `.git` files (`worktrees/*/HEAD` and `gitdir`), not by running git, and refreshes them with the repository state. When the API exposes them is not known, and the minimum version is 1.95, so `vscode/gitState.ts` (007 T012, T058) reads `state.worktrees` when it exists and falls back to `git worktree list --porcelain` with the git extension's `git.path` otherwise. Raising the minimum VS Code version would remove the fallback; that stays a decision for docs/architecture.md.

## R6. Tabs: own component, no new dependency

**Decision**: `SidebarTabs` is our own component, following the WAI-ARIA tabs pattern: `tablist`, `tab`, `tabpanel`, roving tabindex, ←/→, Home and End, and automatic activation.

**Rationale**: the component is small (one list, three tabs), and the project adds Radix primitives only where a component needs them (docs/architecture.md, Components). No Radix package is installed yet, and tabs alone do not justify the first one. The existing `Tooltip` keeps its own implementation.

**Alternatives considered**: `@radix-ui/react-tabs`. It works under the strict CSP, but that is one more dependency for about 60 lines of behaviour.

## R7. Where the sidebar's state lives

**Decision**:

| State                                                    | Where                                                                                            | Why                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| selected tab, density, unfolded cards, filter panel open | webview state (`vscode.setState`)                                                                | UI only, the same as the folds of 004 (004 T016)                             |
| search text                                              | webview state to restore it; posted to the host, which filters and keeps the last text in memory | a search is a moment, not a preference; the host filters so counts agree     |
| filter choices (hidden types, categories, PR statuses)   | extension `globalState`, keyed by organization and project (`sidebar.filters:<org>/<project>`)   | FR-009: personal and per project. Webview state is per view, not per project |

**Rationale**: FR-001 and FR-009. A filter stored by type name must not leak to another project, whose types differ. The density is a way of looking, not project data, so it stays per view (FR-009).

**V4 result (2026-11-15)**: holds. In the by-hand run of quickstart.md on the five projects (T063), PRs stayed selected after **Developer: Reload Window**, so the webview state of `romeo-azdo.myWork` survives without a serializer. `tab` and `density` stay in the view's state; only the filters live in `globalState`.

## R8. Reveal a work item

**Decision**: a command `romeo-azdo.sidebar.revealWorkItem` (id) and a host → page message `reveal { id }`. The page switches to Work, lets the item through the filters until the user changes them (spec Edge Cases), scrolls to the card and flashes it with the existing `flash.ts`.

**Rationale**: spec story 1 scenario 6. The status bar spec and links will call the command. It costs no request.

## R9. Request budget of the sidebar

**Decision**: 010 adds no request. While the sidebar is visible, the pollers of 004, 008 and 009 run whatever the tab (FR-011), at the interval of 006 (default 120 s). When it is hidden, they stop.

| Per cycle (idle, nothing changed)           | Requests                            | Source     |
| ------------------------------------------- | ----------------------------------- | ---------- |
| my work, changed since                      | 1                                   | 006/FR-008 |
| my active pull requests                     | 1                                   | 008/FR-001 |
| waiting for my review                       | 1                                   | 009/FR-001 |
| policies and builds                         | 0 (only on change or while running) | 008/FR-003 |
| branch existence (clean row, deleted marks) | 0 (cached 10 min per repository)    | 007/FR-002 |
| **Total**                                   | **3 per cycle, about 90 per hour**  |            |

Slow cycles add the full id query of 006/FR-007 (every 10 min), the completed pull requests of 008/FR-001 (every 10 min) and the branch existence refresh (every 10 min per repository with linked branches).

**Rationale**: constitution IV. Building the counts and the queue from data that is read anyway means switching tabs is free (FR-011).

## R10. Seeding pull requests and builds on the test organization

**Decision**: a script `scripts/seed-pull-requests.mjs`, run by hand with the test organization's PAT. It writes only to `dzegarra.visualstudio.com`, and every write is idempotent, keyed by branch name. It prepares in each of the five projects (Basic, Agile, Scrum, CMMI, Custom):

1. The project's default repository, initialised with one commit on `main` (API-GIT-3). Today only `My Agile Project` has a repository with commits (`playground`) and a pipeline (`playground-ci`). The four other projects have only an empty default repository.
2. A YAML pipeline with a step that passes or fails on a file of the branch (API-BLD-1), and a build validation policy plus a minimum-reviewers policy on `main`.
3. Branches and pull requests linked to the seeded items (the requirement "R1" of each project: #2, #12, #24, #36, and #51 in Custom and their tasks and bugs), in the states the scenarios need:

| Scenario                                   | Pull request                                                                                                                              | Needs a second identity |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 3.2 draft                                  | draft PR on R1's branch                                                                                                                   | no                      |
| 3.3 CI failed / running / passed           | three PRs with a failing, a slow and a passing pipeline                                                                                   | no                      |
| 2.3, 6.2–6.5 finish and Finished in flight | completed PR on an item whose tasks are closed, item left in its first `InProgress` state, and a copy moved to the later one              | no                      |
| 2.4 clean                                  | completed PR whose branch still exists                                                                                                    | no                      |
| 2.1, 3.4 review, changes requested         | PR by the second identity with the owner as required reviewer, and the owner's PR with a "waiting for author" vote by the second identity | **yes**                 |
| 2 ship                                     | owner's PR approved by the second identity, no auto-complete                                                                              | **yes**                 |
| 3.5 auto-complete                          | as ship, with auto-complete set (API-PR-6)                                                                                                | **yes**                 |

Then `npm run record-fixtures` records the answers under `test/fixtures/<project>/pullRequests/`, anonymised by the existing privacy step.

**Seeded (2026-11-15)**: parts 1 and 2 ran on the five projects (PRs !5–!65). What the run taught:

- The organization runs **one agent job at a time** (API-BLD-3). A "running" build that sleeps on an agent blocks every other PR build of the organization, so the slow scenarios (`*-ci-slow`, `*-auto-complete`) wait in an agentless `Delay@1` job instead; the others take about 10 s each.
- `main` of Agile's `playground` already had policies, so the seed's pipeline file reached it through its own PR; the seed's build policy sits beside the existing one.
- Custom's "In Review" requires the custom field Squad (API-PROCX-8): the script copies the custom fields of R1 when a rule refuses a state.
- The "[seed] Finish me" items are mine and in the current sprint: a full re-recording of the fixtures changes 004's lists, so pull requests are recorded alone (`npm run record-fixtures -- --pull-requests`).
- The "running" and "auto-complete" builds finish after 50 minutes; re-recording later shows them succeeded (and the auto-complete PRs completed). Rerunning the seed is safe: it skips what exists.

**Rationale**: SC-001 and constitution V, since the scenarios hold only when they hold on the test projects. The owner's identity can author and complete pull requests alone, so the rows without a second identity can be seeded now.

**Second identity**: open question 22 was answered on 2026-11-15. A second identity is a member of the test organization, and its PAT is `AZURE_DEVOPS_EXT_PAT_2` in `.env`, where it reads every project and repository. Part 2 of the seed uses it to author the review pull requests and to vote. Whether its scopes allow creating pull requests and voting is checked by the first run of part 2.

## R11. Design before the view code

**Decision**: the design is its own phase, before slice A's page code (constitution VIII). New components, each with README, stories and a `design/previewMeta.ts` line:

| Component       | States as stories                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| SidebarTabs     | each tab selected; counts 0, highlighted, "reviews · mine"; unknown count; 260 px                                                        |
| SprintStrip     | mid sprint; last day; ≤ 2 days highlighted; teams on other dates; skeleton; long team list cut                                           |
| NeedsYouQueue   | each verb; all verbs; empty ("Nothing needs you right now"); a failed source                                                             |
| CleanRow        | 1 and N branches                                                                                                                         |
| Track           | full and compact; each station state; draft; CI failed, running, passed; Finished in flight with a state name; removed; "+N PRs"         |
| FilterPanel     | closed with badge; open; values hidden; Show all and Reset to default; one process with no `Resolved`                                    |
| SearchBox       | empty, typed, no match                                                                                                                   |
| FilterChip      | shown, hidden, keyboard focus                                                                                                            |
| DensityToggle   | Normal, Compact (one icon toggle button, "Compact cards", pressed when compact; decided in the design review)                            |
| PullRequestCard | mine: draft, waiting, changes requested, conflicts, CI failed, ready, completed; review: required, optional, overdue; Normal and Compact |

`WorkItemCard` gets a `density` prop, a `track` prop and a working-on icon (here or worktree). The canvas "Sprint sidebar" gets screens of the three tabs at 260, 300 and 340 px with Agile, Scrum and Custom data (`design/data.ts`), in dark and light.

**Rationale**: memory of the owner's workflow (design/README.md): components and stories are the single source, and the artifacts are rebuilt from them and republished together after approval.
