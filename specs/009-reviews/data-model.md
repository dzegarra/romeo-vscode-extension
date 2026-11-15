# Data model: Pull requests waiting for my review (read slice)

The output is `ReviewFacts` of [specs/010-sidebar/contracts/inputs.md](../010-sidebar/contracts/inputs.md) §4.

## Waiting for me (`core/reviews/reviews.ts`)

`isWaitingForMe(pr, meId)`: active, not a draft, not created by me, and a reviewer entry with `id` = me, `vote` 0 and not `hasDeclined` (research R1, R3, R4).

## ReviewFact

| Field         | Rule                                                                                    |
| ------------- | --------------------------------------------------------------------------------------- |
| `pr`          | 008's `PullRequestFact` of that PR (`mine` false)                                       |
| `required`    | my reviewer entry's `isRequired`                                                        |
| `publishedAt` | the fact's `publishedAt` (008 research R6)                                              |
| `order`       | the position after sorting: required first, then `publishedAt` oldest first, then PR id |

## ReviewFacts

| Field     | Rule                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------- |
| `waiting` | `known` from 008's active list when known; `failed` when it failed; `unknown` before the first read |

## Waiting time (`core/reviews/waiting.ts`)

`workingDaysWaited(publishedAt, today, workingDays)`: the working days after the publication day up to today included (0 for a PR published today), with the team's `workingDays` (003).
