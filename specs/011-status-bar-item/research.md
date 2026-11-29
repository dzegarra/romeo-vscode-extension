# Research: Status bar item of the current branch

Decisions taken while planning 011 (2026-11-16). API facts are cited by id from [docs/azure-devops-api.md](../../docs/azure-devops-api.md); nothing new is assumed about the API.

## R1. Which items a branch has (FR-001, FR-005)

**Decision**: the listed items are 007's `itemsOfBranch` (link on the card or on one of its task rows, else a listed id that is a whole number in the branch name), plus the listed cards linked to the branch's active pull request, found among the PR facts already loaded (`PullRequestFacts.mine` and `.linked`, matched on `repoId` and `sourceBranch`). Task rows of a card already map to the card in `branchRefs` (004, 010 FR-019), so a task linked together with its parent gives the parent once. For items read in story 3 (not cards), an item of the task level is dropped when its `System.Parent` is among the shown items (FR-005).

**Rationale**: no new rule; 007's rule is the spec's. The PR part costs nothing in stories 1 and 2 because 008's facts carry `workItemIds` for the listed items.

**Alternatives**: a second branch-to-item rule in the status bar (rejected: two answers for one branch, the sidebar's "Working on" and the status bar could disagree).

## R2. Which repository (Edge Cases, clarification 3)

**Decision**: `GitState` (007, `src/vscode/gitState.ts`) picks the repository of the active editor, else the first workspace folder's repository when it has a branch (today's rule), else the first repository with a branch; it listens to `window.onDidChangeActiveTextEditor`. The choice is a pure function (`core/branches/pickRepository.ts`) over plain paths. The sidebar's "Working on" uses the same state, so both always name the same branch.

**Rationale**: one window, one current branch. In a single-repository window (the usual case) nothing changes for 010.

**Alternatives**: a separate repository choice in the status bar (rejected: the status bar and the sidebar would disagree in a multi-root window).

## R3. Icon and colour (FR-002)

**Decision**: the status bar draws only codicons (`$(name)`). A pure table maps the fixed set of Azure DevOps type icon ids (`icon_book`, `icon_insect`, `icon_clipboard`, `icon_crown`, `icon_trophy`, `icon_list`, `icon_test_beaker`, `icon_traffic_cone`, `icon_chat_bubble`, `icon_check_box`, `icon_gift`, `icon_diamond`, `icon_star`, `icon_review`, …) to codicons (`book`, `bug`, `tasklist`, …); a missing or unknown id gives `issues`. The colour is the type's metadata colour (`WorkItemTypeInfo.color`, 002) as `#rrggbb` in `StatusBarItem.color`; no colour leaves the theme's.

**Rationale**: keyed on the icon id, never on the type name (constitution I, the old project keyed on names). `StatusBarItem.color` accepts a hex string, so no contributed theme colour per type is needed.

**Alternatives**: contributed theme colours per type (the old project; rejected: names of one process).

## R4. Iteration distance and order (FR-004, FR-007)

**Decision**: the sprints are those of the teams 004 loaded (`MyWorkData.groups[].teams[].sprints`, every sprint of each team, deduplicated by path); no request. Distance in whole local days: 0 when today is inside `start..finish` ("current sprint"), `start − today` for a future sprint ("starts in N days"), `today − finish` for a past one ("ended N days ago"); an iteration not among them, or without dates, is "no sprint". Order: current, then distance ascending (future before past at equal distance), then no sprint; ties: the item named in the branch, then the lower id. The ordering module is a port of the old `orderBranchWorkItems`, with the sprint rule of 003 instead of the old path heuristics.

**Alternatives**: `timeFrame` of the team API only (rejected: it says current/past/future, not how far).

## R5. Story 3: a colleague's branch (FR-009, FR-011)

**Decision**, run when R1 finds no listed item for the branch:

1. The active PR of the branch: from the project's active PR list 009 already holds (`PullRequestStore.active`, API-PR-9); when it is not loaded, the same list is read once (`status=active&$top=200`, project level, API-PR-9) and matched on repository and `sourceRefName`. The filter `searchCriteria.sourceRefName` is not used: it is not verified (constitution V) and the verified list costs the same one request.
2. The PR's work items: `GET …/pullRequests/{id}/workitems` (API-DEV-2, API-PR-11).
3. One batch (API-WI-1, `$expand: relations`, `errorPolicy: "omit"`, API-WI-2, through `azdo/batch.ts`) of those ids plus the id in the branch name; the named item is kept only when its relations hold the branch's `ArtifactLink` (API-DEV-1, decoded case-insensitively). Unreadable ids are left out.
4. The owner: the branch's `creator` from `refs?filter=heads/<branch>` compared exactly (API-GIT-2), read once per branch and kept for the session; a branch with no server ref gives the first shown item's assignee.

The result is kept per branch and read again at the slow cycle (006, `romeo-azdo.refresh.slowIntervalMinutes`) while the branch stays checked out, the window is focused and the organization is not throttled.

**Spec correction (constitution VIII)**: the spec counted 3 requests (ref, PR, batch) but a PR's work items are a request of their own (step 2; the list of API-PR-7/9 does not carry them). The cost is **at most 4 requests at checkout** (ref once per branch, the PR list only when 009 has not loaded it, the PR's work items, one batch) and **at most 3 per slow cycle** (no ref). The spec's Request cost and SC-004 are corrected in the same change.

**Alternatives**: the PR author as owner (saves the ref request; rejected: the clarified spec names the branch creator, and they differ when someone else pushes the branch); one `GET workitems/{id}` per item (rejected: constitution IV).

## R6. Owner of a listed item not assigned to me (scenario 3.3)

**Decision**: for a listed card with `notAssignedToMe`, the owner is the branch creator when 007's refs cache already holds the branch (the refs answer carries `creator`, API-GIT-2), else the card's assignee. No request is added.

**Rationale**: the scenario requires "no extra request"; the creator is usually known because 007 reads the refs of repositories with linked branches.

## R7. Click (FR-008)

**Decision**: a hidden command `romeo-azdo.statusBar.open`. One item: `romeo-azdo.sidebar.revealWorkItem` (010 R8) when the item is a listed card, else the item's web page (`_workitems/edit/{id}`, the URL the sidebar already opens). Several: a QuickPick in the entry's order (label `$(icon) #id title`, description state, detail assignee and distance), then the same action. Phase three step 2 changes only this command's target.

## R8. Settings (FR-003, FR-006, FR-010)

**Decision**: `romeo-azdo.statusBar.enabled` (boolean, `true`), `romeo-azdo.statusBar.label` (`"id"` | `"idAndTitle"`, `"id"`), `romeo-azdo.statusBar.maxItems` (integer, minimum 1, `3`; anything else is the default). Off: the item is hidden, story 3 reads stop and its timer is cleared. A change of label or maximum redraws from the last entry with no read.

## R9. When it reads git and the list

**Decision**: `GitState.start()` moves from "the sidebar is first shown" to activation when `romeo-azdo.statusBar.enabled` is true (git is local, no request). Git events are debounced 300 ms (git fires several in a row, as in the old project). The entry is rebuilt on a git change, a change of `myWork`, the sidebar's facts (008) and the settings. Without the sidebar shown, the list is the one loaded at connection (004), refreshed by the sidebar's own schedule when it is shown: the status bar never starts a list read.
