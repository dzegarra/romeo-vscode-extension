# Contract: status bar item (011)

## Settings (`package.json`, section `romeo-azdo`)

| Key                             | Type                     | Default | Notes                                            |
| ------------------------------- | ------------------------ | ------- | ------------------------------------------------ |
| `romeo-azdo.statusBar.enabled`  | boolean                  | `true`  | off: hidden, no story 3 reads, no timer (FR-010) |
| `romeo-azdo.statusBar.label`    | `"id"` \| `"idAndTitle"` | `"id"`  | only the first item shows its title (FR-003)     |
| `romeo-azdo.statusBar.maxItems` | integer ≥ 1              | `3`     | an invalid value is the default (FR-006)         |

A change of `label` or `maxItems` redraws from the last entry; `enabled` starts or stops everything.

## Command

`romeo-azdo.statusBar.open` (hidden from the palette, `commandPalette` `when: false`): the item's click. No argument. One item → `romeo-azdo.sidebar.revealWorkItem <id>` when listed, else the web page `https://dev.azure.com/{org}/{project}/_workitems/edit/{id}`. Several → QuickPick in the entry's order, then the same. Phase three step 2 replaces the target with the Details panel.

## Status bar item

`createStatusBarItem("romeo-azdo.statusBar.workItems", Left, <priority>)`, `name` "Azure DevOps: work items of the branch", `accessibilityInformation.label` "Items of branch <branch>: #12, #13" (the name "Work items" is a level name of one process: constitution I). Text, colour, tooltip from `StatusBarEntry` ([data-model.md](../data-model.md)).

## Inputs (`core/statusBar` takes plain data)

```ts
interface StatusBarInputs {
  branch: BranchRef | null; // 007 GitState → BranchStore.current (repoId by name, 1 h cache)
  cards: WorkItemCard[]; // 004 allCards(list): id, title, type, state, assignee,
  //   notAssignedToMe, iterationPath, level, branchRefs
  prs: PullRequestFact[]; // 008 mine + linked, when known (repoId, sourceBranch, workItemIds)
  process: ProcessModel; // 002: type icon and colour
  taskTypes: string[]; // 002 team backlog: types of the task level
  sprints: Sprint[]; // 003 via MyWorkData.groups[].teams[].sprints
  remote?: { items: RemoteItem[]; creator?: string }; // story 3, from the store
  creatorOf?: string; // 007 refs cache, when it holds the branch (R6)
  meId: string;
  today: string; // YYYY-MM-DD, local
  settings: { label: "id" | "idAndTitle"; maxItems: number };
}
```

Any of `branch`, `cards` (list not `ready`) or the connection unknown → no entry (FR-012).

## Requests (feature `statusBar`)

| When                                          | Request                                                                              | API                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------- |
| story 3, once per branch                      | `GET git/repositories/{repo}/refs?filter=heads/<branch>`, exact name, `creator`      | API-GIT-2            |
| story 3, when 009's active list is not loaded | `GET {project}/_apis/git/pullrequests?searchCriteria.status=active&$top=200`         | API-PR-9             |
| story 3, with an active PR                    | `GET git/repositories/{repo}/pullRequests/{id}/workitems`                            | API-DEV-2, API-PR-11 |
| story 3                                       | `POST _apis/wit/workitemsbatch` `{ ids, $expand: "relations", errorPolicy: "omit" }` | API-WI-1, API-WI-2   |

Stories 1 and 2 send nothing.
