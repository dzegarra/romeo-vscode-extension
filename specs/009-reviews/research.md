# Research: Pull requests waiting for my review (read slice)

## R1. The list: 008's active list, filtered locally

**Decision**: the reviews come from the project's active PR list that 008's store reads once per cycle (008 research R2), filtered locally: not mine, not a draft, my reviewer entry (`reviewers[].id` = me) with vote 0 and not declined (`hasDeclined`).

**Rationale**: FR-001 asks for one request per project; `searchCriteria.reviewerId` works (API-PR-9) but would be a second request per cycle for the same PRs. Filtering 008's list keeps the sidebar at one PR request per cycle.

**Checked on the seed**: in each project the second identity's two PRs name the user as required and optional reviewer with vote 0; the user's own PRs never qualify (the author cannot be a required reviewer, API-PR-2, and is excluded anyway).

## R2. Order and waiting time (scenarios 1, 3; FR-003)

**Decision**: required first, then by publication time, oldest first; ties by PR id. Publication is 008's `publishedAt` (the last `IsDraftUpdate` thread, else creation, 008 research R6). The waiting time is the number of working days of the user's first followed team from the publication day to today, the publication day excluded and today included (a PR published today waits 0 days), counted as 003 counts days left (`workingDaysLeft`).

## R3. "Updated since your vote" (scenario 4): not in this slice

**Decision**: a PR where my vote is -5 is not listed in this slice.

**Rationale**: listing it needs the time of my vote (`VoteUpdate` thread) and of the author's later push (iterations, API-PR-5); the seed has no push after a vote, so the rule cannot be verified yet (constitution V). Leaving it out shows less, never a false request (constitution II). It comes with 009's own plan, after a seeded case.

## R4. Reviews through a group: not in this slice

**Decision**: only my own reviewer entry counts. A PR that asks a team I belong to (`isContainer: true`) is not listed.

**Rationale**: the spec leaves open whether such a PR is listed always or only while no member voted ([NEEDS CLARIFICATION] in spec.md), and knowing my groups costs a request this slice does not need. Constitution II: show less until the rule is decided.
