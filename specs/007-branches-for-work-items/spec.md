# Feature Specification: Branches for work items

**Feature**: `007-branches-for-work-items` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 2

**Input**: Developers start work on an item by creating a branch, and Azure DevOps ties the two through a development link. The extension must show the branches of each item of the sprint list (004), create a linked branch from an item, check it out, and help clean up branches whose work is merged, with no team naming convention built in.

## User Scenarios & Testing

### User Story 1: See an item's branches (Priority: P1)

On a card of the sprint list, the user sees the branches linked to the item (and to its tasks), whether each still exists, and which one is checked out.

**Why this priority**: it connects the board to the code; every other branch action starts here.

**Independent Test**: story #17 of the Agile test project links branch `feature/16-store-cards` of `playground`; the card lists it as existing; after the branch is deleted on the server, it is listed as "deleted".

**Acceptance Scenarios**:

1. **Given** an item with a branch `ArtifactLink` (API-DEV-1), **When** its card is shown, **Then** the branch is listed with its repository name; it is marked "checked out" when it is the current branch of the open folder.
2. **Given** a linked branch that no longer exists on the server (API-GIT-2 answers no exact match), **When** the card is shown, **Then** it is marked "deleted" and offers no checkout.
3. **Given** a branch of another repository than the open folder's, **When** the card is shown, **Then** it is listed dimmed, with no checkout.
4. **Given** branches linked to the item's tasks, **When** the card is shown, **Then** they are listed under their task.

### User Story 2: Create a branch from an item (Priority: P1)

The user runs **Create branch** on an item; the extension proposes a name, creates the branch on the server from the base branch, links it to the item, and offers to check it out.

**Acceptance Scenarios**:

1. **Given** the setting `branches.nameTemplate` (default `{id}-{title}`), **When** the user creates a branch for #12 "Pay with a saved card", **Then** the proposed name is `12-pay-with-a-saved-card` (title lower-cased, non-alphanumerics to `-`, at most 50 characters), editable before confirming. The template may use `{id}`, `{title}`, `{type}`, `{user}` (alias of the signed-in user); team conventions such as `feature/{id}-{title}` are a setting, never a default.
2. **Given** the base branch is the repository's default branch (API-GIT-1), unless the user picks another, **When** the branch is created, **Then** it is created on the server at the base's head (API-GIT-3), linked to the item (API-DEV-1), and the user is offered **Check out** (fetch and switch) or **Not now**.
3. **Given** a branch of that name already exists, **When** the user confirms, **Then** the extension says so and offers to link and check out the existing one instead.
4. **Given** uncommitted changes in the working tree, **When** the user checks out, **Then** the extension asks (stash, carry the changes, cancel) and never discards them.

### User Story 3: Know which item I am working on (Priority: P2)

The item whose branch is checked out (linked, or with its id in the branch name) is marked "working on" in the sprint list and shown in the status bar.

### User Story 4: Clean up merged branches (Priority: P2)

The extension offers to delete a branch whose pull request was completed and that has no active pull request, locally and on the server, after a confirmation.

**Acceptance Scenarios**:

1. **Given** a branch with a completed PR and no active one, **When** its card is shown, **Then** it offers **Delete branch**.
2. **Given** the user confirms, **When** the branch is deleted, **Then** the extension first reads the branch head and stops if it moved since the PR's last merge source commit, because the server does not check (API-GIT-4).
3. **Given** the repository's default branch or a branch protected by policy, **When** cards are shown, **Then** delete is never offered for it.

### Edge Cases

- Git hosted outside Azure Repos (GitHub with Azure Boards): branch links are GitHub links; phase two shows them read-only and creates no branch. [NEEDS CLARIFICATION: support creating GitHub branches later?]
- Several repositories in the workspace: branches are created in the repository of the active folder.
- A branch name with characters git refuses: the proposal is sanitized, and a manual name is validated before sending.
- No permission to create branches: the server error is shown as is.

## Requirements

### Functional Requirements

- **FR-001**: Branch links MUST be read from the items' relations already loaded by 004 (no extra request) and parsed per 005/FR-007.
- **FR-002**: Branch existence MUST be asked to the server (`refs?filter=` with exact comparison, API-GIT-2), cached 10 minutes per repository, never inferred from local remote-tracking refs.
- **FR-003**: Branch creation MUST create the ref on the server (API-GIT-3) and add the development link in the same user action; a failed link MUST be reported without deleting the branch.
- **FR-004**: The name template MUST be a setting with a neutral default; no convention of a particular team is built in (constitution I).
- **FR-005**: Checkout MUST go through the VS Code git extension API and MUST NOT lose uncommitted changes.
- **FR-006**: Deletion MUST be confirmed, MUST re-read the branch head immediately before deleting and refuse when it differs from what the user saw (API-GIT-4), and MUST NOT be offered for the default branch.
- **FR-007**: Ahead/behind counts against the base MAY be shown, read for all branches of a repository in one request (API-GIT-5).

## Success Criteria

- **SC-001**: Creating and checking out a branch from an item takes one command and at most two confirmations.
- **SC-002**: Showing the branches of a sprint list costs at most one `refs` request per repository per 10 minutes.
- **SC-003**: No branch is deleted without a confirmation and a fresh head check.
