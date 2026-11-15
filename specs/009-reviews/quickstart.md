# Quickstart: checking the read slice of 009

## Automated

```bash
npx vitest run src/core/reviews
```

Expected on the recorded seed of each project: two reviews, `sidebar/<R1>-review-required` first (required), then `sidebar/<R1>-review-optional`; none of the user's own PRs; nothing from a draft. The waiting time counts working days, 0 on the day of publication.

## By hand (F5, after 010 T041 and slice B)

The PRs tab of the sidebar lists "Waiting for your review" with the two seeded PRs, required first; the request log shows no request beyond 008's active list.
