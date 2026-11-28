# core/timeline

The pure logic of the Sprint timeline (014). No `vscode` or `react` imports: the host (`store/timelineStore.ts`), the protocol and the page all import from here. Tested with the fixtures of the four processes. Positions (`from`, `to`, `at`) are in days of the axis: 1.5 is the middle of the second day.

| Module                   | What it does                                                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`               | Shared data: `Axis`, `Span`, `Mark`, `TimelineRow`, `TimelineModel`.                                                                            |
| `axis.ts`                | The days axis of the chosen iterations: working days, weekends, brackets in lanes, hatched gap days, margins. Dates are walked in UTC (no DST). |
| `zoom.ts`                | Day width for each zoom step and its limits.                                                                                                    |
| `layout.ts`              | What is drawn on a lane: same-kind spans join into one bar, blips join a neighbour, marks of one kind at one moment merge with a count.         |
| `states.ts`              | A work item's updates become spans by state category (never by state name). "In review" is InProgress after the first PR publication.           |
| `phases.ts`              | A PR's phases (Implementation, Draft, Review, Ready to merge, merged) and its marks, split into rest and hover. Unknown history is approximate. |
| `codingStart.ts`         | When coding starts (first commit or task activation) and the spans of the linked task.                                                          |
| `asleep.ts`              | The zZ mark: InProgress work not updated for N working days. Off at 0 (`ado.timeline.asleepAfterDays`).                                         |
| `needsYou.ts`            | Which PRs need the user: waiting for their review, or with a next step of theirs.                                                               |
| `sections.ts`            | IN PROGRESS, WAITING FOR REVIEW and DONE: folding defaults and summaries by state.                                                              |
| `foldLevels.ts`          | Fold or unfold one level of the rows at a time.                                                                                                 |
| `taskBranch.ts`          | The task a branch or PR belongs to.                                                                                                             |
| `sprintShort.ts`        | "Sprint 12" becomes "S12" for the sprint chip.                                                                                                  |
| `labelWidth.ts`          | Clamp (200 px to 60 % of the panel), keys (16 px) and sanitizing of the pinned label column width.                                              |
| `viewModel.ts`           | Puts it all together: rows, labels (next step from `core/sidebar/track.ts`), side info, footer.                                                 |
| `noProcessNames.test.ts` | Greps the module for the state and type names of the four processes (constitution I, SC-004).                                                   |

## Rules

- The module knows no process: states come as categories, types as process colours and icon ids, the task level from the team's backlog levels.
- Unknown or missing history is drawn approximate (dashed), never as a warning.
- Nothing here reads or writes the network; every read is keyed and cached in the store.
