# Implementation Plan: Status bar item of the current branch

**Branch**: `main` (solo project; feature dir `011-status-bar-item`) | **Date**: 2026-11-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/011-status-bar-item/spec.md`

## Summary

A native status bar item shows the work items of the branch checked out in this window: type icon and id (`#12`), in the first item's type colour, closest sprint first, up to a maximum then `+N`; a tooltip per item; a click reveals the card in the sidebar (or opens the web page, or a pick list with several). For a colleague's branch it reads the items of the branch's active PR and shows them with an eye and the branch owner.

Approach: a pure area `core/statusBar/` builds the **entry** (items, order, text, tooltip, colour) from plain inputs: 004's cards and sprints, 007's git state and branch rule, 008's PR facts, the process metadata (002). A store gathers those inputs and does story 3's reads with caches; a thin `vscode/` adapter owns the `StatusBarItem` and the click. Stories 1 and 2 add no request. Details in [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 7 (strict); extension host on the Node of VS Code 1.95 (Node 20)

**Primary Dependencies**: VS Code API 1.95 (`window.createStatusBarItem`, `MarkdownString`, QuickPick) and the git extension API through 007's `GitState`. No new dependency.

**Storage**: memory only: the branch creator per branch for the session; story 3's items per branch until the next slow cycle. Nothing on disk.

**Testing**: Vitest 5, unit: `core/statusBar/*` on the recorded cards, sprints and process metadata of the four projects (`test/fixtures/<project>/`); the store with a fake gateway (requests counted, SC-004); `pickRepository` on plain paths. No webview, no story.

**Target Platform**: VS Code 1.95+ desktop, Azure DevOps Services

**Project Type**: VS Code extension (extension host only)

**Performance Goals**: stories 1 and 2: 0 requests (the current branch's repository id comes from 007's repositories list, cached one hour and shared with the sidebar). Story 3: at most 4 requests at checkout, at most 3 per slow cycle, none between (research R5; corrects the spec's 3). Entry shown within 2 s of a checkout (SC-001): debounce 300 ms plus in-memory work.

**Constraints**: every request through `src/azdo/gateway.ts`, feature `statusBar`; `src/core` imports neither `vscode` nor `src/azdo`; icons keyed on the process icon id, colours from metadata, no type or state name (constitution I).

**Scale/Scope**: a branch with up to 200 linked items (one batch); typically 1–3. One window, any number of open repositories.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes._

| Principle                                    | How the plan meets it                                                                                                                                                                                                      | Status |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| I. Any process, no configuration             | Icon from the type's icon id (fixed Azure DevOps set), colour from metadata, task level from the team backlog model, state category from 002. No branch naming convention: 007's rule only.                                | Pass   |
| II. Unknown means silent                     | No connection, list not ready, git not ready, detached HEAD, unknown repository: nothing shown. A number in the branch name shows a colleague's item only when it links the branch (FR-011). Unreadable items are omitted. | Pass   |
| III. Read first, write on purpose            | Read only.                                                                                                                                                                                                                 | Pass   |
| IV. A small request budget                   | 0 requests for stories 1–2; story 3 batched, creator cached per branch, re-read only at the slow cycle while focused and not throttled; off means no reads.                                                                | Pass   |
| V. Verified facts only                       | API-WI-1/2, API-GIT-2 (`creator`, exact compare), API-PR-9 (project active list), API-DEV-1 (branch link URL), API-DEV-2/API-PR-11 (PR work items). The unverified `sourceRefName` filter is not used.                     | Pass   |
| VI. Pure logic, tested on the four processes | `core/statusBar/` and `core/branches/pickRepository.ts` are pure, tested with recorded data of the four projects.                                                                                                          | Pass   |
| VII. Secrets stay secret                     | Nothing beyond the gateway.                                                                                                                                                                                                | Pass   |
| VIII. Specs first, design first              | UI is a port of the old status bar (below). The spec's request count is corrected in this change (research R5).                                                                                                            | Pass   |
| IX. UI                                       | No webview UI: native status bar and QuickPick; tokens do not apply. Every UI row has a path and a reference.                                                                                                              | Pass   |

## Project Structure

### Documentation (this feature)

```text
specs/011-status-bar-item/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R9
├── data-model.md        # BranchItem, StatusBarEntry, StatusBarInputs
├── quickstart.md        # checks on the test projects
└── contracts/
    └── status-bar.md    # settings, command, what the entry takes from 004, 007, 008
```

### Source Code (repository root)

```text
src/
├── core/branches/pickRepository.ts      # NEW, pure: active editor's repo, else folder's, else first with a branch
├── core/statusBar/                      # NEW, pure, each with *.test.ts
│   ├── icons.ts                         # process icon id → codicon, fallback `issues`
│   ├── distance.ts                      # iteration distance from the teams' sprints (R4)
│   ├── items.ts                         # the branch's items: listed (007 rule + PR facts), remote, task-level drop (R1)
│   └── entry.ts                         # order, maximum, `+N`, text, tooltip, colour, owner (FR-002..FR-009)
├── azdo/endpoints/pullRequests.ts       # CHANGED: pullRequestWorkItems (API-DEV-2)
├── azdo/endpoints/git.ts                # CHANGED: refCreator (exact, API-GIT-2), next to refHead
├── store/statusBarStore.ts              # NEW: gathers inputs, story 3 reads and caches, slow-cycle timer, emits the entry
├── vscode/gitState.ts                   # CHANGED: repository by pickRepository, follows the active editor
├── vscode/statusBarItem.ts              # NEW: the StatusBarItem, tooltip MarkdownString, `romeo-azdo.statusBar.open`, QuickPick
├── vscode/settings.ts                   # CHANGED: statusBarSettings(), affectsStatusBar()
├── extension.ts                         # CHANGED: wiring; GitState started at activation when enabled
└── package.json                         # CHANGED: romeo-azdo.statusBar.* settings, hidden command
```

**Structure Decision**: the rules are 011's own, so they get `core/statusBar/`; `pickRepository` sits with 007's branch rules because `GitState` (007) uses it for every consumer (R2). The store owns story 3's caches so the adapter stays a drawer.

**UI** (constitution VIII, IX):

| Component / screen                      | Path | Reference                                                                                                                                          | States                                                                             |
| --------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Status bar item (text, colour, tooltip) | port | old project `src/views/statusbar/currentWorkItemStatusBar.ts` and README section 7; changes: icon and colour from process metadata, no naming rule | hidden (off, unknown, no item), one item, several (`+N`), colleague's (eye, owner) |
| Pick list of the branch's items         | port | the old `branchPickItems` QuickPick                                                                                                                | several items only                                                                 |

## Steps

1. Pure: `icons.ts`, `distance.ts`, `items.ts`, `entry.ts`, `pickRepository.ts`, with tests on the four processes' fixtures.
2. Settings and `package.json`; `GitState` uses `pickRepository` and follows the active editor (010's "Working on" tests still pass).
3. Store for stories 1–2 (no request) and the adapter: item, tooltip, click, pick list.
4. Story 3: endpoints (`refCreator`, `pullRequestWorkItems`), reads and caches in the store, slow-cycle timer; request-count tests (SC-004).
5. Check on the four test projects (quickstart), record any new API fact.

## Complexity Tracking

No violations to justify.
