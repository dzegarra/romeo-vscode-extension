# Quickstart: check the sidebar (010)

How to see that each story works, on the test organization. What the code does is in [plan.md](plan.md), and the shapes are in [contracts/](contracts/).

## Prerequisites

- The test organization (`dzegarra.visualstudio.com`) with the seeded work items of docs/phase-one-validation.md.
- **Slice B only**: the seeded pull requests and builds (research R10). `node scripts/seed-pull-requests.mjs --part 1` needs `AZURE_DEVOPS_EXT_PAT` in `.env`; `--part 2` also needs the second identity's `AZURE_DEVOPS_EXT_PAT_2`.
- `npm install`, then `npm run build`.

## Automated checks

```sh
npx vitest run src/core/sidebar        # strip, counts, filters, track, finish, queue on the five fixtures
npx vitest run --project stories       # every new component state
npx vitest run --project browser src/webview/myWork   # tabs, keys, filters, reveal
npm run check                          # everything, once at the end
```

Expected: story 6's scenarios pass as unit tests on the Basic, Agile, Scrum, CMMI and Custom fixtures, with no test naming a process in the code under test (002/FR-010 scan).

## By hand (F5, "Run Extension")

Use each project in turn (**Choose Project**), at a sidebar width of about 300 px, then 260 px.

| Story | Do                                                                                                     | Expect                                                                                                                                                                     |
| ----- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Open the sidebar                                                                                       | Strip with the iteration's own name ("Iteration 2" in Agile, "Sprint 2" in Scrum), days left and segments; three tabs with counts; Now selected the first time             |
| 1     | Select PRs, reload the window                                                                          | PRs is still selected (check V4)                                                                                                                                           |
| 1     | Scrum: follow the default team and Team B (**Choose Teams**)                                           | The strip shows the sprint with both dates that ends first, with "· 1 with other dates"                                                                                    |
| 1     | Scrum on a day after a sprint ended and before the next starts                                         | "Ended · next starts <date>", every segment past, nothing highlighted                                                                                                      |
| 4     | Work tab: type an id, then hide a category                                                             | One card left; then the category's cards gone and the badge reads 1; "N hidden by filters" at the end                                                                      |
| 4     | Basic: open the filters                                                                                | No Resolved or Removed values offered                                                                                                                                      |
| 4     | Switch to another project and back                                                                     | Each project keeps its own filters                                                                                                                                         |
| 2     | Now tab with the part 1 seed                                                                           | finish entries for the items whose PRs merged in their first `InProgress` state; none for the copies moved on ("Resolved", "In Review"); one clean row "N branches can go" |
| 2     | Now tab with the part 2 seed                                                                           | review, unblock, ship, in that order; the count excludes the clean row                                                                                                     |
| 3     | Agile: check out the branch of #12 (its PR has a failing build)                                        | #12 under "Working on", with Branch and Pull request passed, CI as your move, and a caption naming CI                                                                      |
| 3     | Agile: bug #21 inside #12 with its own PR                                                              | #21 has no track; its PR counts for #12's track                                                                                                                            |
| 2     | Sign out of the second source (block the reviews request in the request log, or go offline after load) | Now says reviews could not be loaded; no "Nothing needs you"; the PRs count drops its reviews part                                                                         |
| all   | Switch themes: dark, light, both high contrast                                                         | Everything legible; station states differ by shape, not only colour                                                                                                        |
| all   | **Show request log** after 10 minutes idle with the sidebar open, then hidden                          | About 3 requests per cycle while visible; none while hidden; none on tab switches (SC-002)                                                                                 |

Record the results in docs/phase-one-validation.md, in a new "010" section, project by project (SC-001).
