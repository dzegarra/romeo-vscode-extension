# Implementation Plan: Branches, pull requests and header actions in the details panel

**Branch**: `main` (solo project) | **Date**: 2026-11-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/013-details-branch-actions/spec.md`

## Summary

The panel's action buttons move into the header next to See in Azure DevOps; Branches always offers New branch, whose repository picker (from the panel only) lists the workspace's repositories first and marks the others "not in this workspace"; each branch row shows its PR badge or a small Create PR button that creates the PR on the server from that branch; task rows show branch and PR icons. Everything is built from data 012 already holds, plus 007's and 008's flows, split where needed (research R3, R4).

## Technical Context

Shared stack: docs/architecture.md. This feature adds:

**Primary Dependencies**: none new. Icons `git-branch` and `git-pr` of `icons.tsx`.

**Performance Goals**: 0 extra requests to open or refresh the panel (SC-005). Task relations come in the batch 012 already sends (research R6). New branch and Create PR cost what 007 and 008 cost.

**Constraints**: the picker change applies only when the flow starts from the panel (spec assumption); the row Create PR needs no local git.

**Scale/Scope**: items with up to a few dozen branches, PRs and tasks; any number of folders in the workspace.

## Constitution Check

- I Any process: no type, state or field name; tasks by 012's task level, links by `System.LinkTypes.*` and artifact links. ✅
- II Unknown means silent: remotes not read → no mark; existence unknown → no Create PR; task relations missing → no icon. ✅
- III Read first, write on purpose: the only writes are 007's create and link and 008's create, each from a click with their confirmations. ✅
- IV Request budget: 0 extra per open or refresh (research R6). ✅
- V Verified facts: no new API fact; API-PR-1 already verified to create from server refs. ✅
- VI Pure logic: `inWorkspace`, `branchRowActions`, task links, header overflow in `src/core`, unit-tested. ✅
- VII Secrets: unchanged. ✅
- VIII Specs first: spec agreed 2026-11-27. ✅
- IX UI: every row below has a path and a reference; the workspace sign and the changed layouts need the owner's canvas approval (blocking design task). ✅ with gate.

Re-check after Phase 1: unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/013-details-branch-actions/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/messages.md
└── tasks.md   (next phase)
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── branches/workspace.ts (+test)      # inWorkspace (R2), picker order (R3)
│   └── details/
│       ├── branches.ts (+test)            # BranchesModel, row badge or button (R5)
│       ├── children.ts (+test)            # task branches and PRs (R6)
│       └── actions.ts (+test)             # newBranch; header overflow order (R1)
├── store/detailsStore.ts (+test)          # task children read with relations (R6)
├── vscode/
│   ├── gitRemotes.ts                      # workspaceRepos() (R2)
│   ├── branchActions.ts (+test), branchUi.ts   # pick "always", marked picker (R3)
│   └── pullRequestActions.ts (+test)      # createPullRequestFor (R4)
├── views/detailsPanels.ts, detailsTargets.ts (+tests)  # newBranch, branchAction (R7)
├── extension.ts                           # wiring
└── webview/
    ├── detailsProtocol.ts (+test)         # models and messages (data-model, contracts)
    ├── components/DetailsHeader/          # actions slot (R1)
    ├── components/BranchList/             # row badge, Create PR, New branch
    ├── components/TaskRow/DetailsTaskRow  # branch and PR icons
    └── details/App.tsx, page.css, Screens.stories.tsx
```

**Structure Decision**: rules in `src/core` next to 012's details modules and 007's branches; the VS Code parts stay thin wrappers of the existing flows.

**UI** (constitution VIII, IX):

| Component / screen                        | Path                            | Reference                                   | States                                                                |
| ----------------------------------------- | ------------------------------- | ------------------------------------------- | --------------------------------------------------------------------- |
| `DetailsHeader` with actions              | variant                         | 012 Storybook DetailsHeader + ActionBar     | listed, not listed, narrow (overflow), action running (disabled)      |
| `BranchList` row badge / Create PR        | variant                         | 012 Storybook BranchList; `Badge`, `Button` | PR draft, PR published (status), no PR, deleted, not listed, creating |
| New branch in Branches                    | variant of `Button` (text)      | 012 Storybook                               | enabled, running, empty section (no branch yet)                       |
| Repository picker "not in this workspace" | new design (VS Code quick pick) | canvas board for approval                   | in workspace, outside, remotes unknown, single repository             |
| `DetailsTaskRow` icons                    | variant                         | sidebar canvas TaskRow; `icons.tsx`         | branch, PR, both, none, tooltip with several                          |
| Details screen                            | variant                         | 012 Screens.stories                         | header moved, Branches always present for listed items                |

## Complexity Tracking

None.
