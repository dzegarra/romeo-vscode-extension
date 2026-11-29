# Implementation Plan: My work in the current sprints

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

Per refresh (cold):

1. WIQL `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.AssignedTo] = @Me AND [System.IterationPath] IN (<current sprint paths>)` (API-WIQL-1).
2. `POST _apis/wit/workitemsbatch` with `$expand: relations`, 200 ids per call, `errorPolicy: omit` (API-WI-1, API-WI-2).
3. One batch (fields only) for the missing parents, children, predecessors, duplicates (005/FR-003).
4. One batch per missing ancestor level (`System.Parent`, API-WI-3).

The card fields of FR-017 and FR-018 (`System.Rev`, `System.ChangedBy`, `System.Tags`, the Effort role's field) come with steps 2 and 3, and the predecessors' titles and states of FR-019 with step 3: no extra request.

The prototype that validated the spec did exactly this in 7–12 requests (docs/phase-one-validation.md).

## Constitution check

I: the level of each item comes from `TeamBacklogModel` (002). II: unreadable items are counted, not reported. IV: SC-002/003. VI: the builder is pure.

## Modules

| Module                           | Responsibility                                                                                                                   | Tests                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `core/myWork/query.ts`           | WIQL text (quoting doubled, paths), never an empty `IN`                                                                          | quoting, no sprint → no query                                     |
| `core/myWork/buildList.ts`       | groups, cards, rows, context cards, Other section, closed fold, order                                                            | expected lists of docs/phase-one-validation.md for the 7 projects |
| `core/myWork/boardVisibility.ts` | "not on any sprint board" (story 5)                                                                                              | Scrum #48; unknown → silent                                       |
| `core/myWork/sections.ts`        | split a sprint's cards into the status sections of FR-016                                                                        | order, empty sections dropped, Unknown section                    |
| `core/myWork/seen.ts`            | the "changed" flag of FR-017 from the revisions, the last changer and the seen revisions                                         | first load: no dots; my own change: no dot; select clears         |
| `store/myWorkStore.ts`           | run the steps above, keep the model and the watermark (006)                                                                      |                                                                   |
| `store/seenStore.ts`             | seen revisions per organization in `globalState` (006/FR-013), pruned to the listed items                                        |                                                                   |
| `core/myWork/viewModel.ts`       | the serialisable view model: groups, cards, rows, markers, texts, colours, from the built list and the connection state          | every connection state; the 7 projects                            |
| `views/myWorkView.ts`            | `WebviewViewProvider`: HTML shell with the strict CSP, posts the view model, validates messages                                  |                                                                   |
| `webview/myWork/`                | the page: mounts the design components from the view model, roving focus, posts typed messages, keeps fold state with `setState` | browser mode: keyboard, roles, screenshots in 4 themes            |

## Webview mapping

- The view: `romeo-azdo.myWork` as a `WebviewView` in the extension's activity bar container; the page is `dist/webview/myWork.js` + `.css`.
- Sprint group → `SprintGroupHeader`; state category inside it → `StatusSection`; card → `WorkItemCard` with `TypeMarker`, `StateMarker`, `Breadcrumb`, `Marker`s; task rows → `TaskRow`; closed fold → `ClosedRow`; throttled and stale → `Banner`; connection and empty states → `ViewState` (design system "Boards UI", canvas "Sprint sidebar").
- Messages from the page: `open { id }`, `copyLink { id }` (quick action, FR-020), `seen { id }` (card selected, FR-017), `toggle { key }`, `refresh`, `command { id }` (sign in, choose project, choose teams, mark all as seen…); the context menu is VS Code's, through `data-vscode-context` (`webview/context` menu: Copy id, Copy link).
- Click or Enter: open in the browser (FR-012).
- Motion (FR-021): the page compares each new view model with the previous one by item id and revision, and animates only what differs (Motion, with its reduced-motion setting).

## Settings

`romeo-azdo.myWork.boardVisibilityCheck` (default on).

## Order of work

1. Query + builder with fixtures. 2. Store with 002/003/005. 3. View model. 4. Board visibility marker (P3). 5. The webview, after the design is agreed.
