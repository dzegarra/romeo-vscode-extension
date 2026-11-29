---
description: "Tasks of 011: status bar item of the current branch"
---

# Tasks: Status bar item of the current branch

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/status-bar.md](contracts/status-bar.md), [quickstart.md](quickstart.md)

**Tests**: included. Constitution VI asks for pure logic tested on the four processes; SC-003 and SC-004 are test criteria. A test task comes before its implementation and must fail first.

**Organization**: by user story. US1 is the MVP (item of my branch, 0 requests). US2 adds order, maximum and the pick list. US3 is the only story that reads from Azure DevOps.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US2, US3
- **[UI:port]**: the status bar item and the pick list are ports of the old project (plan's UI table). They are native VS Code UI: no webview, no story, so `ui-check` does not apply; the self-check is the matching quickstart rows.
- Paths are from the repository root. Tests sit next to their module (`*.test.ts`).

## Phase 1: Setup

**Purpose**: settings and the empty area.

- [x] T001 Add the settings to `package.json` (section `romeo-azdo`): `romeo-azdo.statusBar.enabled` (boolean, default `true`), `romeo-azdo.statusBar.label` (enum `"id"` | `"idAndTitle"`, default `"id"`), `romeo-azdo.statusBar.maxItems` (integer, `minimum` 1, default `3`); and the command `romeo-azdo.statusBar.open` with `commandPalette` entry `when: false` (contracts/status-bar.md).
- [x] T002 [P] Add `statusBarSettings()` and `affectsStatusBar(e)` to `src/vscode/settings.ts`, with `statusBarSettings()` returning `{ enabled, label, maxItems }` where a `maxItems` that is not an integer ≥ 1 is `3` and an unknown `label` is `"id"` (FR-006, research R8). Add the pure normalizing part as a function with a test in `src/vscode/settings.test.ts` (create it if absent; keep `vscode` out of the tested function).
- [x] T003 [P] Create `src/core/statusBar/inputs.ts` with the types of data-model.md and contracts/status-bar.md: `BranchItem` (`via`: `"link" | "name" | "pr"`), `Distance`, `StatusBarEntry`, `TooltipItem`, `RemoteItem`, `StatusBarInputs`. Plain data only; no import of `vscode` or `src/azdo` (the lint rule of docs/architecture.md).

---

## Phase 2: Foundational (blocks every story)

**Purpose**: pure pieces every story uses, and the repository choice.

- [x] T004 [P] Test `src/core/statusBar/icons.test.ts`: the fixed set of type icon ids of Azure DevOps (`icon_book`, `icon_insect`, `icon_clipboard`, `icon_crown`, `icon_trophy`, `icon_list`, `icon_test_beaker`, `icon_traffic_cone`, `icon_chat_bubble`, `icon_check_box`, `icon_gift`, `icon_diamond`, `icon_star`, `icon_review`) map to codicons; an unknown or missing id gives `issues`. On the fixtures of basic, agile, scrum and cmmi (`test/fixtures/<project>/process-workitemtypes.json`) every type resolves to a codicon with no type name read.
- [x] T005 Implement `src/core/statusBar/icons.ts` (T004): `codiconOf(iconId?: string): string`, keyed on the icon id only (constitution I; research R3).
- [x] T006 [P] Test `src/core/branches/pickRepository.test.ts`, on plain paths: the repository of the active editor's file wins; else the repository of the first workspace folder when it has a branch (today's rule); else the first repository with a branch; none gives `undefined`; the deepest root wins when roots nest; paths compare case-insensitively with trailing separators ignored (as `samePath` in `src/vscode/gitState.ts`).
- [x] T007 Implement `src/core/branches/pickRepository.ts` (T006), pure, over `{ root: string; hasBranch: boolean }[]`, the active file path and the first folder path (research R2).
- [x] T008 Change `src/vscode/gitState.ts` to choose its repository with `pickRepository` and to listen to `window.onDidChangeActiveTextEditor` (research R2), keeping `folderRepository` behaviour when no editor is active. Extend `src/vscode/gitState.test.ts` with the active-editor case; the existing tests (010 "Working on") MUST still pass.

**Checkpoint**: settings exist, the pure helpers and the repository choice are ready.

---

## Phase 3: User Story 1 - See the item of my branch (Priority: P1) 🎯 MVP

**Goal**: with a branch of one of my items checked out, the status bar shows its icon, `#id` and the type's colour, with a tooltip; a click opens it. Default branch: nothing. 0 requests.

**Independent Test**: quickstart rows 1–4 on Agile; then row 11 on Basic and CMMI.

### Tests for User Story 1

- [x] T009 [P] [US1] Test `src/core/statusBar/items.test.ts`, on the recorded cards of the four projects (`test/fixtures/index.ts`, 004's built list): `listedItems(inputs)` returns the cards of 007's `itemsOfBranch` (link on the card or on one of its task rows, else a whole number in the branch name that is a listed id); `via` is `"link"` or `"name"`; `named` is true for the id in the name; `mine` is `!notAssignedToMe`; `icon` and `color` come from the process metadata of the type, `issues` and no colour when missing (Edge Cases); the default branch, a detached HEAD (`branch` null) and `release/2026` give `[]` (SC-002); a Completed item is still listed (US2 scenario 6).
- [x] T010 [P] [US1] Test `src/core/statusBar/distance.test.ts`: from an iteration path and the teams' sprints (deduplicated by path): inside `start..finish` is `current`; a future sprint gives `future` with whole local days to `start`; a past one gives `past` with days since `finish`; an iteration not among the sprints, or a sprint without dates, is `none`. Text: "current sprint", "starts in 4 days", "ended 13 days ago", "no sprint", singular "1 day". Run on the sprints of the four fixtures with a fixed `today`.
- [x] T011 [P] [US1] Test `src/core/statusBar/entry.test.ts` (one item): `text` is `$(icon) #12`; with `label: "idAndTitle"` the title follows the id, cut at 40 characters; `color` is the item's colour; the tooltip lists type, assignee, title, state and the distance text (FR-007); no connection, list not `ready`, or `branch` null gives `undefined` (FR-012); no eye when the item is mine or unassigned; `accessibilityLabel` is "Items of branch <branch>: #12".

### Implementation for User Story 1

- [x] T012 [US1] Implement `src/core/statusBar/distance.ts` (T010) with `distanceOf(iterationPath, sprints, today)` and `distanceText(d)` (research R4; sprint rule of 003, no path heuristics).
- [x] T013 [US1] Implement `src/core/statusBar/items.ts` (T009): `listedItems(inputs)` reusing `itemsOfBranch` of `src/core/branches/workingOn.ts` and `codiconOf` from `icons.ts`; the type colour as `#rrggbb` from `WorkItemTypeInfo.color` (002). No type name, state name or level name in the code (constitution I). Depends on T005, T012.
- [x] T014 [US1] Implement `src/core/statusBar/entry.ts` (T011): `buildEntry(inputs)` for the single-item and no-item cases, returning `StatusBarEntry | undefined` as data-model.md defines (`text`, `color`, `tooltip`, `branch`). Leave ordering, maximum and the eye to US2 and US3 but keep the shape ready for them. Depends on T013.
- [x] T015 [US1] Create `src/store/statusBarStore.ts` with `src/store/statusBarStore.test.ts`: it listens to `GitState`, `myWorkStore`, `teamStore`, `sidebarStore` facts and the settings; it builds `StatusBarInputs` (branch with `repoId` from 007's repositories list, cards from 004 `allCards`, sprints from `MyWorkData.groups[].teams[].sprints`, process model, `meId`, local `today`); it emits the entry on a git change debounced 300 ms (research R9), on a change of list or settings, and never starts a list read. Tests with a fake gateway: stories 1 and 2 send **0 requests** (SC-001); a switch of branch emits a new entry; a change of `label` redraws from the last entry with no read; `enabled: false` emits `undefined`.
- [x] T016 [US1] [UI:port] Create `src/vscode/statusBarItem.ts`: `createStatusBarItem("romeo-azdo.statusBar.workItems", Left, <priority>)`, `name` "Azure DevOps: work items of the branch", `accessibilityInformation.label` from the entry, `text`, `color` (hex) and a `MarkdownString` tooltip built from `entry.tooltip` (escape titles and names); hide on `undefined`; `command: "romeo-azdo.statusBar.open"`. Register `romeo-azdo.statusBar.open` for one item: `romeo-azdo.sidebar.revealWorkItem <id>` when the item is `listed`, else open `https://dev.azure.com/{org}/{project}/_workitems/edit/{id}` (the URL the sidebar already opens; research R7, FR-008). Reference: old project `src/views/statusbar/currentWorkItemStatusBar.ts` and README section 7, without its type-name tables. Self-check: quickstart rows 1–4 (native status bar, no story, ui-check not applicable).
- [x] T017 [US1] Wire in `src/extension.ts`: start `GitState` at activation when `romeo-azdo.statusBar.enabled` is true (it moves from "the sidebar is first shown", research R9), create the store and the item, dispose them, and react to `affectsStatusBar` (enabled on/off starts or stops everything, FR-010). Check that 010's sidebar still gets its git state.

**Checkpoint**: on the four projects a branch of my item shows icon, id and colour with no request; `main` shows nothing. MVP.

---

## Phase 4: User Story 2 - A branch of several items (Priority: P2)

**Goal**: several items ordered closest sprint first, up to the maximum then `+N`, with a pick list.

**Independent Test**: quickstart rows 5 and 6 on Scrum.

### Tests for User Story 2

- [x] T018 [P] [US2] Extend `src/core/statusBar/entry.test.ts` (SC-003, on the four processes): current sprint first, then by days to the sprint's dates (future before past at equal distance), then no sprint (scenario 1); in the same sprint the item named in the branch, then the lower id (scenario 2); `maxItems` 3 over 5 items shows 3 then `+2`, with `idAndTitle` only the first has its title (scenario 4); the colour is the first item's (scenario 5); `items` keeps all of them in order for the pick list.
- [x] T019 [P] [US2] Extend `src/core/statusBar/items.test.ts`: the listed cards linked to the branch's active pull request are added (`PullRequestFacts.mine` and `.linked`, matched on `repoId` and `sourceBranch`, `via: "pr"`); an item reached twice (listed and through the PR) appears once, as listed; a task-level card and its parent both linked give only the parent, a task whose parent is not listed is kept (scenario 3, FR-005). `taskTypes` comes from the team backlog (002), never a type name.

### Implementation for User Story 2

- [x] T020 [US2] Extend `src/core/statusBar/items.ts` (T019): PR-linked listed cards, deduplication, the task-level drop (research R1). Depends on T013.
- [x] T021 [US2] Extend `src/core/statusBar/entry.ts` (T018): ordering (FR-004), `shown = min(items.length, maxItems)`, ` +N`, title only on the first, colour of the first. Depends on T014, T020.
- [x] T022 [US2] [UI:port] Extend `src/vscode/statusBarItem.ts`: with several items `romeo-azdo.statusBar.open` shows a QuickPick in the entry's order (label `$(icon) #id title`, description the state, detail the assignee and the distance text, title naming the branch), then runs the same action as for one item. Reference: the old `branchPickItems` QuickPick. Self-check: quickstart rows 5 and 6 (no story, ui-check not applicable).

**Checkpoint**: stories 1 and 2 work with 0 requests; SC-003 holds on the four processes.

---

## Phase 5: User Story 3 - A colleague's branch (Priority: P3)

**Goal**: for a branch whose items are not in my list, read the items of its active PR, show them with an eye and the branch owner's name, within the request budget.

**Independent Test**: quickstart rows 7 and 8 with the second identity.

### Tests for User Story 3

- [x] T023 [P] [US3] Test `src/azdo/endpoints/pullRequests.test.ts` and `src/azdo/endpoints/git.test.ts` (extend or create) with recorded or hand-made answers marked as such: `pullRequestWorkItems` reads `GET …/pullRequests/{id}/workitems` (API-DEV-2, API-PR-11) and returns the ids; `refCreator` reads `refs?filter=heads/<branch>`, compares the name exactly (API-GIT-2) and returns the `creator` display name, or `undefined` when no ref has that exact name.
- [x] T024 [P] [US3] Extend `src/core/statusBar/items.test.ts`: remote items (`RemoteItem`) are built from batch answers: `mine` when the assignee id is the user's; the item named in the branch is kept only when its relations hold the branch's `ArtifactLink` (API-DEV-1, case-insensitive) (FR-011); a remote task-level item is dropped when its `parentId` is shown; unreadable ids are absent (scenario 5).
- [x] T025 [P] [US3] Extend `src/core/statusBar/entry.test.ts`: the eye shows when any shown item is not `mine` and is assigned; `owner` is the branch creator, else (not pushed) the first such item's assignee, and no name when there is no assignee (FR-009, scenarios 3 and 4); text is `$(eye) $(icon) #16 · <owner>`; no eye and no name for an unassigned item; the tooltip adds the branch for remote items; a listed item not assigned to me takes `creatorOf` from 007's refs cache, else the assignee (R6, scenario 3).
- [x] T026 [P] [US3] Extend `src/store/statusBarStore.test.ts` with a fake gateway counting requests (SC-004): a colleague's branch with an active PR costs at most 4 requests at checkout (ref, PR list only when `PullRequestStore.active` is not loaded, PR work items, one batch) and at most 3 at each slow cycle, none between; the creator is read once per branch for the session; a switch of branch makes the in-flight result ignored (sequence number); a failed read shows nothing and retries at the next slow cycle; `enabled: false` makes no read and clears the timer; a branch with listed items makes no story 3 read; a number alone in the branch name does not read anything (FR-011).

### Implementation for User Story 3

- [x] T027 [P] [US3] Add `pullRequestWorkItems(...)` to `src/azdo/endpoints/pullRequests.ts` (T023), feature `statusBar`, through `src/azdo/gateway.ts`.
- [x] T028 [P] [US3] Add `refCreator(...)` to `src/azdo/endpoints/git.ts` next to `refHead` (T023), exact name compare, feature `statusBar`.
- [x] T029 [US3] Extend `src/core/statusBar/items.ts` (T024): `remoteItems(...)` building `BranchItem` from batch work items; the named item only when it links the branch. Depends on T020.
- [x] T030 [US3] Extend `src/core/statusBar/entry.ts` (T025): eye, `owner`, the branch in the tooltip. Depends on T021.
- [x] T031 [US3] Extend `src/store/statusBarStore.ts` (T026): run story 3 only when `listedItems` finds none for the branch; steps of research R5 (active PR from `PullRequestStore.active`, else one project-level list `status=active&$top=200` matched on repository and `sourceRefName`; PR work items; one batch with `$expand: relations`, `errorPolicy: "omit"` through `src/azdo/batch.ts`, ids of the PR plus the id in the name; creator via `refCreator`); keep creator per `repoId/branch` for the session and items until the next slow cycle (`romeo-azdo.refresh.slowIntervalMinutes`, 006) while the window is focused and the organization is not throttled; state `idle → reading → ready | failed`; stop and clear the timer when disabled. Depends on T027, T028, T029, T030.
- [x] T032 [US3] [UI:port] Check the item for a colleague's branch in `src/vscode/statusBarItem.ts`: the eye, the owner after `·` and the branch in the tooltip come only from `StatusBarEntry` (no change expected beyond T016/T022; fix if the tooltip or the pick list misses the remote fields). Reference: old README section 7. Self-check: quickstart rows 7 and 8 (ui-check not applicable).

**Checkpoint**: SC-004 holds in the store tests; rows 7 and 8 pass with the second identity.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T033 Run the checks of [quickstart.md](quickstart.md) rows 1–11 on the test projects (F5, then each of Basic, Agile, Scrum, CMMI), and tick the result in quickstart.md. Rows 7–8 need the second identity.
- [x] T034 [P] Record any new API fact met on the way (for example the shape of the PR work items answer) in `docs/azure-devops-api.md` with the date and the projects it was checked on (constitution V).
- [x] T035 [P] Update `specs/README.md` (phase three, step 1 status) and, if the spec's Request cost or SC-004 still read "3", correct them to "at most 4 at checkout, at most 3 per slow cycle" (research R5; constitution VIII).
- [x] T036 Run `npm test`, `npm run build`, the linter and the type check; confirm no `vscode` or `src/azdo` import in `src/core/statusBar/` and `src/core/branches/pickRepository.ts`, and no type, state or level name in them (constitution I, VI).

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none.
- **Foundational (Phase 2)**: after Setup (T003 for the types). Blocks all stories.
- **US1 (Phase 3)**: after Foundational. MVP.
- **US2 (Phase 4)**: after US1 (extends `items.ts`, `entry.ts`, `statusBarItem.ts`).
- **US3 (Phase 5)**: after US2 (same files; the endpoints T027/T028 can start after Foundational).
- **Polish**: after the stories wanted.

### Within each story

- Tests first, failing, then implementation.
- `distance.ts` and `icons.ts` before `items.ts`; `items.ts` before `entry.ts`; `entry.ts` before the store; the store before the adapter.

### Parallel opportunities

- T002, T003 together; T004 and T006 together; T009, T010, T011 together.
- T018 and T019 together; T023–T026 together; T027 and T028 together.

```text
# Tests of User Story 1 together:
T009 items.test.ts   T010 distance.test.ts   T011 entry.test.ts

# Endpoints of User Story 3 together:
T027 pullRequestWorkItems   T028 refCreator
```

## Implementation Strategy

### MVP first (User Story 1)

1. Phase 1 and 2.
2. Phase 3. **Stop and validate** with quickstart rows 1–4 on Agile, then Basic and CMMI.

### Incremental delivery

1. Add US2 (rows 5–6), then US3 (rows 7–8, the only one that costs requests).
2. Polish: rows 9–11, docs, full test run.

## Notes

- One Spec Kit phase per chat, a few tasks per session (CLAUDE.md). Natural cuts: T001–T008, T009–T017, T018–T022, T023–T032, T033–T036.
- Commit on `main` at the end of each phase.
- A task that changes `items.ts` or `entry.ts` in a later story extends the earlier test file; never weaken an earlier test.
