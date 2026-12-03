# Implementation Plan: PR data freshness

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

Port the old keyed freshness (`OLD/pullRequests/pullRequestRefresh.ts`) into `src/core/pullRequests/refresh.ts` and move `PullRequestStore`'s details onto it: evaluations keyed by the policy key (FR-002), threads as a part with 018's 10 min age (FR-004). Fill the PR card's `hereKind` from facts held (FR-005) and give the sidebar's Open last CI run the builds named by the evaluations held (FR-006). No new endpoint, no new UI.

## Technical Context

**Requests** (FR-007): first refresh 25, unchanged (pinned test, `src/store/myWorkStore.test.ts`). Then per refresh: 1 evaluation read per shown PR whose policy key changed (old fingerprint + target commit + unresolved count + linked ids); while the PRs tab is shown, ≤ 1 evaluation and ≤ 1 thread read per shown PR per 10 min (FR-003, FR-004), 0 while hidden; 60 s re-reads of pending evaluations as today; thread re-reads as 018 (≤ N per 10 min for N shown PRs, PRs tab shown only). Here mark and CI run: 0. **Scope**: one pure module, one store, two view-model inputs, the menu wiring.

## Constitution Check

- I: nothing names a type, state or policy; build evaluations are told by `context.buildId`, not by a policy type id or name. II: unknown unresolved count or links leave their slot of the key unknown (no change); no git facts, no here mark; no build named, no entry. III: reads only. IV: FR-007, first refresh stays 25. V: `lastMergeTargetCommit` is in the recorded list answers; a task adds it to `docs/azure-devops-api.md` (API-PR-7 row). VI: key, freshness, here kind and run choice pure in `src/core/`, tested on the four fixtures.
- IX: no UI change (the here mark and the menu entry are built and approved: 018, 017).

## Project Structure

```text
src/core/pullRequests/refresh.ts      port: CachedPart, isFresh(part, key, now, ttl), policyKey, policiesSettled (+ test)
src/core/pullRequests/facts.ts        fingerprint folded into policyKey (kept as its alias for the iterations of 009)
src/core/answers.ts                   PullRequestAnswer.lastMergeTargetCommit?, PolicyEvaluation.context.isExpired?
src/store/pullRequestStore.ts         DetailsEntry → { evaluations: CachedPart, threads: CachedPart }; evaluations re-read after a thread re-read that moved the key; policyRunsOf(key)
src/core/actions/lastRun.ts           policyRunToOpen(evaluations) (+ test)
src/core/cards/pullRequestCard.ts     prHereKind(pr, branches) (+ test)
src/core/sidebar/prs.ts, viewModel.ts pass the branch facts to prCard / reviewCard / reviewedCard
src/extension.ts                      hasRun and lastRunUrl: team runs, else policyRunsOf
docs/azure-devops-api.md              lastMergeTargetCommit, isExpired (verified on the test org)
```

**Structure Decision**: pure shared rules in `core/pullRequests/` (020, 024, 028 import them); the store only holds the parts.

**UI**: No UI. `PullRequestCard` already draws `hereKind` (018, approved, canvas v181 board "Cards (spec 018)"); 019b only sets it. Open last CI run is 017's entry.

### Logic ported (old project → here)

- `pullRequests/pullRequestRefresh.ts` (`CachedPart`, `isFresh`) → `core/pullRequests/refresh.ts`: the TTL is a parameter (threads and settled evaluations 10 min, PRs tab shown only)
- `policyKey`, `PolicyInputs` → same file: + merge status and auto-complete setter (our fingerprint); `runs` dropped: the sidebar holds none, pending evaluations already re-read every 60 s
- `policiesSettled` → same file: `PENDING` of the store moves here; only enabled evaluations count
- `shouldReadCompleted` → same file: replaces the store's `COMPLETED_EVERY_MS` checks: also re-read my completed PRs when an active one left the list (old MYPR-LIST-8), 0 extra on the first refresh
- `pullRequestExtras.ts` `fetchPolicies` → `PullRequestStore.readDetails`: project-scoped as today
- `pullRequestExtras.ts` `fetchWorkItems` (links part) → not ported now: 020 reads PR → work items through `refresh.ts`
- `pullRequests/pullRequestCard.ts` `pullRequestHereKind` → `core/cards/pullRequestCard.ts` `prHereKind`: from `BranchFacts.current` / `worktrees` (repo id + branch), not the old git model

## Decisions

- Fold 018's thread TTL into `CachedPart`: one model for every part; `THREADS_TTL_MS` and `rereadStaleThreads` keep their behaviour and counts (FR-004); rejected keeping a separate `threadsAt` field because 020 adds parts of its own.
- Target commit in the key: a build policy expires when the target moves (old PR-POLICY-4); costs only when it moved. Settled evaluations also age out after 10 min while the PRs tab is shown (owner, FR-003): `rereadStaleThreads` becomes `rereadStale`, same tab-shown hook, reading threads and evaluations past their age.
- A thread re-read that changes the unresolved count re-reads that PR's evaluations in the same cycle (spec US1-2): the comment policy follows it; ≤ the thread re-reads that changed something.
- Linked ids in the key: the ids the cards link (`workItemsOf`); a PR no card links has them unknown (slot `null`, as old).
- Sidebar CI run from the build evaluations (API-PR-3, API-BLD-2): rejected one first, then the highest `buildId`; team runs win when held (more complete: every run of the push). Rejected a build list read per refresh (API-BLD-8, +1 request; owner chose 0 requests).
- `shouldReadCompleted` (old MYPR-LIST-8): port, as the old project's own freshness rule for the completed list; never adds a request on the first refresh.

## Data

```ts
interface CachedPart<T> {
  value: T;
  key: string;
  readAt: number;
}
interface PolicyInputs {
  sourceCommit?;
  targetCommit?;
  isDraft;
  mergeStatus?;
  autoCompleteBy?;
  reviewers: { id; vote; isRequired }[];
  unresolvedThreads?: number;
  workItemIds?: readonly number[];
}
// store: details: Map<prKey, { evaluations: CachedPart<PolicyEvaluation[]>; threads: CachedPart<PullRequestThread[]> }>
```

## Checks

1. Request log: first sidebar refresh 25 requests; an idle second refresh reads no evaluation; with the PRs tab shown, each shown PR's evaluations and threads once per ~10 min, none while hidden.
2. Resolve a comment on a PR with a comment policy, PRs tab shown: within ~10 min its evaluations are read once and the card's status moves.
3. Merge into a PR's target branch with a build policy: the next refresh reads that PR's evaluations; the card no longer says CI passed when the policy expired.
4. Check out a PR's source branch: its card shows the here mark; in another worktree, the worktree mark; on the four test projects.
5. Timeline never opened: right-click a PR card with a build policy → Open last CI run opens that build.

**Live results (2026-12-01)**, test org, real Gateway and stores, request log by path:

1. First refresh on My Scrum: 26 (1 query, 4 batches, 3 lists, 9 threads, 9 evaluations), one batch above the fixture's 25 (the org's items differ); plus 12 context reads the pinned test stubs. Idle second refresh: 1 list, 0 evaluations, 0 threads. Tab shown at +10 min: 1 thread per PR, 3 evaluations (two aged out, one key change), polled queued ones aside; hidden: threads 0, settled evaluations 0 (polls only).
2. Comment resolved and my vote changed on PR 54 (evaluations re-read at +5 min); at +10 min its threads re-read, unresolved count 1 to 0, evaluations read once (age 5 min, not due).
3. `main` refuses pushes (TF402455) and no bypass was used. Retargeting a throwaway PR (merge target commit moved) read its evaluations once, an idle refresh 0. After a retarget to `main` the Build policy shows queued, isExpired=false. Not seen: a passed build going stale (the server recomputes the merge target lazily).
4. Here and worktree marks right on five projects (basic, CMMI, custom, scrum, agile): current, worktree, none for the rest; same branch in another repository none; git unread none.
5. `policyRunToOpen` gave build ids on PRs 22, 23, 24, 54, 75; only 77 (PR 75) still exists (200), 29, 30, 31 and 64 are 404 (old builds purged).
