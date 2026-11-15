# Data model: The sidebar (010)

The entities of the spec (Key Entities) as the pure modules of `src/core/sidebar/` build them. Every entity is plain, serialisable data. The inputs they are built from are in [contracts/inputs.md](contracts/inputs.md), and what the page receives is in [contracts/view-model.md](contracts/view-model.md).

## SidebarState (personal, no request)

| Field             | Type                                    | Kept in                                                          | Rules                                                                                                      |
| ----------------- | --------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `tab`             | `"now" \| "work" \| "prs"`              | webview state                                                    | First open: `now` (FR-001). A reveal sets `work` (story 1.7).                                              |
| `density`         | `"normal" \| "compact"`                 | webview state                                                    | One value for the Work and PRs tabs. The Now queue is always compact, "Working on" always normal (FR-013). |
| `unfolded`        | card keys (`wi:<id>`, `pr:<repo>/<id>`) | webview state                                                    | Pruned to the cards still listed, at most 200.                                                             |
| `search`          | string                                  | webview state (to restore it), posted to the host, which filters | Trimmed; matching is case-insensitive (FR-008). The host keeps the last text in memory per view.           |
| `filterPanelOpen` | boolean                                 | webview state                                                    |                                                                                                            |
| `filters`         | FilterSet                               | `globalState`, key `sidebar.filters:<org>/<project>`             | FR-009. Never in workspace settings.                                                                       |
| `revealId`        | work item id, optional                  | memory of the page                                               | Lets the item through the filters until the next filter change (Edge Cases).                               |

## FilterSet

| Field              | Type                             | Rules                                                                            |
| ------------------ | -------------------------------- | -------------------------------------------------------------------------------- |
| `hiddenTypes`      | type names                       | Type names are per project, so the key of the FilterSet includes the project.    |
| `hiddenCategories` | state categories, plus `Unknown` | Only the five categories and `Unknown` (002/FR-005), never state names (FR-020). |
| `hiddenPrStatuses` | 008 status ids, plus `none`      | The ids of 008's pure status module, plus `none` for "No PR".                    |

Derived, never stored:

- **`valuesPresent`**: per filter, the values some card has, in the process order (types in backlog order, categories in the order of 004/FR-016).
- **`hiddenInUse`**: the count of hidden values that are also present. This is the badge (FR-009, Edge Cases).
- **Default**: nothing hidden. **Reset to default** returns to it, and **Show all** also clears the search (story 4.6).

Matching rules (`filters.ts`):

1. A card passes when its type, its category and its main pull request status (research R4) are not hidden, **and** its id, title or a linked branch name contains the search text.
2. Task-level rows inside a card are never filtered.
3. A card being worked on (WorkingOn) ignores the category and PR status filters, but not type or search (story 4.5).
4. `revealId` ignores every filter.

## SprintStrip

| Field        | Type                                       | Rules                                                                                                                                     |
| ------------ | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `sprint`     | 003 Sprint (id, name, path, start, finish) | The current sprint with both dates that ends first, among the followed teams (story 1.4).                                                 |
| `days`       | `("past" \| "today" \| "left")[]`          | One per working day of the first team of the sprint (003/FR-006), first and last day included.                                            |
| `daysLeft`   | number                                     | Today and the last day included. `0` when the finish date has passed: a sprint stays current until the next one starts (API-TEAM-11).     |
| `ended`      | `{ nextStart?: date }`, optional           | Set when the finish date has passed: every day `past`, the text "Ended · next starts <date>" or "Ended", never `urgent` (spec story 1.3). |
| `lastDay`    | boolean                                    | "Last day" instead of "1 day left".                                                                                                       |
| `urgent`     | boolean                                    | `daysLeft <= 2` and not `ended`.                                                                                                          |
| `teams`      | team names                                 | The teams of that sprint.                                                                                                                 |
| `otherDates` | number                                     | Followed teams whose current sprint has other dates or no dates. Shown as "· M with other dates".                                         |
| `tooltip`    | lines: team, sprint name, dates            | Every followed team.                                                                                                                      |

There is no strip when no followed team has a current sprint with both dates (story 1.5), and a skeleton while 003 is loading.

## NeedsYouEntry

| Field     | Type                                                                                 | Rules                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `verb`    | `"review" \| "unblock" \| "finish" \| "ship" \| "clean"`                             | The order of the queue is this order (story 2).                                                                       |
| `subject` | `{ kind: "pr", key }` \| `{ kind: "workItem", id }` \| `{ kind: "branches", count }` | `clean` is the only `branches` entry, and there is at most one.                                                       |
| `reason`  | short text                                                                           | Unblock: changes requested, conflicts, CI failed, unresolved comments (008). Finish: "PR merged · every task closed". |
| `order`   | number                                                                               | Inside a verb: review in 009's order; unblock and ship oldest publication first; finish in backlog order.             |

Rules (`queue.ts`):

1. Each subject appears once, under its first verb (story 2.6).
2. A work item whose only reason would be its own pull request already under unblock is not repeated.
3. A verb whose source is `failed` or `unknown` adds no entries, and the result says which sources were missing (`missing: ("reviews" | "pullRequests" | "branches")[]`), so the page shows "Couldn't load reviews" rather than an empty state.
4. The queue count is the number of entries without `clean` (story 2.4).

## Track

| Field      | Type                        | Rules                                                                                                                     |
| ---------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `stations` | six `{ id, state, label? }` | `id` ∈ branch, pullRequest, ci, review, readyToMerge, finished. `state` ∈ `passed`, `inFlight`, `yourMove`, `notReached`. |
| `followed` | pull request key, optional  | Research R4.                                                                                                              |
| `lookAt`   | station id                  | The first `yourMove`, else the first station not `passed` (FR-006).                                                       |
| `caption`  | text                        | Names `lookAt`, with its label ("draft", "<state name>", "removed", "branch pushed"…) and "+N PRs" (story 3.8).           |

Station rules (`track.ts`, `finish.ts`), in order:

| Station      | `notReached`                                                 | `inFlight`                                                         | `yourMove`                               | `passed`                            |
| ------------ | ------------------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------- | ----------------------------------- |
| branch       | no linked branch, no PR                                      |                                                                    |                                          | a linked branch or a PR             |
| pullRequest  | no PR, or only abandoned ones                                | draft ("draft")                                                    |                                          | published or completed              |
| ci           | not published, or no build                                   | queued or running                                                  | failed or partially succeeded            | succeeded, or the PR is completed   |
| review       | not published                                                | waiting for votes                                                  | a reviewer asked for changes (-5 or -10) | required approvals in, or completed |
| readyToMerge | something still blocks                                       | nothing blocks, with auto-complete                                 | nothing blocks, without auto-complete    | completed                           |
| finished     | otherwise, and every station of a `Removed` item ("removed") | PRs completed, item in a later `InProgress` state ("<state name>") | the finish condition (research R3)       | category `Resolved` or `Completed`  |

**`yourMove` only for the user's own move**: on a pull request with `mine = true`, and for Finished on an item assigned to the user. On anyone else's pull request, a cell that says `yourMove` in the table is `inFlight`, with "<author>'s move" in its tooltip (spec story 3.6, FR-006). A station whose input is `unknown` is `notReached`, with no caption about it (constitution II). A compact card shows the same six states as segments (story 3.9).

## WorkingOn

| Field      | Type          | Rules                                                                        |
| ---------- | ------------- | ---------------------------------------------------------------------------- |
| `here`     | work item ids | Items of the branch checked out in this window, by 007's rule (007 story 3). |
| `worktree` | work item ids | Items of branches checked out in other worktrees, minus those in `here`.     |

Shown as Normal cards with their track under the queue, `here` first (FR-007). In the Work tab they stay in place with a branch icon, or a worktree icon for `worktree`.

## State transitions

- **Tab**: `now → work` on a reveal. Otherwise only the user changes it.
- **Card density**: compact ⇄ normal on a click or Enter/Space (FR-013). The unfolded state of a card is kept until the list's own density changes.
- **Filters**: any change clears `revealId`. Reset sets the default; Show all sets the default and clears the search.
