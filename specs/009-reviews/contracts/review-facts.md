# Contract: what the read slice of 009 gives and takes

## Gives

`ReviewFacts` (to 010), the shape of [specs/010-sidebar/contracts/inputs.md](../../010-sidebar/contracts/inputs.md) §4, unchanged, built by `reviewFacts(active, meId, factOf)` of `src/core/reviews/reviews.ts`; and `workingDaysWaited` (`src/core/reviews/waiting.ts`) for the waiting time 010's PR card shows.

## Takes

- From 008's store: the project's active list (`PullRequestStore.active`) and the facts of its PRs (`factOf`). 009 registers `isWaitingForMe` with `PullRequestStore.watch(predicate)`, so the details of its PRs are read in the same cycle.
- From 001: the user's id. From 003: the working days of the user's first followed team.

## Promises

- No request of its own.
- A failed or unknown list never reads as "nothing waits".
