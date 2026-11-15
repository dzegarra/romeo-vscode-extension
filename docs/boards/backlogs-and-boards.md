# Backlogs and Kanban boards

Page paths are under `https://learn.microsoft.com/en-us/azure/devops/boards/`.

## Backlogs

- Each team has a product backlog (requirement level) and a portfolio backlog per portfolio level, plus a sprint backlog per selected sprint. They are created with the team, never added by hand (`backlogs/backlogs-overview`).
- **Order** = position, stored in a hidden field: `Microsoft.VSTS.Common.BacklogPriority` (Scrum) or `Microsoft.VSTS.Common.StackRank` (Basic, Agile, CMMI) (verified API-PROC-3). Never bulk-edit it: every item would get the same value. The backlog can't be sorted by a column.
- **Parents** view: shows Epics/Features above the items, also parents owned by other teams (marked ℹ, can't be reordered). With a filter, the list is flat unless "Keep hierarchy with filters" is on.
- **Hidden from a backlog**: Completed (and Removed) items; InProgress items when "In progress items" is off; closed items whose Changed Date is older than 183 days (cloud); a parent of the same category as its child ("only the leaf node appears"); a parent from a project with another process; disabled types.
- Display limits: 999 items per backlog (`backlogs/create-your-backlog`) vs 10,000 (`object-limits`), see [open-questions.md](open-questions.md).
- Natural hierarchy: Epic → Feature → requirement → Task. Bugs tracked as requirements nest under Features; as tasks, under requirements. Same-level parent-child links break reordering (`backlogs/resolve-backlog-reorder-issues`).

## Bugs

Per team, Board settings › Working with bugs (`organizations/settings/show-bugs-on-backlog`): as Requirements (product backlog and board, estimable, in velocity), as Tasks (sprint backlog and taskboard; not on Delivery Plans), or not shown (queries only). Changing it usually needs the board columns remapped. Verified: API-TEAM-5, API-BOARD-2.

## The Kanban board

One board per backlog level of a team, hidden levels included (API-BOARD-1). Configuration is per team and never shared, even with shared areas (`boards/customize-cards`).

### Columns

- Each column maps one state of every type of the level (`stateMappings`, API-BOARD-2). Column types: **incoming** (first column, the Proposed default state), **inProgress**, **outgoing** (last column, the Completed state). Removed needs no column. An unmapped state does not show on the board.
- Several columns may map the same state (verified: "Active" and "Code review" both map Active). Moving a card between them changes only the board field; moving into a column with another state changes State (API-BOARD-5).
- **Split column**: Doing / Done halves (`isSplit`), stored in the Done field. **Definition of done**: free text per column (`description`). **WIP limit** (`itemLimit`): soft, only highlighted; guidance is 2–3 items per person.
- Renaming a column breaks queries that filter on the column name.

### Swimlanes

Up to 50 per board; a Default lane (unnamed, `name: null`, can't be deleted or have rules); swimlane rules move cards by field values (5 per lane, 25 per board, AND only) (`boards/expedite-work`; verified API-BOARD-7).

### Where the position is stored

| Field                                                              | Meaning                                    | Note                                                                                      |
| ------------------------------------------------------------------ | ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `WEF_<id>_Kanban.Column`                                           | the card's column on **that team's** board | one set per team board the item is on (API-BOARD-3); writable: moving a card = writing it |
| `WEF_<id>_Kanban.Column.Done`                                      | in the Done half of a split column         |                                                                                           |
| `WEF_<id>_Kanban.Lane`                                             | swimlane name; absent in the Default lane  |                                                                                           |
| `System.BoardColumn`, `System.BoardColumnDone`, `System.BoardLane` | the same values for one of the boards only | read-only (`TF401326`); not reliable with several teams (API-BOARD-4)                     |

`System.Board*` follow one team's board, chosen by an unknown rule and updated one save late (API-BOARD-4): never use them when teams share items. Lane writes are ignored silently in the first column and for unknown lanes (API-BOARD-7).

Get a board's own field names from `GET {project}/{team}/_apis/work/boards/{board}` → `fields.columnField`, `doneField`, `rowField`. Changing State moves the card to the first column of that state on every board (API-BOARD-6).

### Cards

Per team and level: which fields show per type, style rules (query-like conditions, AND, first match wins), tag colors, annotations (tasks, tests, pull requests), card reordering ("keep backlog order" or free within a column) (`boards/customize-cards`). Read through `…/boards/{board}/cardsettings` (fields per type) and `…/cardrulesettings` (style rules, tag colors) (API-BOARD-9).

### Filters

Per user, kept until cleared. OR within a field, AND across fields; tags OR by default. Options come from the loaded items only (`backlogs/filter-backlogs-boards-plans`).

### Limits

1,000 cards outside the first and last columns; 50 swimlanes; 25 swimlane rules.
