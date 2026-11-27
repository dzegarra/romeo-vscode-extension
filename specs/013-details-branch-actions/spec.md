# Feature Specification: Branches, pull requests and header actions in the details panel

**Feature Branch**: `main` (solo project)

**Created**: 2026-11-27

**Status**: Draft

**Input**: User description: "Details panel: branches, PRs and header actions. (1) Create and associate a new branch to a work item even when it already has branches. (2) When creating a branch, show a clear visual sign before creation if the target repository is not one of the repositories in the current VS Code workspace. (3) In the Branches section, each branch gets a small create PR button; if the branch already has a PR, show the PR badge instead. (4) In the Tasks list, icons show which tasks have linked branches and which have linked PRs, telling them apart. (5) Move Create pull request, Checkout and the ⋯ menu to the header, next to See in Azure DevOps (which stays). Why: all main actions in one place; the panel is for working with items, their branches and their PRs inside VS Code. Scope: details panel only."

Changes to the details panel of [012](../012-work-item-details/spec.md) only. It reuses 007's create-branch flow and 008's create-PR flow; it does not change the sidebar, the status bar item or the other views.

**UI path** (constitution VIII, design-system.md port classes):

| Piece                                              | Path                                        | Reference                          |
| -------------------------------------------------- | ------------------------------------------- | ---------------------------------- |
| Header with the action buttons                     | variant of `DetailsHeader` and `ActionBar`  | 012 Storybook, Details screens     |
| Branches row with its PR button or PR badge        | variant of `BranchList`                     | 012 Storybook; `Button`, `Badge`   |
| "New branch" in Branches                           | variant of `Button` (text button)           | 012 Storybook                      |
| Repository picker sign "not in this workspace"     | new design (quick pick item marker)         | none; canvas design for approval   |
| Task row branch and PR icons                       | variant of `TaskRow`                        | sidebar canvas; `icons.tsx`        |

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The main actions in the header (Priority: P1)

The action buttons of 012 story 3 (the highlighted next step, **Create pull request**, **Checkout** with its menu, and **⋯**) move from the body of the panel to the header, on the same line as **See in Azure DevOps**, which stays. Their behaviour does not change: same next-step rule, same flows.

**Why this priority**: every other story adds actions; they need their place first, and the owner wants one place for all main actions.

**Independent Test**: on the Agile test project, open a story with a branch not checked out: Checkout (highlighted) and ⋯ sit in the header next to See in Azure DevOps, and nothing of the old action bar is left in the body. Check it out: Create pull request becomes the highlighted header button.

**Acceptance Scenarios**:

1. **Given** an item of the user's list, **When** the panel shows it, **Then** the header shows See in Azure DevOps followed by the next-step button, Checkout (when the item has a branch) and ⋯, and the body has no action bar.
2. **Given** an item not in the user's list, **When** shown, **Then** the header shows See in Azure DevOps and ⋯ (Reload) only, as 012 does today.
3. **Given** a narrow panel, **When** the header has no room for every button, **Then** See in Azure DevOps and the highlighted button stay visible and the others go into ⋯; no button is lost.
4. **Given** any button moved, **When** clicked, **Then** it runs the same flow as in 012 (012/FR-009).

---

### User Story 2 - A new branch for an item that already has some (Priority: P1)

The Branches section always offers **New branch**, even when the item already has linked branches (a second repository, a fix after a merge, a fresh start). It runs 007's create flow for this item: name proposal, repository, base branch, create on the server, link to the item, offer to check out.

**Why this priority**: today Create branch only appears when the item has no branch, so a second branch has to be made in the browser.

**Independent Test**: on the Scrum test project, open a backlog item with one linked branch, click New branch, create `<id>-second-try`: the item now lists both branches in the panel and in Azure DevOps.

**Acceptance Scenarios**:

1. **Given** an item with one or more linked branches, **When** the panel shows Branches, **Then** New branch is offered.
2. **Given** the user creates a branch from New branch, **When** it succeeds, **Then** it is linked to the item, the existing links are kept, and Branches lists it without waiting for the next refresh.
3. **Given** the new branch's name equals a branch already linked to the item in that repository, **When** confirmed, **Then** 007's "already exists" path applies (offer to check it out); nothing is linked twice.
4. **Given** an item with no branch, **When** shown, **Then** Create branch stays the highlighted header action (012 story 3) and New branch is also in Branches.

---

### User Story 3 - See when the branch goes to a repository outside the workspace (Priority: P1)

When the user creates a branch, the repository it goes to is shown before anything is written, and a repository that is not cloned in any folder of the current VS Code workspace carries a clear sign ("not in this workspace"), so the user knows they will not be able to check it out here.

**Why this priority**: a branch created in the wrong repository is the most likely mistake once the repository can be picked, and it is noticed only later.

**Independent Test**: on the test organization, open a workspace with only `playground` cloned, create a branch for an item and choose another repository of the project: the choice is marked "not in this workspace" before the branch is created; choose `playground`: no mark.

**Acceptance Scenarios**:

1. **Given** the create flow lists the project's repositories, **When** shown, **Then** the repositories of the workspace come first and every other one carries the "not in this workspace" sign.
2. **Given** the project has a single repository, **When** it is outside the workspace, **Then** the picker is still shown with the sign, before the branch is created, with a way to cancel.
3. **Given** a branch created outside the workspace, **When** it succeeds, **Then** no checkout is offered; the message says the branch is on the server and linked.
4. **Given** the workspace's remotes cannot be read, **When** the list is shown, **Then** no repository is marked (constitution II: unknown means silent).

---

### User Story 4 - A pull request button on each branch (Priority: P2)

Each row of Branches ends with either the badge of its pull request (same badge and status as the track and the sidebar, 008 story 1; click opens the PR) or, when the branch has no active PR, a small **Create PR** button that runs 008's create flow for that branch.

**Why this priority**: with several branches per item (story 2), the header's single Create pull request does not say which branch it is for.

**Independent Test**: on the Basic test project, open an Issue with two branches, one with a draft PR: that row shows the Draft badge, the other a Create PR button. Click it: the PR is created from that branch to the default branch, linked to the Issue, and the row now shows its badge.

**Acceptance Scenarios**:

1. **Given** a branch with an active PR (draft or published), **When** its row is shown, **Then** it shows the PR badge and no create button.
2. **Given** a branch with no active PR that exists on the server, **When** its row is shown, **Then** it shows a small Create PR button.
3. **Given** a branch marked "deleted" (007 story 1, scenario 2), **When** its row is shown, **Then** it has no create button.
4. **Given** a branch with only completed or abandoned PRs, **When** shown, **Then** it shows the Create PR button (a new PR may be wanted) and no badge for the closed ones.
5. **Given** the user clicks Create PR, **When** the flow ends, **Then** the PR is created on the server from that branch, checked out or not, and even when its repository is not in the workspace, and the row shows its badge without waiting for the next refresh.
6. **Given** an item not in the user's list (012/FR-010, branches by name only), **When** shown, **Then** rows show neither badge nor button (what is not known is not shown).

---

### User Story 5 - Tasks show their branches and PRs (Priority: P3)

In the Tasks list (012 story 5), a task with a linked branch shows a branch icon and a task with a linked PR shows a PR icon; the two icons differ, and a tooltip names the branch or the PR.

**Why this priority**: it tells at a glance which tasks already have code, but nothing is blocked without it.

**Independent Test**: on the CMMI test project, a requirement with three tasks: one with a branch, one with a PR, one with none. The first shows the branch icon, the second the PR icon, the third none.

**Acceptance Scenarios**:

1. **Given** a task with a branch link, **When** shown, **Then** it shows the branch icon; with a PR link, the PR icon; with both, both icons.
2. **Given** a task with several branches or PRs, **When** the user hovers the icon, **Then** the tooltip lists them (repository and branch, or PR number and title when known).
3. **Given** the links of a task cannot be read, **When** shown, **Then** no icon is shown.
4. **Given** the icons, **When** shown, **Then** they cost no request: they come from the task's relations already read (005/FR-007).

### Edge Cases

- A repository cloned twice in the workspace, or reached through two remotes: it counts as in the workspace.
- A multi-root workspace with folders of several organizations or projects: only the clones of the item's project count.
- A branch link to a repository the user cannot read: listed by name, no button, no badge.
- A PR from the branch exists in another repository (fork): not shown as this branch's PR (008 edge cases).
- Two active PRs from one branch to different targets: the row shows both badges.
- The header's highlighted Create pull request and the row buttons: the header's acts on the checked-out branch, as 012 does.

## Clarifications

### Session 2026-11-27 (specify)

- Q: What does a row's Create PR do for a branch that is not checked out? → A: It creates the PR on the server from that branch, with no checkout, also for a repository outside the workspace (FR-008).
- Q: How is the repository of a new branch chosen? → A: Always picked: the create flow always lists the project's repositories, the workspace's first with the window's preselected, the others marked "not in this workspace" (FR-004).
- Q: Which checks besides the owner's Done list? → A: Unit tests of the pure rules and the Storybook fidelity check (ui-check, then the owner's); no run on the four test projects required.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The action buttons of 012/FR-009 (next step, Create pull request, Checkout with its menu, ⋯) MUST be in the header, after See in Azure DevOps, and the body MUST NOT show them. Their rules and flows do not change.
- **FR-002**: When the header has no room, buttons other than See in Azure DevOps and the highlighted one MUST move into ⋯.
- **FR-003**: Branches MUST offer New branch for any item of the user's list, whatever the number of linked branches; it runs 007's create flow (007/FR-003), which adds a link and keeps the existing ones.
- **FR-004**: The create flow MUST always ask for the repository, listing the project's repositories with the workspace's first and the window's preselected, and MUST mark each repository with no clone in the current workspace as "not in this workspace", also when it is the only one.
- **FR-005**: "In the workspace" MUST mean: a folder of the workspace has a git remote pointing to that repository of the item's organization and project (read from the remotes, no request). Remotes that cannot be read mark nothing.
- **FR-006**: After a branch is created outside the workspace, checkout MUST NOT be offered.
- **FR-007**: Each Branches row MUST show the badge of its active PR (008/FR-002 status), or a small Create PR button when the branch exists and has no active PR; deleted branches and unlisted items show neither. "No active PR" needs the PR facts read: PR facts unknown or in error → neither badge nor button (constitution II), so no duplicate PR is offered.
- **FR-008**: Create PR on a row MUST run 008's create flow (008 story 2: target, title, linked items, draft setting) with that branch as source, on the server, with no checkout and no local git needed.
- **FR-011**: The pure rules of this spec (badge or button per row, the workspace mark, the task icons, the header's overflow order) MUST be unit-tested (constitution VI).
- **FR-009**: Task rows MUST show a branch icon for a linked branch and a distinct PR icon for a linked PR, each with a tooltip naming what is linked, built from relations already read.
- **FR-010**: Every new or moved piece MUST have its loading, empty, error and disabled states (constitution IX); a button whose flow is running is disabled until it ends.

### Request cost (006)

- Header move, task icons, "not in this workspace": **0** requests (data already held; remotes are local).
- New branch: 007's cost (repositories, refs, create, link), unchanged.
- Row PR badges: **0** extra for listed items (the PR facts 012 already holds).
- Create PR from a row: 008's create cost, unchanged.

### Key Entities

- **Branch row**: repository, branch, exists, checked out, its active PRs (zero or more).
- **Repository choice**: a project repository and whether it is in the workspace.
- **Task code links**: per task, its linked branches and its linked PRs.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A user can add a second branch to an item that already has one with the panel only, in one action and at most the confirmations of 007.
- **SC-002**: In every branch creation, the target repository and, when it applies, the "not in this workspace" sign are visible before the branch is written.
- **SC-003**: Every row of Branches of a listed item shows exactly one of: a PR badge, a Create PR button, or neither (deleted branch); never both.
- **SC-004**: On each of the four test projects, a task with a branch, one with a PR and one with none are told apart by their icons.
- **SC-005**: Every button of 012's action bar (next step, Checkout, ⋯) is in the header; opening and refreshing the panel costs no more requests than in 012.

## Assumptions

- New branch also exists alongside the header's highlighted Create branch for an item with no branch; both run the same flow.
- The guardrail is "details panel only": the always-ask picker of FR-004 applies when the create flow starts from the panel; 007's flow started elsewhere (sidebar, command) keeps its current repository choice. The flow stays one shared flow with an option, not a copy.
- The PR badge reuses the existing `Badge` and the status of 008/FR-002; clicking it opens the PR as Open PR #N does.
- The task icons reuse the branch and pull-request icons of `icons.tsx` if they exist; a new icon needs a design approval.
- Acceptance: unit tests and the Storybook fidelity check (Clarifications); the stories' Independent Tests stay as manual guides.
