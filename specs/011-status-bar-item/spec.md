# Feature Specification: Status bar item of the current branch

**Feature Branch**: `main` (solo project)

**Created**: 2026-11-16

**Status**: Draft (clarified 2026-11-16)

**Input**: User description: "Status bar item of the current branch (phase three, step 1 in specs/README.md; builds on 007 story 3). Port of the old project's README section 7 'Work item of the current branch', process-agnostic and without company specifics."

Phase three, step 1 ([specs/README.md](../README.md)). It builds on 007 story 3 (which items a branch belongs to) and shows them outside the sidebar, so the user sees what they are working on from any editor. Pull request notifications and the base-branch alert are later steps, not part of this spec.

**UI path**: the status bar is a native VS Code item, not a webview: no component of `src/webview/components` and no Storybook story. Reference: the old project's status bar (README section 7), ported with the changes below (colours and icons from the process, no branch naming convention).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See the item of my branch (Priority: P1)

With a branch checked out that belongs to one of my work items, the status bar shows that item: the icon of its type and its id (`#12`), in its type's colour. Hovering it describes the item; clicking it opens the item. With a branch that belongs to no item (the default branch, a release branch), nothing is shown.

**Why this priority**: it is the whole feature for the common case, a branch for one of my own items, and it costs no request: the data is the sidebar's (004, 007).

**Independent Test**: on the Agile test project, check out the branch linked to story #12. The status bar shows the story icon and `#12` in the story's colour; the tooltip gives type, assignee, title, state and "current sprint"; a click opens #12. Check out `main`: the item disappears.

**Acceptance Scenarios**:

1. **Given** the checked-out branch is linked to my item #12, **When** the git state is read, **Then** the status bar shows #12 with its type's icon and colour.
2. **Given** a branch named `bug_12` with no link, and #12 in my list, **When** the git state is read, **Then** #12 is shown (007's number rule).
3. **Given** the default branch, a detached HEAD or no repository, **When** the git state is read, **Then** no item is shown.
4. **Given** the label setting is "id and title", **When** #12 is shown, **Then** its title follows the id.
5. **Given** the item, **When** the user hovers it, **Then** the tooltip lists type, assignee, title, state and the iteration distance: "current sprint", "starts in 4 days", "ended 13 days ago", or "no sprint".
6. **Given** the setting that turns the item off, **When** it is off, **Then** nothing is shown and nothing is read for it.

---

### User Story 2 - A branch of several items (Priority: P2)

A branch can belong to several items: those that link it (directly or through one of their tasks), the one whose id is in its name, and those linked to its active pull request. The status bar lists them closest sprint first, up to a maximum (default 3), then `+N`. A click with several items offers a pick list in the same order.

**Why this priority**: shared branches (a bug fixed on a story's branch) are common, and a wrong single item misleads; but one item already covers most branches.

**Independent Test**: on the Scrum test project, link one branch to a backlog item of the current sprint, a bug of the next sprint and a task of that backlog item. The status bar shows the backlog item then the bug, not the task; a click offers both in that order.

**Acceptance Scenarios**:

1. **Given** items in the current sprint, a future sprint and a past one, **When** listed, **Then** the current sprint comes first, then by days to the sprint's dates (the future before the past at the same distance), then items with no sprint.
2. **Given** two items of the same sprint, **When** listed, **Then** the one whose id is in the branch name comes first, then the lower id.
3. **Given** an item of the task level and its parent are both linked to the branch, **When** listed, **Then** only the parent is shown; a task whose parent is not listed is shown.
4. **Given** 5 items and the maximum at 3, **When** listed, **Then** 3 are shown then `+2`; with "id and title" only the first shows its title.
5. **Given** several items, **When** the status bar has one colour, **Then** it takes the first item's colour.
6. **Given** an item in a Completed state, **When** its branch is checked out, **Then** it is still listed.

---

### User Story 3 - A colleague's branch (Priority: P3)

When I check out someone else's branch (to review their pull request), its items are usually not in my list. The status bar still shows them, marked with an eye, followed by the name of the branch's owner: whoever created the branch on the server, or, when it was not pushed, the item's assignee. The tooltip names the assignee, the state and the branch.

**Why this priority**: useful when reviewing, but it is the only story that costs requests.

**Independent Test**: with the second identity, push a branch linked to story #16 assigned to it, open a pull request, and check it out as the first identity. The status bar shows the eye, the story icon, `#16 · <second identity>`.

**Acceptance Scenarios**:

1. **Given** a checked-out branch whose items are not in my list, **When** its active pull request links #16, **Then** #16 is read from Azure DevOps and shown with the eye and the branch owner's name.
2. **Given** a branch `bug_16` of a colleague with no pull request, **When** #16 links that branch, **Then** #16 is shown; when it does not, nothing is shown.
3. **Given** a listed item assigned to someone else, **When** shown, **Then** it has the eye too, with no extra request.
4. **Given** a branch with no server copy, **When** an item of it is shown, **Then** the name is the item's assignee; with no assignee, no name is shown.
5. **Given** an item that cannot be read (deleted, another project, no permission), **When** the branch is checked out, **Then** it is left out silently (constitution II).
6. **Given** the branch stays checked out, **When** time passes, **Then** these items are read again at the slow refresh cycle (006), not at every refresh.

### Edge Cases

- No connection, signed out, or the sidebar's data not loaded yet: nothing is shown (no "unknown" item).
- The git extension is not ready: nothing is shown until it is; a branch switch updates the item within a refresh of the git state.
- Several worktrees: the status bar follows the branch of this window's repository only; the other worktrees are 010's "Working on" concern.
- Several repositories open: the repository of the active editor, else the first one with a branch; the item follows a switch of editor.
- A number in the branch name that is not an item of mine (`release/2026`): not shown in stories 1 and 2. In story 3 a number alone is not enough; see FR-011.
- The type's icon or colour is missing from the metadata: a generic icon and the default status bar colour.
- An item listed and also reached through the PR: shown once.

## Clarifications

### Session 2026-11-16

- Q: What does a click open before the Details panel exists? → A: The item's card in the sidebar; its web page when it is not listed (FR-008).
- Q: On a colleague's branch, is the id in the branch name used? → A: Only when that item links the branch (FR-011).
- Q: Which repository with several open? → A: The active editor's, else the first with a branch (Edge Cases).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The status bar MUST show the items of the branch checked out in this window's repository, by 007's rule (007 story 3) extended with the items linked to the branch's active pull request (008).
- **FR-002**: Each item MUST show its type's icon and its id; the item MUST take the colour of the first item's type. Icons and colours come from the process metadata (002/FR-006), never from type names (constitution I).
- **FR-003**: A label setting MUST offer "id" (default) and "id and title"; with several items only the first shows its title.
- **FR-004**: Items MUST be ordered: current sprint first, then by days to their sprint's dates (future before past at equal distance), then no sprint; inside a sprint, the item named in the branch, then the lower id. Sprints are those of the user's teams (003); an iteration that is not one of their sprints counts as "no sprint".
- **FR-005**: An item of the task level MUST be hidden when its parent is also listed.
- **FR-006**: A setting MUST set the maximum shown (default 3, at least 1); the rest MUST show as `+N`.
- **FR-007**: The tooltip MUST give, per item: type, assignee, title, state and iteration distance; for story 3 items also the branch.
- **FR-008**: A click MUST open the item, or with several a pick list in the same order. Until the Details panel exists (phase three, step 2) a click reveals the item's card in the sidebar, or opens its Azure DevOps web page when it is not listed; step 2 switches the click to the panel. _Done with 012 (2026-11-27): a click opens the details panel._
- **FR-009**: An item not assigned to the user MUST start with an eye and end with the branch owner's name (the branch creator on the server, API-GIT-2; when not pushed, the assignee). An unassigned item has no eye.
- **FR-010**: A setting MUST turn the item off; when off, no request is made for it.
- **FR-011**: For a branch whose items are not in the user's list, the extension MUST read the items linked to its active pull request in one batch (API-WI-1, `errorPolicy: "omit"`, API-WI-2), and the item whose id is in the branch name only when that item links the branch (in the same batch), so a number such as `release/2026` never shows an unrelated item (constitution II).
- **FR-012**: Nothing MUST be shown when the branch, the connection or the data is unknown (constitution II).

### Request cost (006)

- Stories 1 and 2: **0 requests**; the cards of 004, the branch links of 007 and the PRs of 008/009 already loaded.
- Story 3, on a branch change: at most **4 requests**: the branch's ref with its creator (API-GIT-2, cached for the branch), the project's active PR list when 009 has not loaded it (API-PR-9), the PR's work items (API-DEV-2), and one batch of its items (API-WI-1). The creator of a branch never changes, so it is read once; each slow cycle while the branch stays checked out costs at most **3** (corrected by the plan, research R5).

### Key Entities

- **Branch item**: a work item shown for the branch: id, type (icon, colour), title, state, assignee, iteration, why it belongs (link, name, PR), whether it is the user's.
- **Status bar entry**: the ordered branch items, the count past the maximum, the colour, and the owner name for items not the user's.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: On each of the four test projects, a branch linked to one of the user's items shows that item within 2 seconds of the checkout, with no request.
- **SC-002**: On the default branch and on a branch whose number is not an item, nothing is shown (no false item) on all four projects.
- **SC-003**: The ordering of story 2 holds on recorded data of the four processes (pure tests).
- **SC-004**: A colleague's branch with an active PR shows its items with at most 4 requests at checkout, at most 3 per slow cycle and none between.

## Assumptions

- The data of 004 (cards with type, state, assignee, iteration), 007 (branch links, git state) and 008/009 (active PRs) is reused; this spec adds no sidebar view.
- "Assigned to the user" is 004's `notAssignedToMe`, inverted.
- The type icons of Azure DevOps (`icon_book`…) are a fixed set shared by every process; mapping them to product icons is not process-specific.
- The type colour is shown as is; contrast on the status bar is the theme's concern, as in the old project.
- Settings live under `romeo-azdo.statusBar.*`; their names are decided in the plan.
