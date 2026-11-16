# Data model: Status bar item of the current branch

Plain data of `core/statusBar/` (no `vscode`, no `azdo/`). Inputs are described in [contracts/status-bar.md](contracts/status-bar.md).

## BranchItem

One work item shown for the branch.

| Field            | Type                       | From                                                                |
| ---------------- | -------------------------- | ------------------------------------------------------------------- |
| `id`             | number                     | card, or the batch (story 3)                                        |
| `title`, `state` | string                     | `System.Title`, `System.State`                                      |
| `typeName`       | string                     | `System.WorkItemType`; shown in the tooltip only                    |
| `icon`           | string                     | codicon from the type's icon id (`icons.ts`), `issues` when unknown |
| `color`          | string?                    | the type's metadata colour as `#rrggbb`; absent: theme's            |
| `assignee`       | `{ id?, displayName }`?    | card's assignee, or `System.AssignedTo`                             |
| `mine`           | boolean                    | listed: `!notAssignedToMe` (004); remote: assignee id is the user's |
| `iterationPath`  | string                     | `System.IterationPath`                                              |
| `parentId`       | number?                    | `System.Parent`, remote items only (FR-005)                         |
| `taskLevel`      | boolean                    | type in the task level of the team backlog (002)                    |
| `named`          | boolean                    | its id is the number in the branch name (tie-break, FR-004)         |
| `listed`         | boolean                    | a card of the sidebar: decides the click (R7)                       |
| `via`            | `"link" \| "name" \| "pr"` | why it belongs (tooltip of story 3)                                 |

Rules: an item reached twice (listed and through the PR) is kept once, as listed. A remote task-level item whose `parentId` is shown is dropped.

## Distance

`{ kind: "current" } | { kind: "future", days } | { kind: "past", days } | { kind: "none" }`, from the item's iteration path and the teams' sprints (research R4). Text: "current sprint", "starts in N days", "ended N days ago", "no sprint" ("1 day" singular).

## StatusBarEntry

What the adapter draws; `undefined` hides the item.

| Field     | Type                                        | Rule                                                                                                                                                                      |
| --------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`   | BranchItem[] (with `distance`)              | ordered (FR-004), all of them, for the pick list                                                                                                                          |
| `shown`   | number                                      | `min(items.length, maxItems)` (FR-006)                                                                                                                                    |
| `text`    | string                                      | `[$(eye) ]` + per shown item `$(icon) #id`, the first with ` title` when label is `idAndTitle` (title cut at 40 chars), then ` +N`, then ` · owner` when the eye is there |
| `color`   | string?                                     | the first item's `color` (FR-002)                                                                                                                                         |
| `tooltip` | `{ lines: TooltipItem[], branch?: string }` | per item: type, assignee, title, state, distance; the branch for story 3 (FR-007); turned into a `MarkdownString` by the adapter                                          |
| `owner`   | string?                                     | when any shown item is not `mine` and has an assignee: branch creator, else the first such item's assignee (FR-009, R6)                                                   |
| `branch`  | string                                      | for the pick list title                                                                                                                                                   |

The eye shows when any shown item is not the user's and is assigned (an unassigned item has no eye). The text never has a name when there is no eye.

## Story 3 cache (store, per `repoId/branch`)

| Field                                        | Kept                                               |
| -------------------------------------------- | -------------------------------------------------- |
| `creator?: string` (display name) or `noRef` | for the session (a branch's creator never changes) |
| `items: BranchItem[]`, `readAt`              | until the next slow cycle                          |

State: `idle` → `reading` → `ready` (or `failed`: silent, nothing shown, retried at the next slow cycle). A branch switch makes the in-flight read's result ignored (sequence number).
