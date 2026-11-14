# Implementation Plan: My work in the current sprints

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

Per refresh (cold):

1. WIQL `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.AssignedTo] = @Me AND [System.IterationPath] IN (<current sprint paths>)` (API-WIQL-1).
2. `POST _apis/wit/workitemsbatch` with `$expand: relations`, 200 ids per call, `errorPolicy: omit` (API-WI-1, API-WI-2).
3. One batch (fields only) for the missing parents, children, predecessors, duplicates (005/FR-003).
4. One batch per missing ancestor level (`System.Parent`, API-WI-3).

The prototype that validated the spec did exactly this in 7–12 requests (docs/phase-one-validation.md).

## Constitution check

I: the level of each item comes from `TeamBacklogModel` (002). II: unreadable items are counted, not reported. IV: SC-002/003. VI: the builder is pure.

## Modules

| Module | Responsibility | Tests |
| --- | --- | --- |
| `core/myWork/query.ts` | WIQL text (quoting doubled, paths), never an empty `IN` | quoting, no sprint → no query |
| `core/myWork/buildList.ts` | groups, cards, rows, context cards, Other section, closed fold, order | expected lists of docs/phase-one-validation.md for the 7 projects |
| `core/myWork/boardVisibility.ts` | "not on any sprint board" (story 5) | Scrum #48; unknown → silent |
| `store/myWorkStore.ts` | run the steps above, keep the model and the watermark (006) | |
| `views/myWorkTree.ts` | TreeView: sprint group → card → task rows; icons from type colour, state colour, category badge; tooltip with breadcrumb and waiting line | |

## TreeView mapping

- Sprint group: label "Iteration 2 · 5 days left", description = teams.
- Card: label "#12 Pay with a saved card", description "Active", icon = type icon tinted with the type colour (ThemeIcon fallback), children = task rows; context value carries category and level for menus.
- Closed fold: a collapsible "3 closed" node.
- Click: open in the browser (FR-012).

## Settings

`ado.myWork.boardVisibilityCheck` (default on).

## Order of work

1. Query + builder with fixtures. 2. Store with 002/003/005. 3. TreeView. 4. Board visibility marker (P3).
