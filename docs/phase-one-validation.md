# Phase one: validation against the four test projects

The specs of phase one were checked on 2026-11-14 against live answers of the test organization `dzegarra`, with a throwaway prototype that follows the specs (generic code, no process names; not part of this repository). Each row says what was checked and what came back. API facts are in [azure-devops-api.md](azure-devops-api.md).

## Seeded data

The four projects were empty. Each got the same shape, built only from each project's own metadata (the types were taken from the backlog configuration, the states from the categories):

| Item | Basic | Agile | Scrum | CMMI |
| --- | --- | --- | --- | --- |
| Epic (top portfolio level) | #1 | #10 | #22 | #34 |
| Feature (second portfolio level) | — | #11 | #23 | #35 |
| R1 "Pay with a saved card": mine, created in the previous sprint and moved to the current one, in progress, child of the Feature (or Epic) | #2 | #12 | #24 | #36 |
| Tasks of R1: one done (mine), one in progress (mine), one unassigned | #3, #4, #5 | #13, #14, #15 | #25, #26, #27 | #37, #38, #39 |
| R2 "Store cards securely": mine, not started, **predecessor of R1** | #6 | #16 | #28 | #40 |
| R3: copy of R2, unassigned, **Duplicate Of R2** | #7 | #17 | #29 | #41 |
| R4: mine, next sprint | #8 | #18 | #30 | #42 |
| R5: mine, completed | #9 | #19 | #31 | #43 |
| B1 bug: mine, **related to R1**, moved to `Resolved` where the process has that category | — | #20 | #32 | #44 |
| B2 bug: mine, **child of R1** | — | #21 | #33 | #45 |

Plus, in Scrum: **Team B** (own area `My Scrum project\Team B`, sprint `Release 1\B Sprint 1`, also Sprint 3) with PBIs #46, #47, and Bug #48 in area Team B but iteration Sprint 2 (selected only by the default team). In Agile: **Team C** (same area as the default team, sprint Iteration 2), to test shared sprints.

Sprint dates (today = Saturday 2026-11-14): Basic Sprint 1 9–20 Nov, Sprint 2 23 Nov–4 Dec; Agile Iteration 1 26 Oct–6 Nov, 2 9–20 Nov, 3 23 Nov–4 Dec; Scrum Sprint 1 19–30 Oct, 2 2–13 Nov, 3 16–27 Nov, 4–6 undated; CMMI Iteration 0 undated, 1 9–20 Nov, 2 16–27 Nov (overlap).

## Results

| Check | Spec | Basic | Agile | Scrum | CMMI |
| --- | --- | --- | --- | --- | --- |
| Levels read from the team's backlog configuration, with the project's names | 002/FR-001 | Epics › Issues › Tasks ✓ | Epics › Features › Stories › Tasks ✓ | Epics › Features › Backlog items › Tasks ✓ | Epics › Features › Requirements › Tasks ✓ |
| Hidden levels | 002/FR-001 | none ✓ | Epics ✓ | Epics ✓ | Epics ✓ |
| Bug placement follows the team | 002/FR-002 | no Bug type; Issue is the bug type ✓ | task level (#21 nested under #12, #20 own card) ✓; `off` / `asRequirements` / `asTasks` switched and read back ✓ | requirement level (#32, #33 cards) ✓ | task level (#45 nested under #36, #44 own card) ✓ |
| State category per type, not per name | 002/FR-004 | ✓ | Resolved = `Resolved` on Bug #20, `InProgress` on stories (metadata) ✓ | New and Approved both `Proposed` ✓ | Resolved = `Resolved` on Bug #44 ✓ |
| Effort and Order fields by role | 002/FR-007 | Effort, StackRank ✓ | StoryPoints, StackRank ✓ | Effort, BacklogPriority ✓ | Size, StackRank ✓ |
| No process names needed by the code | 002/FR-010 | the prototype ran unchanged on the four ✓ | ✓ | ✓ | ✓ |
| Current sprint = the server's | 003/FR-003 | Sprint 1 ✓ | Iteration 2 ✓ | Sprint 2 (ended yesterday, still current, API-TEAM-11) ✓; Team B: B Sprint 1 ✓ | Iteration 1 (undated Iteration 0 sorted last) ✓ |
| Shared sprint grouped once with its teams | 003/FR-004 | — | Iteration 2 [default team, Team C] ✓ | two sprints, one per team ✓ | — |
| Days left in working days | 003/FR-006 | 5 ✓ | 5 ✓ | 0: sprint ended, needs the "ended / next starts" text of 003 story 4 ✓ | 5 ✓ |
| Team not set up (no area, no sprints) | 003/FR-007 | — | — | Team B before set-up: no area, zero-GUID backlog iteration, "No current iteration" error ✓ | — |
| One query for all current sprints, limited to the project | 004/FR-001, FR-002 | ✓ (without the project condition it returns items of all four projects, API-WIQL-1) | ✓ | ✓ (two sprints in one `IN`) | ✓ |
| Cards and nested tasks | 004/FR-003, FR-005 | #2 [#3, #4, #5], #6, #9 closed ✓ | #12 [#13, #14, #15, #21], #16, #19 closed, #20 ✓ | #24 [#25, #26, #27], #28, #31 closed, #32, #33 (breadcrumb › #24), #48; B Sprint 1: #46, #47 ✓ | #36 [#37, #38, #39, #45], #40, #41, #43 closed, #44 ✓ |
| Breadcrumb up to the top level | 004/FR-008 | Epic #1 ✓ | Epic #10 › Feature #11 ✓ | Epic #22 › Feature #23 ✓ | Epic #34 › Feature #35 ✓ |
| "Not on any sprint board" marker | 004/FR-009 | — | — | only #48: "area My Scrum project\Team B belongs to Team B, which did not select My Scrum project\Sprint 2" ✓ | — |
| Predecessors open / closed | 005/FR-004 | #2 waiting for #6 ✓ | #12 waiting for #16 ✓ | #24 waiting for #28 ✓ | #36 waiting for #40 ✓ |
| Duplicates on both sides | 005/FR-006 | #6 has duplicate #7 ✓ | #16 has duplicate #17 ✓ | #28 has duplicate #29 ✓ | #40 has #41, #41 duplicate of #40 ✓ (#41 is mine: CMMI assigned it to its creator, API-WI-10) |
| Cold start cost (1–2 teams) | 006/SC-001 (≤ 15) | 7 ✓ | 8 (1 team), 12 (2 teams) ✓ | 12 (2 teams) ✓ | 8 ✓ |
| Idle refresh = 1 request, changed item only | 006/FR-007, FR-008 | — | idle: 0 ids; after a state change of #14: [14] ✓ | — | — |
| Link-only change not seen by "changed since" | 006/FR-009 | — | Related link #16↔#19: `rev` and `ChangedDate` unchanged, not returned; reporting links listed it ✓ | — | — |

### The inherited process (`My Custom project`, process "Agile Custom")

Customizations: custom state "In Review" (InProgress) on User Story, inherited "Resolved" hidden; custom Completed state "Released" on Bug (hides "Closed"); custom type Spike on the requirement level; custom portfolio level "Initiatives" (type Initiative) above Epics; requirement level renamed "Work items"; picklist field `Custom.Squad` with a "required in In Review" rule; type Issue disabled. Items #49 to #57.

| Check | Spec | Result |
| --- | --- | --- |
| Levels with the new names, the custom level first | 002/FR-001 | Initiatives (`Custom.7dc28fca-…`, hidden) › Epics (hidden) › Features › Work items [Spike, User Story] › Tasks [Task, Bug] ✓ |
| Custom state classified | 002/FR-004 | #51 In Review → `InProgress` ✓ |
| Item in a hidden state | 002/FR-005 | #52 Resolved (hidden) → `Unknown` ✓ |
| Custom Completed state | 002/FR-005 | #54 Released → `Completed`, folded as closed ✓ |
| Custom type at the requirement level | 004/FR-003 | Spike #56 is a card ✓ |
| Breadcrumb through the custom level | 004/FR-008 | Initiative #57 › Epic #49 › Feature #50 ✓ |
| Disabled type | 002/FR-009 | Issue #55 classified (`Completed` after closing it), listed under Other ✓ |
| Same code as the system processes | 002/SC-002 | the prototype ran unchanged; 8 requests ✓ |

The cold-start counts do not include the team list (1 request for all projects) and the states of types outside the backlogs (none were needed).

## Open checks

Things the specs depend on that the test organization could not show yet:

1. ~~Inherited process~~: done on 2026-11-14, see the section above.
2. **A gap between sprints over working days** (API-TEAM-11): is the ended sprint still current on a Monday when the next starts on a Wednesday?
3. **Overlapping sprints** (API-TEAM-12): which one is current on 16–20 November in CMMI. Can be read on 2026-11-16.
4. ~~Development links~~: verified (API-DEV-1).
5. **Sign-in through VS Code** (001): the Entra token of this machine is refused by the test organization (API-ORG-4); try the VS Code Microsoft sign-in with the personal account that owns the organization.
6. ~~The process-level types API~~: 17 KB for a whole process (API-PROCX-2). Still open: can a user without process permissions read it?
7. **Capacity days off** (003 story 3, scenario 3): fill the Capacity page of one sprint and read it back.
