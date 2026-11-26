# Data model: Work item details panel

Plain data only. Inputs are what the store gathers; the view model is what the page draws (docs/architecture.md, data flow). Names are indicative; the code may refine them.

## DetailsInputs (store → `core/details/viewModel.ts`)

| Field          | From                                                     | Notes                                                                                       |
| -------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `item`         | batch read with relations (API-WI-1, API-WI-3)           | id, rev, project, type name, state, fields, relations                                       |
| `linked`       | one batch of parent, children and 005 links              | each: id, rev, type, state, title, assignee, iteration, parent; unreadable ids omitted      |
| `process`      | 002 `ProcessModel` of the item's project                 | types (colour, icon, states in order with categories), categories                           |
| `team`         | 002 `TeamBacklogModel` of the followed team, if any      | task level, field roles; none for an item of no followed team → roles from the project only |
| `sprints`      | 003 sprints of the user's teams                          | names and dates for the sprint and the risk rule                                            |
| `card`         | 004 card when the item is listed                         | marks "listed" (story 3 shown)                                                              |
| `branchFacts`  | 007 `BranchFacts` (listed items only)                    | linked branches, existence, checked out, ahead/behind                                       |
| `prFacts`      | 008/009 facts (listed items only)                        | PRs of the item, CI, votes, merge status                                                    |
| `cardSettings` | team's card settings for the type (API-BOARD-9)          | field reference names shown on cards; unknown → none                                        |
| `fieldMeta`    | project fields (API-WI-14) and type fields (research R3) | name, type (`html`…), required-per-state where readable                                     |
| `settings`     | `ado.details.*`                                          | design hosts, in-the-way fields and tags, confirmation mode                                 |
| `activity?`    | updates (API-WI-6), PR iterations, threads, builds       | only once scrolled into view                                                                |
| `pending?`     | the write in flight                                      | `{ kind: "state", to } \| { kind: "addTask" }`                                              |
| `error?`       | the last refusal                                         | Azure DevOps' message, or `conflict` (stale revision)                                       |

## DetailsViewModel (host → page)

- `status`: `loading` | `ready` | `unreadable` | `signedOut`.
- `header`: `breadcrumb` (parent: id, type marker, title), `type` (name, colour, icon), `id`, `title`, `badges` (label, value), `tags`, `sprint` (name, "current" mark), `assignee` (name, avatar), `webUrl`, `designLinks` (label, url).
- `stateBar`: `states[]` (name, category, colour, `current`, `confirm` (bool from FR-019), `tooltip`), `writing?` (state name), `refused?` (message).
- `richText[]`: `label`, sanitized `html` (R6), organization images as `data:` URIs once downloaded; the description first.
- `track?` (listed items only): 010's `TrackModel`.
- `actions`: `primary?` (`createBranch` | `createPullRequest` | `publish` | `openPullRequest` with PR id), `checkout?` (branch, `menu: ["deleteBranch"]`), `more[]` (`reload`, `openWeb`, and the primary's leftovers once a PR is published).
- `branches[]`: name, repository, `checkedOut`, `ahead`, `behind`; for not-listed items name only.
- `children`: `mode` (`tasks` | `children`), `rows[]` (id, type, title, state, state colour, assignee), `canAddTask`, `taskTypes[]` (when several).
- `beforeCompletion`: `items[]` in order: `{ kind: "predecessor", id, title, assignee }`, `{ kind: "requiredField", name }`, `{ kind: "listedField", name }`, `{ kind: "listedTag", name }`; empty → "Nothing in the way".
- `dependencies`: `predecessors[]`, `successors[]` (id, title, state, sprint, `risk`).
- `fields[]`: label, value (text), in FR-006's order.
- `activity`: `state` (`notLoaded` | `loading` | `ready`), `events[]` (date, kind, text, who, link), `kinds[]` with counts, `selectedKind?`, `showAll`.
- `nav`: `canGoBack`, `pinned`, `backTo?` (the id Back returns to: "Back to #23").

## Messages (page → host)

See [contracts/messages.md](contracts/messages.md).

## PanelSet (in `views/detailsPanels.ts`)

- `reused`: one panel, its `history` (stack of ids, Back pops), its current id.
- `pinned`: map id → panel. Pin moves the current item of the reused panel to a new pinned panel (the reused one goes back in its history, or closes when empty). Opening an id that is pinned reveals that panel. Closing a pinned panel forgets it. Nothing is persisted.
- Visible ids = the ids of the visible panels; the store refreshes those only.

## Rules

- **State order**: the type's states in metadata order (API-PROC-9); states of the Removed category only when the item is in one (FR-004).
- **Confirmation** (FR-019): `never` → none; `completedOrRemoved` (default) → states of those two categories; `always` → every state.
- **Tasks or children**: tasks when the item's type is at the requirement level or in the bug category and the team's task level is known; otherwise children (all child links).
- **Risk** (FR-013): predecessor not in Completed or Removed, both sprints known, the predecessor's sprint end after this item's sprint start.
- **Required fields** (FR-012 a): as research R3 decides; unknown → none.
- **Optimistic write**: the store applies the new state, posts, writes; on refusal restores the previous item and sets `error`.
