# Phase one: validation against the four test projects

The specs of phase one were checked on 2026-11-14 against live answers of the test organization `dzegarra`, with a throwaway prototype that follows the specs (generic code, no process names; not part of this repository). Each row says what was checked and what came back. API facts are in [azure-devops-api.md](azure-devops-api.md).

## Seeded data

The four projects were empty. Each got the same shape, built only from each project's own metadata (the types were taken from the backlog configuration, the states from the categories):

| Item                                                                                                                                       | Basic      | Agile         | Scrum         | CMMI          |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------- | ------------- | ------------- |
| Epic (top portfolio level)                                                                                                                 | #1         | #10           | #22           | #34           |
| Feature (second portfolio level)                                                                                                           | —          | #11           | #23           | #35           |
| R1 "Pay with a saved card": mine, created in the previous sprint and moved to the current one, in progress, child of the Feature (or Epic) | #2         | #12           | #24           | #36           |
| Tasks of R1: one done (mine), one in progress (mine), one unassigned                                                                       | #3, #4, #5 | #13, #14, #15 | #25, #26, #27 | #37, #38, #39 |
| R2 "Store cards securely": mine, not started, **predecessor of R1**                                                                        | #6         | #16           | #28           | #40           |
| R3: copy of R2, unassigned, **Duplicate Of R2**                                                                                            | #7         | #17           | #29           | #41           |
| R4: mine, next sprint                                                                                                                      | #8         | #18           | #30           | #42           |
| R5: mine, completed                                                                                                                        | #9         | #19           | #31           | #43           |
| B1 bug: mine, **related to R1**, moved to `Resolved` where the process has that category                                                   | —          | #20           | #32           | #44           |
| B2 bug: mine, **child of R1**                                                                                                              | —          | #21           | #33           | #45           |

Plus, in Scrum: **Team B** (own area `My Scrum project\Team B`, sprint `Release 1\B Sprint 1`, also Sprint 3) with PBIs #46, #47, and Bug #48 in area Team B but iteration Sprint 2 (selected only by the default team). In Agile: **Team C** (same area as the default team, sprint Iteration 2), to test shared sprints.

Sprint dates (today = Saturday 2026-11-14): Basic Sprint 1 9–20 Nov, Sprint 2 23 Nov–4 Dec; Agile Iteration 1 26 Oct–6 Nov, 2 9–20 Nov, 3 23 Nov–4 Dec; Scrum Sprint 1 19–30 Oct, 2 2–13 Nov, 3 16–27 Nov, 4–6 undated; CMMI Iteration 0 undated, 1 9–20 Nov, 2 16–27 Nov (overlap).

## Results

| Check                                                                       | Spec               | Basic                                                                               | Agile                                                                                                            | Scrum                                                                                                        | CMMI                                                                                          |
| --------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Levels read from the team's backlog configuration, with the project's names | 002/FR-001         | Epics › Issues › Tasks ✓                                                            | Epics › Features › Stories › Tasks ✓                                                                             | Epics › Features › Backlog items › Tasks ✓                                                                   | Epics › Features › Requirements › Tasks ✓                                                     |
| Hidden levels                                                               | 002/FR-001         | none ✓                                                                              | Epics ✓                                                                                                          | Epics ✓                                                                                                      | Epics ✓                                                                                       |
| Bug placement follows the team                                              | 002/FR-002         | no Bug type; Issue is the bug type ✓                                                | task level (#21 nested under #12, #20 own card) ✓; `off` / `asRequirements` / `asTasks` switched and read back ✓ | requirement level (#32, #33 cards) ✓                                                                         | task level (#45 nested under #36, #44 own card) ✓                                             |
| State category per type, not per name                                       | 002/FR-004         | ✓                                                                                   | Resolved = `Resolved` on Bug #20, `InProgress` on stories (metadata) ✓                                           | New and Approved both `Proposed` ✓                                                                           | Resolved = `Resolved` on Bug #44 ✓                                                            |
| Effort and Order fields by role                                             | 002/FR-007         | Effort, StackRank ✓                                                                 | StoryPoints, StackRank ✓                                                                                         | Effort, BacklogPriority ✓                                                                                    | Size, StackRank ✓                                                                             |
| No process names needed by the code                                         | 002/FR-010         | the prototype ran unchanged on the four ✓                                           | ✓                                                                                                                | ✓                                                                                                            | ✓                                                                                             |
| Current sprint = the server's                                               | 003/FR-003         | Sprint 1 ✓                                                                          | Iteration 2 ✓                                                                                                    | Sprint 2 (ended yesterday, still current, API-TEAM-11) ✓; Team B: B Sprint 1 ✓                               | Iteration 1 (undated Iteration 0 sorted last) ✓                                               |
| Shared sprint grouped once with its teams                                   | 003/FR-004         | —                                                                                   | Iteration 2 [default team, Team C] ✓                                                                             | two sprints, one per team ✓                                                                                  | —                                                                                             |
| Days left in working days                                                   | 003/FR-006         | 5 ✓                                                                                 | 5 ✓                                                                                                              | 0: sprint ended, needs the "ended / next starts" text of 003 story 4 ✓                                       | 5 ✓                                                                                           |
| Team not set up (no area, no sprints)                                       | 003/FR-007         | —                                                                                   | —                                                                                                                | Team B before set-up: no area, zero-GUID backlog iteration, "No current iteration" error ✓                   | —                                                                                             |
| One query for all current sprints, limited to the project                   | 004/FR-001, FR-002 | ✓ (without the project condition it returns items of all four projects, API-WIQL-1) | ✓                                                                                                                | ✓ (two sprints in one `IN`)                                                                                  | ✓                                                                                             |
| Cards and nested tasks                                                      | 004/FR-003, FR-005 | #2 [#3, #4, #5], #6, #9 closed ✓                                                    | #12 [#13, #14, #15, #21], #16, #19 closed, #20 ✓                                                                 | #24 [#25, #26, #27], #28, #31 closed, #32, #33 (breadcrumb › #24), #48; B Sprint 1: #46, #47 ✓               | #36 [#37, #38, #39, #45], #40, #41, #43 closed, #44 ✓                                         |
| Breadcrumb up to the top level                                              | 004/FR-008         | Epic #1 ✓                                                                           | Epic #10 › Feature #11 ✓                                                                                         | Epic #22 › Feature #23 ✓                                                                                     | Epic #34 › Feature #35 ✓                                                                      |
| "Not on any sprint board" marker                                            | 004/FR-009         | —                                                                                   | —                                                                                                                | only #48: "area My Scrum project\Team B belongs to Team B, which did not select My Scrum project\Sprint 2" ✓ | —                                                                                             |
| Predecessors open / closed                                                  | 005/FR-004         | #2 waiting for #6 ✓                                                                 | #12 waiting for #16 ✓                                                                                            | #24 waiting for #28 ✓                                                                                        | #36 waiting for #40 ✓                                                                         |
| Duplicates on both sides                                                    | 005/FR-006         | #6 has duplicate #7 ✓                                                               | #16 has duplicate #17 ✓                                                                                          | #28 has duplicate #29 ✓                                                                                      | #40 has #41, #41 duplicate of #40 ✓ (#41 is mine: CMMI assigned it to its creator, API-WI-10) |
| Cold start cost (1–2 teams)                                                 | 006/SC-001 (≤ 15)  | 7 ✓                                                                                 | 8 (1 team), 12 (2 teams) ✓                                                                                       | 12 (2 teams) ✓                                                                                               | 8 ✓                                                                                           |
| Idle refresh = 1 request, changed item only                                 | 006/FR-007, FR-008 | —                                                                                   | idle: 0 ids; after a state change of #14: [14] ✓                                                                 | —                                                                                                            | —                                                                                             |
| Link-only change not seen by "changed since"                                | 006/FR-009         | —                                                                                   | Related link #16↔#19: `rev` and `ChangedDate` unchanged, not returned; reporting links listed it ✓               | —                                                                                                            | —                                                                                             |

### The inherited process (`My Custom project`, process "Agile Custom")

Customizations: custom state "In Review" (InProgress) on User Story, inherited "Resolved" hidden; custom Completed state "Released" on Bug (hides "Closed"); custom type Spike on the requirement level; custom portfolio level "Initiatives" (type Initiative) above Epics; requirement level renamed "Work items"; picklist field `Custom.Squad` with a "required in In Review" rule; type Issue disabled. Items #49 to #57.

| Check                                             | Spec       | Result                                                                                                                       |
| ------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Levels with the new names, the custom level first | 002/FR-001 | Initiatives (`Custom.7dc28fca-…`, hidden) › Epics (hidden) › Features › Work items [Spike, User Story] › Tasks [Task, Bug] ✓ |
| Custom state classified                           | 002/FR-004 | #51 In Review → `InProgress` ✓                                                                                               |
| Item in a hidden state                            | 002/FR-005 | #52 Resolved (hidden) → `Unknown` ✓                                                                                          |
| Custom Completed state                            | 002/FR-005 | #54 Released → `Completed`, folded as closed ✓                                                                               |
| Custom type at the requirement level              | 004/FR-003 | Spike #56 is a card ✓                                                                                                        |
| Breadcrumb through the custom level               | 004/FR-008 | Initiative #57 › Epic #49 › Feature #50 ✓                                                                                    |
| Disabled type                                     | 002/FR-009 | Issue #55 classified (`Completed` after closing it), listed under Other ✓                                                    |
| Same code as the system processes                 | 002/SC-002 | the prototype ran unchanged; 8 requests ✓                                                                                    |

The cold-start counts do not include the team list (1 request for all projects) and the states of types outside the backlogs (none were needed).

## 010: the sidebar on the five projects

Run by hand on F5 on 2026-11-15, following [quickstart.md](../specs/010-sidebar/quickstart.md), on Basic, Agile, Scrum, CMMI and the inherited process (SC-001). The owner's result: every story holds on every project.

| Project                                  | Result |
| ---------------------------------------- | ------ |
| My Basic project                         | ✓      |
| My Agile project                         | ✓      |
| My Scrum project                         | ✓      |
| My CMMI project                          | ✓      |
| My Custom project (process Agile Custom) | ✓      |

Only the overall result was recorded, not row by row. Checked while at it, and changed after the run: cards fold in and out of the lists and between Normal and Compact, sprints and the Track animate, and a click on a card no longer opens the item (its buttons, Enter and the menu do). The request count over 10 minutes (SC-002, T064) and the time to the first Now queue (SC-003, T069) were marked as done by the owner without figures recorded.

## 006: two windows share the fetch (T027, SC-005)

Run on 2026-11-16 on `My Agile Project` (1 current sprint) with a PAT. **Not an F5 run**: each "window" was a Node process running the extension's own gateway, team, process and sprint-list stores, `SharedRecordStore` and `RefreshSchedule` (sidebar taken as visible), both on one real shared folder; only the VS Code shell was missing. Intervals shortened to 30 s (fast) and 2 min (slow), so 5 minutes stand for 20 minutes at the default 120 s / 10 min. Window B started 2 s after A; after 300 s the window that had sent the last query was closed, and the other ran 150 s alone.

| Measure                                                               | First run                        | After the fix                                                                                          |
| --------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Queries per 30 s interval, both windows together, while both are open | at most 1 (some intervals 0)     | exactly 1, all 10 intervals                                                                            |
| Sprint-list requests of the second window while both are open         | 3 queries, 2 batches             | 0 (its cold start used the record)                                                                     |
| Cold start of each window, besides the sprint list                    | 4 teams + 3 process + 1 identity | same                                                                                                   |
| Window alone after the other closed                                   | 1 query per **60 s**             | 1 query per 30 s                                                                                       |
| Hand-over after the fetching window closed                            | next interval                    | 16 s late: the closed window had just taken the lock; the other waited 15 s (FR-015) and fetched alone |
| Failures                                                              | 0 of 33                          | 0 of 39                                                                                                |

The first run found a bug: a record is written when its read ends, so one timer period later it was a fraction of a second younger than the interval, and a window alone skipped every other cycle. A record is now due at 90% of the interval (`DUE_AT` in `myWorkStore.ts`, test in `myWorkStore.shared.test.ts`). At the default intervals this makes two windows cost one window: 30 queries an hour plus the slow cycles, plus each window's cold start. Three windows (SC-005 as written) were not run. Still to do by hand: the same check on F5 with two worktree windows, which also covers the view and the watcher inside VS Code.

## 006: an hour of requests (T016, SC-001, SC-002, SC-005)

Run on 2026-11-16 with the same harness as T027, at the **default intervals** (120 s fast, 10 min slow), following two teams (My Agile Project Team, Team C), no edits during the hour. One window alone on its own folder; three windows A, B, C on one shared folder, started 20 s apart. Each process ran 60 min. The request log keeps one hour, so the cold starts were counted separately at the start of the run.

| Criterion                                 | Budget                              | Measured                                                                                                                                                                         |
| ----------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC-001 cold start, two followed teams     | ≤ 15                                | **16**: team lists 2 (the project's teams and `$mine`), per team 3 × 2, process model 4 (categories, types, backlog configuration × 2), query 1, batches 3. Over by 1, see below |
| SC-002 one window, one hour, no change    | ≤ 30 + the slow cycle               | 30 queries (one every 120–121 s), 24 fast cycles × 1 + 6 slow cycles × 3 (query + 2 batches) = 42; all 200                                                                       |
| SC-005 three windows, one hour, no change | as one window, plus each cold start | A: 42, as the lone window; B and C: 0 after their cold start, each a cold start of 12 (the list came from A's record: no query, no batch)                                        |

At 60:03 each fetching window also re-read teams and sprints (8 requests): the hour-long team cache running out, the start of the next hour rather than this one.

**Open, for the owner to decide**: SC-001 is over by one request. The two extra are the second team-list call (`$mine`, used to pick the default team) and the fourth process call (the backlog configuration read twice, once per team); the spec budgets 1 and 3. Either the budget becomes 16, or one of the two calls goes.

## 007: write slice (T027, stories 2 and 4)

Run on 2026-11-16 on `playground` of `My Agile Project`, item 16, with a Node harness that bundles the real flows (`src/vscode/branchActions.ts`) and the real endpoint functions through the real gateway (PAT, Basic auth). Only the VS Code window and the clone are faked (input box, picks, modals, the git extension), so what ran against Azure DevOps is the API half; throwaway branches `tmp/t027-*` and their links were deleted afterwards.

| Step                                                                       | Result                                                                                                                             |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `createBranch` for #16, name accepted as proposed                          | `POST refs` created it at the head of `main`; the item got the ArtifactLink "Branch" (API-DEV-4); two confirmations only           |
| `createBranch` again with the same name                                    | Taken as an existing branch: "Link and check out" modal, link already there (400 `RelationAlreadyExistsException`) is not an error |
| `deleteBranches` with two candidates, one whose head differs from the PR's | The first deleted on the server; the second **kept** ("it moved since its pull request merged"), still on the server               |
| Deleting a linked branch                                                   | Its link left the item at once (API-DEV-5)                                                                                         |

**Not checked live** (no way to drive the VS Code UI from here; covered by unit tests on fakes of the window and the git extension): the input box with its **Change base…** button and its inline validation, the quick picks, the modals and notifications, the git extension's fetch, checkout and local delete, **Stash and switch** (`git stash push --include-untracked`) and **Bring the changes**, the card's right-click entry, the palette entries and the clean row opening `romeo-azdo.deleteBranches`. These need an F5 run on a clone of `playground`.

## 008: write slice (T020, stories 2, 3 and 4)

Run on 2026-11-16 on `playground` of `My Agile Project` with a Node harness that bundles the real flows (`src/vscode/pullRequestActions.ts`) and the real endpoint functions through the real gateway (PAT, Basic auth). Only the VS Code window is faked (the input box, quick picks, the steps of the completion, modals; the push of the clone is made with the pushes API). Throwaway branches, a throwaway story with a child task, and a merge-strategy policy (squash, semi-linear) and a reviewers policy scoped to a throwaway target branch; everything was removed afterwards (PRs completed or abandoned, branches, policies and items deleted).

| Step                                                                                  | Result                                                                                                                                                                           |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPullRequest`, branch not on the server                                         | Push offered (modal), then the title box (the story's title), then the confirmation naming source, target, `Links #82.` and the draft effect; PR created as a draft, item linked |
| `createPullRequest` again for the same branch                                         | The server's refusal shown as it is (`TF401179`, API-PR-11); nothing else changed                                                                                                |
| `publishPullRequest`                                                                  | Modal naming the effect; `isDraft` false afterwards                                                                                                                              |
| `autoCompletePullRequest` (three steps, reviewers policy unmet), `cancelAutoComplete` | Steps offered squash and semi-linear only (the policy); auto-complete set by me with the options; cancelled with the empty identity (API-PR-10), `autoCompleteSetBy` gone        |
| `completePullRequest`, someone pushes before the confirmation                         | 409 `GitPullRequestStaleException`: "Someone pushed…", PR still active, nothing merged                                                                                           |
| `completePullRequest` again, with a back from step 3 to step 2                        | Step 2 showed "#N has 1 open task; Azure DevOps will close it anyway" while the linked-items option was picked; completed (squash), source branch deleted, story Closed          |
| `showCiFailure` on the seed PR with a failed CI                                       | The failed build named by its evaluation, the failed step of its timeline, 16 log lines up to its error, no timestamps; the run URL                                              |

**Not checked live** (no way to drive the VS Code UI from here; unit tests on fakes cover them): the real quick pick (one instance reused between steps, the back button, the warning items), the notifications, the `romeo-azdo-ci:` document opening in an editor, the card's right-click menu with its context keys, and the `git push` of the clone.

## 009: write slice (T015, stories 2 and 3, scenario 4)

Checked on 2026-11-16 in `playground` of `My Agile Project`, with the real flows (`votePullRequest`, `reviewPullRequest`), the real endpoints and 008's store, a fake UI answering the picks, and a real clone of `playground` in a temporary folder. User 2 made the PR (required reviewer: User 1); the PR, its branches and the clone were removed afterwards.

| Step                                | Result                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The PR, vote 0                      | In "waiting", required, not "updated"                                                                                                                                                 |
| `votePullRequest` -5 with a comment | The pick offered the four votes (no Reset vote); `PUT` kept `isRequired` (API-PR-12); the comment is a text thread (API-PR-14); the PR left "waiting" and entered the history with -5 |
| User 2 pushes                       | The store read the iterations (-5 only): listed again as "updated since your vote", and not twice in the history (API-PR-13)                                                          |
| `reviewPullRequest`, worktree       | `<repo>.worktrees/<branch>` made with `git worktree add --track -b`, the pushed file in it; a second review found it by `git worktree list --porcelain` and made no second one        |
| Check out here                      | The branch made from the remote one and checked out in the clone                                                                                                                      |
| `votePullRequest` 10, Reset vote, 5 | Each saved with the role kept; the pick offered Reset vote once I had voted; approved moved from "waiting" to the history; the reset put it back as a reviewer with no vote           |
| The author completes it             | After `invalidate`, the history kept it as completed with my vote 5, from the `reviewerId` list (API-PR-15)                                                                           |

**Not checked live** (no way to drive VS Code from here; unit tests on fakes cover them): the real quick picks and input box, the card's right-click menu and its `adoPrReview` key, `vscode.openFolder` into a new window, the git extension's `fetch`/`checkout` (the same git commands were run through the CLI), and the opening of the linked work items in the browser (the test PR had none).

## Open checks

Things the specs depend on that the test organization could not show yet:

1. ~~Inherited process~~: done on 2026-11-14, see the section above.
2. **A gap between sprints over working days** (API-TEAM-11): is the ended sprint still current on a Monday when the next starts on a Wednesday?
3. **Overlapping sprints** (API-TEAM-12): which one is current on 16–20 November in CMMI. Can be read on 2026-11-16.
4. ~~Development links~~: verified (API-DEV-1).
5. **Sign-in through VS Code** (001): the Entra token of this machine is refused by the test organization (API-ORG-4); try the VS Code Microsoft sign-in with the personal account that owns the organization.
6. ~~The process-level types API~~: 17 KB for a whole process (API-PROCX-2). Still open: can a user without process permissions read it?
7. **Capacity days off** (003 story 3, scenario 3): fill the Capacity page of one sprint and read it back.
