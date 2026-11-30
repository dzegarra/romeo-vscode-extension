# Implementation Plan: Context menus and actions

**Branch**: `main` | **Date**: 2026-11-30 | **Spec**: [spec.md](spec.md)

## Summary

Port the old project's menu model, action catalogue, action helpers and menu commands (port first), generalized to backlog levels. One catalogue generates the `webview/context` menus of the sidebar, Details and timeline; every drawn target carries a full `data-vscode-context`; the new actions (FR-005–FR-012) run from one command module that reads the stores.

## Technical Context

No new dependency. **Requests** (FR-015): a menu 0; an action 1 fresh read + 1 write; Assign to… ≤ 1 link query per ancestor level. **Scope**: ~30 entries, 3 webviews, 4 target kinds.

## Constitution Check

- I: conditions use the target's level (`portfolio`, `requirement`, `bug`, `task`, from category ids and the backlog config), never a type name. The old per-type "Open PBI in…" commands become one per place; `idAndTitle` uses the process's type name.
- II: an unknown level, state list or branch hides the entry. III: writes with `test /rev` (API-WI-16), on explicit choice. IV: FR-015. VI: model, catalogue, choices, patches pure in `src/core`.
- V: the assign write and the dependency link write are verified on the four projects first and added to docs/azure-devops-api.md (blocks their tasks).
- IX: every UI row has a path and a reference; the design task (canvas board "Menus 017") blocks the UI tasks.

## Project Structure

```text
src/core/menu/        target.ts (model, keys, parse), catalog.ts (+ test: compares package.json, UPDATE_MENUS=1 rewrites it), flags.ts
src/core/actions/     assignChoices.ts, linkChoices.ts, dependencyLink.ts, idAndTitle.ts, stateChoices.ts (+ tests)
src/azdo/endpoints/wit.ts   + updateAssignee, addDependency (json-patch, test /rev)
src/commands/menu.ts  one handler per entry; takes the menu wiring out of sidebar.ts, details.ts, pullRequests.ts
src/vscode/syncBranch.ts    pull latest, rebase
src/views/            menu flags in the three view models
src/webview/contextMenu.ts  marks workItem, pullRequest, branch targets (data-id, data-pr-key, data-branch)
src/webview/{myWork,details,timeline}/, components/ActionBar/
```

**Structure Decision**: old `shared/contextMenu.ts` splits into `core/menu/target.ts` (pure) and `webview/contextMenu.ts` (DOM, exists); `actions/` → `core/actions/`; `commands/contextMenu.ts` → `commands/menu.ts`. Not ported: planner, skills, worktree (024), rule-fix, skip-tag (023), retarget, restart merge (020).

**UI**:

| Component / screen                                                                                                            | Path             | Reference                                                                                       | States                                                 |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Right-click menu per target (work item, task, PR, branch)                                                                     | [UI:port]        | old `src/actions/actionCatalog.ts` entries; board "Menus 017"                                   | entries hidden when unknown                            |
| QuickPicks: Change state, Assign to, Link to a PR / work item, Link branch, Add task, Add predecessor / successor             | [UI:port]        | old `src/commands/contextMenu.ts`, `src/actions/assignChoices.ts`, `linkChoices.ts`; same board | loading ("counting…"), empty (type an id), error, busy |
| ActionBar ⋯ + "All actions…" (Details)                                                                                        | [UI:variant]     | `ActionBar` stories (013)                                                                       | enabled, hidden with no item                           |
| Targets on `TaskRow`, `DetailsTaskRow`, `BranchList`, `DependencyList`, `TimelineRow`, `TimelineChildRows`, `PullRequestCard` | no visual change | data attributes only                                                                            | –                                                      |

VS Code draws menus and QuickPicks: the board shows the entries per target, not a new look.

## Logic ported (old `src/` → new)

| Old                                                                                                  | New                                             | Generalize                                                                  |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| `shared/contextMenu.ts`                                                                              | `core/menu/target.ts`, `webview/contextMenu.ts` | type union → level; old key prefix → `ado*`; planner keys dropped           |
| `actions/actionCatalog.ts` (+ test)                                                                  | `core/menu/catalog.ts`                          | places: Details, timeline, Azure DevOps; `when` adds the three `webviewId`s |
| `actions/assignChoices.ts`                                                                           | `core/actions/`                                 | Feature/Epic → ancestors above the requirement level; followed teams        |
| `actions/linkChoices.ts`, `dependencyLink.ts`, `idAndTitle.ts`                                       | `core/actions/`                                 | `System.LinkTypes.*`; no short type names                                   |
| `commands/contextMenu.ts`, `menuIdActions.ts`, `linkBranch.ts`, `linkBranchToTask.ts`, `assignTo.ts` | `commands/menu.ts`                              | Romeo's stores; existing commands called, not copied                        |
| `commands/syncBranch.ts`                                                                             | `vscode/syncBranch.ts`                          | base = repository default branch (API-GIT-1); 022 makes it a setting        |
| `branches/menuStates.ts`                                                                             | `core/menu/flags.ts`                            | from `sidebarFacts`, `branchStore`, `pullRequestStore`                      |

## Decisions

- Keys keep the `ado*` prefix (the old prefix carried the old brand).
- The catalogue generates package.json menus and commands; rejected hand-written entries (drift).
- Reuse: Change state → `updateState` (API-WI-16), Add task → `createChild` (API-WI-18), branch and PR links → `addArtifactLink` (API-DEV-1, API-DEV-4).
- Rebase: `git rebase origin/<default>` after a fetch, through the `execFile` helper of `vscode/branchUi.ts` (the git API has no rebase); pull: `repository.pull()`. Nothing pushed.
- Open last CI run: the PR builds already held (API-BLD-2), a failed one first; URL per API-BLD-7.

## Data

```ts
type MenuLevel = "portfolio" | "requirement" | "bug" | "task" | "other";
type MenuTarget =
  | { kind: "workItem"; id: number; level: MenuLevel; typeName: string }
  | { kind: "pullRequest"; key: string; id: number; workItems: number[] }
  | { kind: "branch"; repoId: string; name: string; workItem?: number };
```

## Messages

- Commands `romeo-azdo.menu.<action>`, hidden from the palette; existing ids kept.
- Details page → host `{ type: "allActions" }` (FR-013). Host → pages: `menuFlags` keyed `kind:id`.

## Checks

1. One item in sidebar, Details and timeline: same menu. An inherited process with a renamed requirement type: Add task offered.
2. Change state, Assign to…, Add task… on Basic and CMMI; a concurrent browser edit makes the write refuse.
3. Link a PR to a work item, add a predecessor; both show in Details.
4. Branch checked out: Pull latest, Rebase over the default branch.
5. Open last CI run on a PR with a failed run.
