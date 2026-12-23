# core/timeline

The pure logic of the Sprint timeline (014). No `vscode` or `react` imports: the host (`store/timelineStore.ts`), the protocol and the page all import from here. Tested with the fixtures of the four processes. Positions (`from`, `to`, `at`) are in days of the axis: 1.5 is the middle of the second day.

| Module                   | What it does                                                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`               | Shared data: `Axis`, `Span`, `Mark`, `TimelineRow`, `TimelineModel`.                                                                            |
| `axis.ts`                | The days axis of the chosen iterations: working days over `timelineRange` (2 working days beyond each edge), weekends if shown, gap days. UTC.  |
| `boardRows.ts`           | What the shared board pieces get (058): the scale of the axis days (index for index), the sprint rows of the chosen iterations, `spanDays`.     |
| `zoom.ts`                | Zoom in percent (50 to 1000, 64 px a day at 100 %): the steps of − and + (1.25), the wheel, the scroll that keeps the day under the pointer.    |
| `layout.ts`              | What is drawn on a lane: same-kind spans join into one bar, blips join a neighbour, marks of one kind at one moment merge with a count.         |
| `states.ts`              | A work item's updates become spans by state category (never by state name). "In review" is InProgress after the first PR publication.           |
| `phases.ts`              | A PR's phases (Implementation, Draft, Review, Ready to merge, merged) and its marks, split into rest and hover. Unknown history is approximate. |
| `codingStart.ts`         | When coding starts (first commit or task activation) and the spans of the linked task.                                                          |
| `asleep.ts`              | The zZ mark: InProgress work not updated for N working days. Off at 0 (`romeo-azdo.timeline.asleepAfterDays`).                                  |
| `needsYou.ts`            | Which PRs need the user: waiting for their review, or with a next step of theirs.                                                               |
| `sections.ts`            | IN PROGRESS, WAITING FOR REVIEW and DONE: folding defaults and summaries by state.                                                              |
| `foldLevels.ts`          | Fold or unfold one level of the rows at a time.                                                                                                 |
| `taskBranch.ts`          | The task a branch or PR belongs to.                                                                                                             |
| `sprintShort.ts`         | "Sprint 12" becomes "S12" for the sprint chip.                                                                                                  |
| `labelWidth.ts`          | Clamp (200 px to 60 % of the panel), keys (16 px) and sanitizing of the pinned label column width.                                              |
| `viewModel.ts`           | Puts it all together: rows, labels (next step from `core/track/track.ts`), side info, footer.                                                   |
| `teamSections.ts`        | The whole-team snapshot (`core/team`) becomes person sections: header, summary, read-only rows, waiting for review, days off.                   |
| `noProcessNames.test.ts` | Greps the module for the state and type names of the four processes (constitution I, SC-004).                                                   |

## Rules

- The module knows no process: states come as categories, types as process colours and icon ids, the task level from the team's backlog levels.
- Unknown or missing history is drawn approximate (dashed), never as a warning.
- Nothing here reads or writes the network; every read is keyed and cached in the store.

## Whole team scope (015)

- **Scope**: Mine (014) or Whole team, chosen with the toggle and kept per user. In Whole team the view is one section per person under the same axis: the user ("You") first, then each chosen person by name, also with no items. The data comes from `core/team` and `store/teamWorkStore.ts`; this module only maps it (`teamSections.ts`), and `core/team` imports nothing from here.
- **Person sections**: header (avatar, name, summary), rows indented under a rail in the person's colour. IN PROGRESS and DONE as in Mine, collapsed at first. The summary names up to three facts ("your #N waits on <name>", "N reviews for you", "N asleep"...). Folds are kept per person (`romeo-azdo.timeline.folds`).
- **Read-only rows**: the same rows as the user's, with no action (no Create pull request, no Checkout), "CI failed" without details. After the bar, text says what links the row to the user ("your review 5 h", "<name> waits"). Their implementation start is the task's activation, else the item's, drawn approximate; their commits are never read. Expanding a row reads its PR history as in Mine, and only then.
- **Waiting for review**: per person, the open published PRs where they are a reviewer who has not voted, as rows from publication to now ("your PR" when the user wrote it).
- **Days off**: from the sprint's Capacity page (current sprint only), hatched over the person's rows by the board grid (the pointer goes through), "OFF" and "N days off" in their header, and above each axis day the avatars of who is off (the user's in amber, three at most then "+N"). A day off of every team read is an axis day off like a weekend; in Mine, the user's own days off.
- **Footer**: loading, errors with Retry and the nobody-chosen hint appear only there; nothing is added to the header at runtime.
