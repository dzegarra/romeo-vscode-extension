# Feature Specification: Work item details panel

**Feature Branch**: `main` (solo project)

**Created**: 2026-11-16

**Status**: Planned

**Input**: User description: "Work item details panel, migrated from the old project (README section '3. Work Item Details panel'; phase three step 2 in specs/README.md). A webview panel that opens a single work item: header, state bar, track, buttons that follow the work, branches, history and tasks (or children), Before completion, Dependencies and Details. Everything process-agnostic (constitution I). Worktree actions come later with the Worktrees spec."

Phase three, step 2 ([specs/README.md](../README.md)). The sidebar (004, 010), the status bar item (011) and, later, the Track board, the Sprint timeline and the Release planner open one work item in this panel. It reuses the data of 002 (process model), 004 (cards), 005 (links), 007 (branches), 008 (pull requests) and 009 (reviews), and the write commands of 007 and 008.

What is **not** carried over from the old project (constitution I): its state names and the slots built on them (Approved, Committed, Ready to Test, ReOpened), the derived "In review" state, "Done is for testers only", the "your finish line" state, Integrated in Build, blocking tags and naming conventions. Worktree actions (Open, Remove worktree) come with the Worktrees spec (phase three, step 3); See in Track board and See in Sprint timeline come with those specs; Show in Release planner with the planner.

**UI path** (constitution VIII, design-system.md port classes):

| Piece                                                  | Path                                          | Reference                                                       |
| ------------------------------------------------------ | --------------------------------------------- | --------------------------------------------------------------- |
| Panel layout (main column, side column)                | new design                                    | old canvas, Details page; old `details Main` (port, generalize) |
| Header                                                 | redesign (old `WorkItemHeader`)               | old canvas; `Breadcrumb`, `TypeMarker`, `Badge`, `Avatar`       |
| State bar                                              | redesign (old `StateSelector`, `StateButton`) | old canvas; `StateMarker`                                       |
| Track                                                  | variant of `Track` (010)                      | sidebar canvas, Track                                           |
| Action buttons, Checkout menu, ⋯ menu                  | variant of `Button`                           | old canvas                                                      |
| Branches                                               | port and generalize (old `BranchRows`)        | old canvas                                                      |
| Tasks / Children, Add task                             | variant of `TaskRow`                          | sidebar canvas                                                  |
| Activity with filter chips                             | new design                                    | old canvas; `FilterChip`                                        |
| Side column (Before completion, Dependencies, Details) | redesign (old `Side`)                         | old canvas                                                      |
| Loading, error, item not found                         | variant of `ViewState`, `Banner`              | sidebar canvas                                                  |

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Open an item and read it (Priority: P1)

Clicking a card's id in the sidebar (or its Open icon on hover, or Open in its context menu), the status bar item, or a link inside the panel opens it in the details panel, in the editor area. The panel shows a header (the parent as a breadcrumb, the type and id, the title, badges, the sprint, the assignee, **See in Azure DevOps**, and the design links found in the description), the **state bar** (the states of the item's type, in process order, the current one marked), the description and the other rich-text fields that have a value, the **Children** list, and a side column with **Details** (fields). It is read-only in this story.

**Why this priority**: every later story and every later view (Track board, timeline, planner) needs a place to open an item. Reading costs almost nothing: the card data is the sidebar's.

**Independent Test**: on each of the four test projects, click a requirement-level item of the sidebar. The panel opens with its parent, type, id, title, the states of its type in the process order (Basic: To Do, Doing, Done), its children and its fields. Open an Epic: its children are its features or requirement items.

**Acceptance Scenarios**:

1. **Given** a card of the sidebar, **When** the user clicks its id, its Open icon (shown on hover) or Open in its context menu, **Then** the panel opens on it (004/FR-012 changes from "open in the browser" to "open the panel"); a click anywhere else on the card keeps 010's behaviour (unfold) and does not open the panel.
2. **Given** the status bar item of 011, **When** the user clicks it, **Then** the panel opens on that item (011/FR-008, step 2 switch).
3. **Given** the command "Open work item…", **When** the user types an id, **Then** the panel opens on it, whoever it is assigned to.
4. **Given** an item of a type with a Removed-category state, **When** it is not removed, **Then** the state bar leaves the Removed states out; **When** it is removed, **Then** its state is shown.
5. **Given** a state not in the metadata of the type, **When** shown, **Then** it appears with its name and no colour (002 story 1, scenario 4), with no warning.
6. **Given** the description links a design tool (by default `figma.com`; a setting lists the hosts), **When** shown, **Then** the header lists those links.
7. **Given** a parent, a child or a linked item in the panel, **When** the user clicks it, **Then** the panel shows that item, and **Back** returns to the previous one.
8. **Given** an id that does not exist or cannot be read, **When** opened, **Then** the panel says the item cannot be read, with no other detail (constitution II).

---

### User Story 2 - Move the state (Priority: P1)

A click on a state of the state bar moves the item to that state, after an inline confirmation when the confirmation setting asks for one (FR-019). The tooltip of each state names the change ("Move #12 from Active to Resolved"). If someone changed the item since it was read, the move is refused and the panel offers to reload. If the process refuses the move (a rule, a required field), the panel shows Azure DevOps' message.

**Why this priority**: changing a state is the most frequent write in a day's work, and the reason to open the panel instead of the browser.

**Independent Test**: on the Scrum test project, open a backlog item in New and click Committed: the item is Committed in Azure DevOps and the sidebar card follows at once. Change its title in the browser, then click Done in the panel without reloading: the move is refused and Reload is offered.

**Acceptance Scenarios**:

1. **Given** the confirmation setting at its default and state B in the Proposed or InProgress category, **When** the user clicks B, **Then** no confirmation is asked; **Given** B in the Completed or Removed category, **Then** an inline confirmation is asked first, and Cancel writes nothing.
2. **Given** the item in state A, **When** the user clicks state B (and confirms when asked), **Then** one write moves it to B with a revision test (constitution III), and the panel and the sidebar show B.
3. **Given** the item changed in Azure DevOps since it was read, **When** the user clicks a state, **Then** nothing is written and the panel says so, with Reload.
4. **Given** a process rule refuses the change (API-PROCX-8), **When** the user clicks the state, **Then** the panel shows the message of Azure DevOps and stays on the old state.
5. **Given** a write is in progress, **When** the user clicks another state, **Then** nothing happens until the first write ends.
6. **Given** the user cannot write the item (permission), **When** the user clicks a state, **Then** the panel shows Azure DevOps' refusal.

---

### User Story 3 - Track and the next step (Priority: P2)

For an item of the user's list (004), the panel shows its **track**: branch, pull request, CI, review, ready to merge, completed, each with a marker (passed, needs you, broken, in flight, not reached) and short notes (where the branch is, the PR and when it was published, the CI result, the required approvals and who is missing, the merge status). The buttons follow the work: the next step is highlighted (**Create branch**, **Create pull request**, **Publish**, **Open PR #N**), **Checkout** with a menu (Delete branch), and **⋯** (Reload, See in Azure DevOps). These buttons are in the header, next to See in Azure DevOps (013/FR-001). The **Branches** list shows each linked branch with its repository, ahead/behind and whether it is checked out.

**Why this priority**: it turns the panel into the place where the work of one item moves forward, but story 1 and 2 already beat the browser.

**Independent Test**: on the Agile test project, open a story of the sidebar with no branch: Create branch is highlighted. Create it from the panel and check it out (007's "Link and check out"): the track's first station passes and Create pull request becomes the next step. Create the PR: the PR station shows it and Open PR appears.

**Acceptance Scenarios**:

1. **Given** an item of the user's list, **When** shown, **Then** the track is built from the data the sidebar already holds (007, 008, 009), with no request.
2. **Given** no linked branch, **When** shown, **Then** Create branch is the highlighted action and runs 007's create flow for this item.
3. **Given** a branch and no PR, **When** shown, **Then** Checkout is highlighted when the branch is not checked out in this window, and Create pull request (008's create flow, which works from the checked-out branch) when it is; with a draft PR, Publish; with a published PR, Open PR #N, and the others move to ⋯.
4. **Given** a linked branch not checked out, **When** the user clicks Checkout, **Then** 007's checkout runs; its menu offers Delete branch (007's delete flow, with its checks).
5. **Given** an item not in the user's list, **When** shown, **Then** the track is not shown and Branches lists the linked branches by name only (constitution II: what is not known is not shown).

---

### User Story 4 - What keeps it from being completed, and its dependencies (Priority: P2)

The side column shows **Before completion**: one list of what is in the way, its open predecessors first (with their assignee, click one to open it), then the empty fields the process requires to complete it, then the fields and tags the user listed in a setting (off by default, constitution I), or _Nothing in the way_. Below it, **Dependencies**: predecessors and successors with their state and sprint, a risk mark when a predecessor is not completed and its sprint ends after this item's sprint starts.

**Why this priority**: it answers "can I close this?" without leaving VS Code; it is the place the Dependencies decision of specs/README.md puts dependencies by default.

**Independent Test**: on the CMMI test project, link requirement A as predecessor of requirement B, both in the current sprint, A active. Open B: Before completion lists A with its assignee; Dependencies shows A with the risk mark. Complete A: both clear on the next refresh.

**Acceptance Scenarios**:

1. **Given** an open predecessor (005's link, not in a Completed or Removed category), **When** shown, **Then** it is listed in Before completion with its assignee.
2. **Given** no predecessor and nothing else in the way, **When** shown, **Then** Before completion says _Nothing in the way_.
3. **Given** a predecessor whose sprint ends after this item's sprint starts, **When** shown, **Then** Dependencies marks it as a risk; a predecessor with no sprint, or this item with no sprint, has no mark (constitution II).
4. **Given** a linked item that cannot be read, **When** shown, **Then** it is left out silently.

---

### User Story 5 - History and tasks (Priority: P3)

For an item of the requirement level or the bug category, the panel lists its **tasks** (children of the task level) with a state badge in its state's colour (click it to change the task's state, as in story 2), and **Add task**. Below, its **activity**, read only when the user scrolls to it: state changes, pull requests created and completed, pushes, votes and CI runs, five at first then "Show all", newest first, with a chip per kind to show only that kind. A date shows the day of the week on hover. The tasks and PRs as timeline bars come with the Sprint timeline spec (phase three, step 5), which builds the bars; this spec shows them as lists.

**Why this priority**: useful for a long-lived item and at the sprint review, but the item can be worked without it.

**Independent Test**: on the Basic test project, open an Issue with two tasks: both are listed with their states. Add a task from the panel: it appears under the Issue in Azure DevOps, assigned to the user, in the Issue's iteration and area. Scroll to the activity: the state changes and the PR of the Issue are listed.

**Acceptance Scenarios**:

1. **Given** an item of the requirement level or the bug category, **When** shown, **Then** its tasks replace the Children list; other types keep Children.
2. **Given** the user clicks Add task and types a title, **When** confirmed, **Then** one item of the task level is created as a child, assigned to the user, in the parent's iteration and area; with several types at the task level the user picks one.
3. **Given** the activity is not scrolled into view, **When** the panel opens, **Then** nothing is read for it.
4. **Given** more than five events, **When** shown, **Then** five appear and "Show all" shows the rest; a kind chip filters them.
5. **Given** a PR or build that cannot be read, **When** the activity is built, **Then** its events are left out silently.

### Edge Cases

- Signed out or no connection: the panel shows the sign-in state of 001, like the sidebar.
- The item is deleted while the panel is open: the next refresh shows "cannot be read".
- The item moves to another project (ids are organization-wide, API-ORG-1): it is shown with the metadata of its new project's process.
- An item of another project of the organization: shown with its own project's process model (read once, 002/FR-011).
- A type with no task level (task level hidden by the team): the requirement item keeps the Children list.
- A role field the process lacks (Effort in a process with none, 002/FR-007): its badge and field are left out.
- The panel is hidden (another editor tab in front): it is not refreshed until it is visible again (006/FR-006).
- Two VS Code windows with the panel open on the same item: a write in one shows in the other at its next refresh.
- A pinned tab and the reused panel on the same item: a write in one shows in both at once (same window).
- Pinned tabs are not restored after VS Code restarts (no item is read at start-up for a panel nobody opened).
- An item with dozens of children or links: all are listed; the request cost stays one batch per 200 (API-WI-1).

## Clarifications

### Session 2026-11-16 (specify)

- Q: Which empty fields are "in the way"? → A: Both: those the process requires for the state, plus an opt-in list of fields and tags in the settings (FR-012).
- Q: Tasks and PRs as timeline bars now? → A: Later, with the Sprint timeline spec; lists here (story 5).
- Q: One panel or one per item? → A: Not answered at specify; settled at clarify (below).

### Session 2026-11-16 (clarify)

- Q: How does a sidebar card open the panel, given a click unfolds it? → A: Only by clicking its id, the Open icon on hover, or Open in its context menu; nothing else (FR-001, story 1).
- Q: Does a new item replace the shown one or open its own tab? → A: One panel reused, with Back, plus Pin to keep an item in its own tab (FR-001).
- Q: Does a click on a state move it at once or ask first? → A: Configurable: never, only into Completed or Removed (default), or always (FR-019).
- Q: Can the panel edit anything besides the state? → A: No: title, assignee, tags, fields and description are read-only; See in Azure DevOps edits them (FR-020).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The panel MUST open from a sidebar card (only by its id, its Open icon on hover, or Open in its context menu; nothing else on the card opens it), the status bar item, a link inside the panel and the command "Open work item…" (by id). One panel is reused: opening another item replaces the one shown, and Back returns to the previous one. **Pin** keeps the shown item in a tab of its own (it no longer follows what is opened, and its links open in the reused panel); opening an item that has a pinned tab brings that tab forward; closing a pinned tab unpins it. Unpin, on a pinned tab, returns its item to the reused panel.
- **FR-002**: The header MUST show every ancestor up to the top with its title (`Breadcrumb`, clickable; it stops silently at one that cannot be read), the type (`TypeMarker`) and id, the title, and on the line under it the assignee (`Avatar`), the iteration (its last path segment, accent when it is 003's current sprint) and the area (its last path segment), each with its full path in a tooltip, then the tags, the badges of the fields the team's board card shows for the type (API-BOARD-9), See in Azure DevOps, and the design links of FR-003.
- **FR-003**: Design links MUST be the links of the description whose host is in a setting (default `figma.com`).
- **FR-004**: The state bar MUST list the states of the item's type in process order (API-PROC-9), coloured from the metadata (002/FR-006), with the current one marked; Removed-category states only when the item is in one.
- **FR-005**: The main column MUST show the item's rich-text fields that have a value (fields of type `html`, API-WI-14), description first; the content is sanitized (no script, no remote style); its images hosted by the organization are shown (downloaded by the extension, never by the page), others as links.
- **FR-006**: The Details box MUST list the non-rich-text fields with a value that the type's form shows (its Details tab, from the project type's `xmlForm`, API-PROCX-22/24), in the form's groups and order, then a History group (created and changed); identity fields show an `Avatar` with the name. The other fields with a value come after a "Show N more fields" text button. A form that cannot be read leaves one plain list of every field (constitution II). Area and iteration are in the header (FR-002).
- **FR-021**: Every date of the panel MUST use one format in local time ("just now", "12 min ago", "3 h ago", "yesterday, 14:20", "Mon, 14:20", "16 Nov", "18 Dec 2025"; a date-only field without time), with the full moment in a tooltip.
- **FR-007**: Clicking a state MUST (after the confirmation of FR-019, when asked) move the item with one write that carries a revision test (constitution III); a refused write MUST show Azure DevOps' message and change nothing in the panel. (API-WI-16; refusals: API-WI-17).
- **FR-008**: After a successful write, the panel, the sidebar card and the status bar item MUST show the new state without waiting for the next refresh.
- **FR-009**: For an item of the user's list, the panel MUST show the track and the next-step actions of story 3, built from 007, 008 and 009 data, and MUST run their existing flows (create branch, create, publish and open PR, checkout, delete branch). The buttons are in the header, next to See in Azure DevOps (013/FR-001).
- **FR-010**: For an item not in the user's list, the panel MUST NOT show the track, and MUST list linked branches from its relations (API-DEV-1) by name only.
- **FR-011**: Before completion MUST list the open predecessors (005), then the empty fields of FR-012, or _Nothing in the way_.
- **FR-012**: The empty fields counted MUST be (a) the fields the process requires to reach a Completed-category state: always-required fields, and fields a process rule makes required when the state is one of the Completed category, except fields the process fills itself (API-PROCX-20; plan research R3), and (b) the fields and tags named in an opt-in setting, empty by default: a listed field counts when empty, a listed tag when missing. Rules that cannot be read leave (a) to the always-required fields only, silently (constitution II).
- **FR-013**: Dependencies MUST list predecessors and successors with state and sprint, and mark a predecessor as a risk only when both sprints are known and the predecessor's ends after this item's starts. A setting of the Dependencies decision (specs/README.md) is not needed here: the box is always in the panel.
- **FR-014**: Requirement-level and bug-category items MUST list their tasks with a clickable state badge (the write of FR-007) and Add task (story 5, scenario 2). (API-WI-18).
- **FR-015**: The activity MUST be read only when scrolled into view, MUST list state changes, PRs created and completed, pushes, votes and CI runs, and MUST cache what is in the past (constitution IV).
- **FR-016**: While visible, the panel MUST refresh at the sidebar's cycle (006/FR-006) and on Reload; hidden, it MUST NOT request anything.
- **FR-017**: Every section MUST have its loading, empty and error states (constitution IX); the page's loading state is a skeleton of its own layout; an input that cannot be read hides its part silently (constitution II).
- **FR-018**: No type, state or field name of a process MUST be written in the code (constitution I): levels by category id, states by category, fields by role or by type metadata.
- **FR-019**: A setting MUST choose when a state move asks for an inline confirmation ("Move #12 to Done?"): **never**, **only into a Completed or Removed category** (default), or **always**. It applies to the state bar and to the task state badges (FR-014).
- **FR-020**: The only writes of the panel MUST be the state moves (FR-007, FR-014), Add task (FR-014) and the existing flows of 007 and 008 (FR-009). Title, assignee, tags, fields and rich-text fields are read-only; editing them is done through See in Azure DevOps.

### Request cost (006)

- Opening an item of the user's list: **1 request**, a batch of the item with its relations and its parent, children and linked items not already loaded (API-WI-1, API-WI-3; one more per 200 ids).
- Opening another item: at most **2**: the item with its relations, then its linked items in one batch; plus the process model of another project, once (002/FR-011).
- A state move or Add task: **1** write; its answer is the item, so no read follows (corrected by the plan, research R1–R2).
- The type's form of FR-006: **1** request per project and type the first time (API-PROCX-22, 34–46 KB), then only the parsed form is kept with the process model.
- Ancestors of FR-002: **1** batch per level not already held (the sidebar holds most), as 004/FR-008.
- Required fields of FR-012 (a): **1** request per type and process the first time, then cached with the process model (research R3).
- Images of the rich text: **1** request per image of the organization, once (cached by URL, research R6).
- The activity, when scrolled to: **1** for the item's updates (API-WI-6) and **4 per PR** (the PR, its iterations, threads and builds: API-PR-9, API-PR-5, API-PR-4, API-BLD-2); completed PRs and past updates are cached and never read again.
- Each refresh cycle while visible: **1** batch for the items of every visible panel (reused and pinned together) and their linked items, only when the sidebar's cycle did not already bring them.

### Key Entities

- **Item detail**: one work item with its type (from 002), state, fields, rich-text fields, parent, children, tasks, links (005), branches (007), PRs (008/009) and revision.
- **State bar**: the ordered states of the type, the current one, the one being written.
- **Track** (shared with 010): stations, markers and notes for one item.
- **Before completion**: an ordered list of what is in the way (open predecessors, empty fields).
- **Dependency**: a predecessor or successor with state, sprint and risk.
- **Activity event**: a dated event of a kind (state, PR, push, vote, CI), with who and a link.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: On each of the four test projects, an item of the sidebar opens in the panel within 1 second with all of story 1's parts and at most 1 request.
- **SC-002**: A state move from the panel shows in Azure DevOps and in the sidebar within 2 seconds, and a move after a change by someone else is refused every time (no overwrite).
- **SC-003**: No type, state or field name of a process appears in the panel's code; the panel's pure parts are tested on recorded data of the four processes.
- **SC-004**: An item whose links, PRs or builds cannot be read shows no warning and no broken part (constitution II), on all four projects.
- **SC-005**: A user can go from opening a story with no branch to a published pull request using only the panel's buttons.

## Assumptions

- The panel is a webview in the editor area; its view code follows design-system.md and the designs approved for this spec.
- 007's create flow takes an item id, its checkout and delete flows a branch; 008's create flow works from the checked-out branch, and its publish and open flows take the PR (research R7). The panel calls them, it does not duplicate them.
- "Open" in 004/FR-012 and 011/FR-008 switches to the panel; See in Azure DevOps stays available.
- Badges come from the team's card settings (API-BOARD-9), so priority, severity or effort show only when the team shows them on its cards; with no card settings readable, only the tags.
- The design-link setting names tool hosts, not anything of a process, so a default of `figma.com` is not a process specific.
- Add task assigns to the user and uses the parent's iteration and area, as the old project did.
- Settings live under `romeo-azdo.details.*`; names are decided in the plan.
