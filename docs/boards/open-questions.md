# Open questions

What is unknown or contradictory, and how to settle it. Move an item to the right file (and to `../azure-devops-api.md` when verified) once it is answered.

## With the PAT (now available in `.env`)

1. ~~Inherited process~~: answered (API-PROCX-*).
2. Can a Contributor (not an administrator) read `_apis/work/processes/...`? Test with a second, non-admin identity.
3. ~~Inherited Scrum, CMMI, Basic~~: done (API-PROCX-13 to API-PROCX-16).
4. ~~Card settings and status codes~~: answered (API-BOARD-9, API-TEAM-13).

## Waiting for a date

5. **Overlapping sprints**: on 2026-11-16 to 2026-11-20, which of CMMI Iteration 1 and Iteration 2 is current (API-TEAM-12)?
6. ~~Gap over working days~~: answered (API-TEAM-11).

## Experiments that can run now

7. ~~Development links~~: answered (API-DEV-1 to API-DEV-3).
8. ~~Dates~~: REST keeps the instant; the web UI stores midnight of the user's profile time zone (API-WI-9). Not tried: a profile east of UTC (it should store the previous UTC evening).
9. ~~Rich text emptiness~~: answered (API-WI-8).
10. ~~Mention format~~: answered (API-WI-11).
11. ~~Change type, move project~~: answered (API-DEL-3).
12. ~~Delete, restore, destroy~~: answered (API-DEL-1, API-DEL-2).
13. Which team `System.BoardColumn` follows (API-BOARD-4): not found (not the default, newest, last-moved team, nor lowest/highest id). Not worth more time: the extension reads the `WEF_…` fields.
14. Hidden-by-age: are closed items older than 183 days really missing from the board and sprint APIs, or only from the web UI?

## Contradictions in the docs

15. Backlog display limit: 999 (`boards/backlogs/create-your-backlog`) vs 10,000 (`organizations/settings/work/object-limits`).
16. Hidden closed items: 183 days vs "older than a year".
17. Fields per process (512 vs 1,024) and custom fields per type (64 vs 1,024).
18. Global PAT end: 2026-12-01 vs 2027-01-27.
19. Several macros documented as web-only work over REST (API-WIQL-10): treat the docs as conservative.

## Sign-in

20. Does the VS Code Microsoft authentication provider get a token that an MSA-owned organization accepts? The Entra docs say Entra apps don't support MSA users for Azure DevOps; try it with F5 against the test organization.

## Repos and pipelines

21. Why did PR build 2 of `playground` stay `notStarted` for more than 15 minutes while its job was assigned to a hosted agent (API-BLD-2), when a manual run of the same pipeline finished in 20 s? (Free-tier parallelism, a pending approval, or a stuck agent.) And why did the `trigger: main` CI not fire on the first merge (API-BLD-1)?
22. ~~Phase two needs a **second identity** in the test organization (a reviewer who is not the author) to verify 009 and the vote rules of 008.~~ **Answered (2026-11-15)**: a second identity is a member of the test organization. Its PAT (`AZURE_DEVOPS_EXT_PAT_2`, git-ignored `.env`) reads every project and repository.

## 010 verification checks (all answered on 2026-11-15)

23. ~~V1: does the process model keep the per-type state order?~~ Yes; `firstInProgressState` was added (010 research R3).
24. ~~V2: can one list give the status of pull requests linked to my items that I did not create?~~ Yes, one paged list of active pull requests per project (API-PR-7); CI, policies and comments still need per-PR reads.
25. ~~V3: does the git extension expose worktrees?~~ Yes from VS Code 1.142 (`state.worktrees`); `vscode/gitState.ts` (007 T012) falls back to `git worktree list --porcelain` below that (010 research R5).
26. ~~V4: does a `WebviewView`'s state survive a window reload?~~ Yes, without a serializer (010 research R7).
