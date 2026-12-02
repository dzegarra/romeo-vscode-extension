# Specs

This folder holds the specs of the extension, written before the code with [Spec Kit](https://github.com/github/spec-kit) (Spec Driven Development). The principles they follow are in the [constitution](../.specify/memory/constitution.md).

## Phase one: the Boards foundation

Phase one is what every later feature needs, and what is the same for any Azure DevOps Boards project, whatever its process: connecting, understanding the process, finding the user's teams and sprints, reading the user's work in those sprints with its hierarchy and links, and doing it with few requests.

| Spec                                                             | What it covers                                                                                              |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [001-connection-and-sign-in](001-connection-and-sign-in/spec.md) | Which organization and project to use, signing in, telling the user what is wrong                           |
| [002-process-model](002-process-model/spec.md)                   | Backlog levels, work item types, states and their categories, fields with a role, all read from the project |
| [003-teams-and-sprints](003-teams-and-sprints/spec.md)           | The user's teams, their areas and sprints, which sprint is current, days left                               |
| [004-my-sprint-work](004-my-sprint-work/spec.md)                 | The user's work items in the current sprints, grouped and nested the way the team's backlog is              |
| [005-work-item-links](005-work-item-links/spec.md)               | Parents and children, predecessors and successors, related items and duplicates                             |
| [006-requests-and-freshness](006-requests-and-freshness/spec.md) | How data is read, batched, cached and kept fresh, and the request budget                                    |

### Implementation order (phase one)

Each spec has `plan.md` and `tasks.md`. Across specs, build in this order (task ids are per spec):

1. **001** Phase 1 (project setup, fixture recorder) and Phase 2 (remote parsing, minimal gateway).
2. **006** Phase 2 (gateway limits, retries, request log, batching): every later request goes through it.
3. **001** Phases 3–5 (connection, sign-in, choose project): the extension can talk to Azure DevOps.
4. **002** (process model) and **003** (teams and sprints), in parallel.
5. **005** (link parsers), then **004** (the sprint list: its pure parts first; its webview after the design is agreed).
6. **006** Phases 3–5 (refresh cycles, throttling banner, usage report).
7. Polish phases of every spec; F5 checks on the test organization; docs/phase-one-validation.md updated.

The first usable version (a sprint list in the sidebar) is reached at the end of step 5.

## Phase two: branches, pull requests, reviews

| Spec                                                               | What it covers                                                                                    |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| [007-branches-for-work-items](007-branches-for-work-items/spec.md) | Branches linked to items, create and check out a branch from an item, clean up merged branches    |
| [008-pull-requests](008-pull-requests/spec.md)                     | My pull requests and what blocks them (policies, votes, conflicts, CI), create, publish, complete |
| [009-reviews](009-reviews/spec.md)                                 | Pull requests waiting for my review, waiting time, review and vote from VS Code                   |
| [010-sidebar](010-sidebar/spec.md)                                 | The sidebar's Now / Work / PRs tabs, sprint strip, "Needs you" queue, track, search and filters   |

### Implementation order (phase two)

The sidebar of 010 frames 007–009, so phase two is built around their **read** parts first (010 plan, "Order of work"):

1. **010 slice A**: design, then the tabs, sprint strip, search, filters and density on 004's data.
2. **Seeding**: repositories, pipelines and pull requests on the test projects (010 research R10). The review scenarios use the second identity of the test organization (open question 22).
3. **007, 008 and 009, read parts only**: 007 stories 1 and 3 and the detection of story 4, 008 story 1, 009 story 1. Each has its own plan, limited to the inputs of [010/contracts/inputs.md](010-sidebar/contracts/inputs.md). The read slices of 007 ([plan](007-branches-for-work-items/plan.md)), 008 ([plan](008-pull-requests/plan.md)) and 009 ([plan](009-reviews/plan.md)) are planned and built.
4. **010 slice B**: design, then the Now queue, the track, "Working on" and the PRs tab.
5. **007, 008 and 009, writes**: create and delete branches, check out, create, publish and complete pull requests, vote.

## Phase three: features to migrate from the old project

Decided 2026-11-16. These come from the old project (located in `vscode-azdo-workitems/`, see its README and the port classes in [docs/design-system.md](../docs/design-system.md)). Each one gets its own spec, plan and tasks, in its own chat. None is specified yet. The old project's design canvas (private to its owner) is at#page-d5ed57b4c88e>: look there for how each feature looked. Take the old component classes (port as-is, generalize, redesign, don't bring over) from design-system.md, and the old README section named below for what the feature did.

| Feature                      | Old README section                                                        | Status                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Work item details panel      | 3. Work Item Details panel                                                | [012](012-work-item-details/spec.md) implemented; the owner's quickstart is pending                                                             |
| Track board                  | 4. Track board                                                            | to specify                                                                                                                                      |
| Sprint timeline              | 5. Sprint timeline                                                        | [014](014-sprint-timeline/spec.md) first slice implemented                                                                                      |
| Whole team                   | 5. Sprint timeline: Whole team; rules TEAM-1..8                           | [015](015-whole-team/spec.md) implemented 2026-11-28; live checks on the test org pending a second identity; shared with Track board            |
| User avatars                 | New (not in the old project)                                              | [016](016-user-avatars/spec.md) specified and planned 2026-11-29; design approved; implemented; the live checks (T027, T028) open               |
| Release planner              | Settings: Release planner                                                 | deferred (owner, 2026-11-30): not part of this migration                                                                                        |
| Status bar and notifications | 7. Status bar & notifications                                             | item: [011](011-status-bar-item/spec.md) implemented and checked by hand; notifications to specify                                              |
| Worktrees                    | General rules: Worktrees                                                  | to specify                                                                                                                                      |
| CI and coverage              | General rules: CI pipelines; Settings: CI & Coverage                      | to specify                                                                                                                                      |
| Main sidebar (port)          | 2. Sidebar; [docs/migration-inventory.md](../docs/migration-inventory.md) | as 017–025 below: 017, 018, 019, 019b, 020 done; the rest to specify (owner, 2026-11-30: the rebuilt sidebar of 010 is weaker than the old one) |

Left out on purpose: "Fun", diagnostics, the skills editor. Team rules were left out too; since 2026-11-30 they come back as opt-in rules (023 below).

Decisions so far (2026-11-16):

- **Dependencies** (old section 6: open-predecessor badge, planning warnings, filter): configurable. By default it shows only inside other features (a Dependencies box in the Details panel, the links in the Release planner). A setting adds the badge and the filter to the sidebar cards.
- **Whole team** (Track board and Sprint timeline): the extension reads the members of each team. The user chooses whose work to see by team (one or more teams, a live list: who joins or leaves the team later follows), or picks the exact people by hand when no team matches. The hand-picked people are stored in the extension's settings.
- **Release planner**: shows and edits plans (Edit plan, moves, date sync), not read-only. The writes are checked on the test organization.
- **Status bar and notifications**: three parts: the status bar item of the current branch, pull request notifications, and the alert when the base branch is broken. The base branch is not hard-coded (the old project used `develop`): the user sets it, and without a setting it is the repository's default branch. The base-branch alert goes with CI and coverage.
- **Worktrees** and **CI and coverage**: both in phase three. The timeline's DEVELOP lane comes with CI and coverage.

### Implementation order (phase three)

One spec at a time, in this order:

1. **Status bar item** of the current branch (builds on 007 story 3).
2. **Work item details panel**: the other features open it. _Implemented (012, 2026-11-27); the owner's quickstart is pending._
3. **Worktrees**: adds Open and Remove worktree to the panel's Checkout.
4. **Track board**, the user's own work and reviews only.
5. **Sprint timeline**, first slice: the user's items in the current sprint, state bars and PR phases (014). _Started before 3 and 4 (owner, 2026-11-27): it does not depend on them. Implemented 2026-11-28._
6. **Whole team**, shared by the board and the timeline, with days off ([015](015-whole-team/spec.md)), then the rest of the timeline's slice 2 (past sprints as they were, whole team and days off, Reviewed by you, their view options). _Implemented 2026-11-28 (015); live checks on the test org pending a second identity._
7. **CI and coverage**, with the base-branch alert and the timeline's DEVELOP lane.
8. **Pull request notifications**.
9. **Release planner**, with its edits.

### Migration plan (2026-11-30)

Decided with the owner on 2026-11-30, under the **port-first** rule ([design-system.md](../docs/design-system.md#old-project-port-source)): each spec ports the old project's components and logic and generalizes only what constitution I needs. It replaces steps 3, 4, 7, 8 and 9 of the order above. One spec at a time, in this order. The numbers are the expected ones: `/speckit-specify` gives the next free number. The gaps each spec closes are in [docs/migration-inventory.md](../docs/migration-inventory.md).

| #    | Spec                                              | Ports (old project)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Needs         |
| ---- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| –    | Choose teams in the sidebar                       | No spec: a `view/title` entry for `romeo-azdo.chooseTeams`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | –             |
| 017  | Context menus and actions                         | `shared/contextMenu.ts`, `actions/` (catalogue, assign choices, link choices, dependency link, ID and title), `commands/contextMenu.ts` and the commands it calls that are missing here (change state, assign to, add task, link to a PR or work item, link a branch, add predecessor or successor, copy ID and title, pull latest, rebase over the base branch, open the last CI run). One menu model for the sidebar, the Details panel and the timeline; branch and task targets.                                                                                                                                                                                                                                                                                                                                                                                                                     | –             |
| 018  | Cards                                             | WorkCard, WorkItemCard (TasksBar, TasksLine), PullRequestCard, cardParts, cardModels, cardActions, the Track (MiniTrack, TrackSteps, TrackBars, TrackStrip: stations about branch, PR, CI and review; Done from the state category), Popover hover cards, badges (ZzBadge, MetaBadge, TeamBadge, StateButton). They replace the rebuilt cards wherever they are shown.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 017           |
| 019  | Sidebar: Work and Now tabs                        | WorkTab, NowTab, Filters, SidebarCards, Fold, Banners; sort by state, filters, search, the working-on rules, expand or collapse every task list.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 018           |
| 019b | PR data freshness                                 | `pullRequests/pullRequestRefresh.ts`: the keyed freshness (`CachedPart`, `isFresh`, `policyKey`) for policies, links and CI, shared by 020, 022 and 026. Also the PR source branch for the here mark on PR cards (deferred from 018, no extra request), and the CI runs already read for the sidebar so "Open last CI run" shows there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 018           |
| 020  | Sidebar: PRs tab                                  | PrPanels: my PRs (reviewers and votes, Next from the policies, sent back, commits behind with Restart merge, Retarget, completed period with the mini timeline), reviews (review clock in working time, required first, **only where I am a required reviewer**, reviewed period, notes: your approval completes it, your open comments, the acceptance criteria to verify), a layout per box.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 018           |
| 021  | Sidebar polish (owner's list, 2026-12-03)         | General: the old palette and fonts. Tabs: underline from edge to edge with the old sliding animation. Group labels and iteration names in capitals; SprintStrip removed (the sprint group headers say the same). RefBadge: an optional type abbreviation (PBI, PR); less gap between badges. PR cards (old PullRequestCard): repository name, files changed, open time in a tooltip, the CI failure cause, tests and coverage (moved here from CI and coverage), the old review-clock colour rules, time left in the header's first row, the old compact layout, a smaller "behind" notice (its explanation in a tooltip); the "Require a merge strategy" policy no longer sets the status (rejected until completion). Work item cards: MiniTrack segment dates in tooltips; a branch icon on task rows (name in a tooltip, animated when current, worktree icon from `git worktree list`); duplicates. | 018–020       |
| 022  | Sprint timeline polish (owner's list, 2026-12-03) | Rows: two-line first column (WI and PR RefBadges with type, SprintChip, state; title); the old review rows; "Waiting for review" and "Reviewed by you" groups; "In progress" renamed "Planned"; the old "Display your PRs to review" option; time left, overdue or merged instead of Checkout; Mine/Whole team first on the right; the old highlight on footer ID clicks. Header: an option to merge sprints with the same dates (names combined, e.g. "Sprint 3 (Team 1, Team 2)", full names in a tooltip); an iteration picker for 100+ iterations and 22 selected. Whole team: Now line over the people's headers; their teams (from their work items); the OFF label goes under the first column.                                                                                                                                                                                                   | 014, 015, 021 |
| 023  | Parallel sprints                                  | SprintSwitch, SprintTeams; a `[UI:new]` sprint header that shows time progress (the strip's days) and state progress for each running sprint. No single strip: 021 removed it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 019           |
| 024  | CI and coverage                                   | The CI run progress (failure cause, tests and coverage on the card are in 021); DevelopStatus, DevelopRun\*, RunTimesChart, MergeBadges: the base branch from a setting, else the repository's default branch; the base-branch alert; the timeline lane.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 018, 019      |
| 025  | Team rules (opt-in)                               | `rules/alerts.ts`, `rules/alertFixes.ts`, the alerts banner, the PR warnings (title pattern, minimum required reviewers, maximum files, maximum open days, build notes, auto-complete checks). Every rule off by default, its values in settings; rules tied to one process (PBI and Bug states, Integrated in Build) stay out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 019, 020      |
| 026  | Worktrees                                         | `worktrees/`, Open and Remove worktree in the menus and the Details panel's Checkout.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 017           |
| 027  | Track board                                       | The board view (BoardBody, BoardHeader, Drawer, SidePanel) on the ported cards and 015's whole team.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 018, 015      |
| 028  | Notifications and PR status bar                   | Pull request and review notifications (added as reviewer, due soon, overdue, replies, daily digest); the status bar items "N need you" and "N to review".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 020           |

Kept as built: the Details panel (012) and the timeline (014, 015). They take the ported cards and menus where they show them.

Deferred: the Release planner.

## Design

Every view is a webview, designed before its code (constitution VIII). The open reference is **Storybook** (`npm run storybook`): every component in every state, built from the `<Name>.stories.tsx` next to it; a contributor designs a change there. The owner also keeps two private Claude artifacts, built from the same stories and components:

- **Design system "Boards UI"**: tokens (colours mapped to VS Code theme variables, spacing, type, icons) and the phase-one components with their behaviour: <https://claude.ai/artifact/P5bjAEWMJHGj9TurJDdphC> (private to its owner).
- **Design canvas "Sprint sidebar"**: the sidebar at 260, 300 and 340 px with Agile, Scrum and inherited-process data, every view state, every component state, status sections and motion: <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL> (private to its owner).

**Status of 010**: built, polish phase included (2026-11-15).

**Status**: the phase-one sidebar design was agreed on 2026-11-15 (canvas version 7, Boards UI version 4). The webview tasks of 004 (T012–T016, T026) and 001 can start from it.

## Supporting documents

- [docs/azure-devops-api.md](../docs/azure-devops-api.md): the verified API facts the specs cite (`API-…` ids).
- [docs/process-matrix.md](../docs/process-matrix.md): the four system processes side by side.
- [docs/architecture.md](../docs/architecture.md): the technical choices shared by every plan.
- [docs/boards/](../docs/boards/README.md): the Azure Boards knowledge base (concepts, processes, boards, sprints, WIQL, REST API, open questions).
- [docs/phase-one-validation.md](../docs/phase-one-validation.md): every requirement checked against the four test projects.

## Workflow

Install the [Specify CLI](https://github.github.com/spec-kit/); the project is already initialized (`.specify/`, and the Claude Code skills in `.claude/skills/`; another agent: `specify integration`). A feature goes through the Spec Kit commands, in order:

| Step | Command                           | Writes                                                                                      |
| ---- | --------------------------------- | ------------------------------------------------------------------------------------------- |
| 1    | `/speckit-specify <what and why>` | `specs/NNN-name/spec.md` and `checklists/requirements.md` (the number is the next free one) |
| 2    | `/speckit-clarify`                | answers to the `[NEEDS CLARIFICATION]` markers, in the spec                                 |
| 3    | `/speckit-plan <technical notes>` | `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`                    |
| 4    | `/speckit-checklist` (optional)   | a checklist of the requirements' quality                                                    |
| 5    | `/speckit-tasks`                  | `tasks.md`, by user story                                                                   |
| 6    | `/speckit-analyze`                | a consistency report of spec, plan and tasks against the constitution (changes nothing)     |
| 7    | `/speckit-implement`              | the code, task by task                                                                      |

The project's own rules for specs and plans (process-agnostic wording, ids, API facts cited by id, request budget, components and stories) are in the templates of `.specify/templates/overrides/`, which Spec Kit uses instead of its defaults. The design of a feature that shows something comes before step 7 (constitution VIII). Specs 001–009 were written before the project used the CLI: they follow the same layout, and a later plan for 007–009 goes through steps 3 to 7.

## Conventions

- One folder per feature, `NNN-short-name/` with `spec.md`, then `plan.md` and its companions, then `tasks.md`, each once the step before is agreed.
- Requirement ids are stable inside a spec (`FR-001`, `SC-001`) and cited from elsewhere with the spec number: `002/FR-004`. An id is never reused for something else; a dropped requirement keeps its id with "Withdrawn".
- `[NEEDS CLARIFICATION: …]` marks a decision that is still open. A spec with such a marker is not ready for planning on that point (`/speckit-clarify`).
- A spec says **what** and **why**. Endpoints and payloads are in `docs/azure-devops-api.md` and are cited by id, so a corrected fact is fixed in one place.

## Glossary

- **Organization / project / team**: as in Azure DevOps. A project has one process; a team owns areas and selects sprints.
- **Process**: the template of a project (Basic, Agile, Scrum, CMMI, or an inherited one) that defines types, states and backlog levels.
- **Backlog level**: a rank in the hierarchy, from the top portfolio level (for example Epics) to the task level. Every level has a **category id** that never changes (`Microsoft.RequirementCategory`…) and a name that can.
- **Requirement level**: the level the team plans sprints with (Issues, User Stories, Product Backlog Items, Requirements, or a custom one).
- **State category**: `Proposed`, `InProgress`, `Resolved`, `Completed` or `Removed`, the process-independent meaning of a state of a type.
- **Iteration**: any node of the project's iteration tree, including grouping nodes such as a release, and the root.
- **Sprint**: an iteration a team selected, with or without dates. Every sprint is an iteration, but not every iteration is a sprint, and selection is per team. The word holds for every process: Azure Boards calls this hub Sprints in all of them. Only the default node names differ ("Sprint 1" in Basic and Scrum, "Iteration 1" in Agile and CMMI). The views show the iteration's own name and never make up a "Sprint" label. **Current sprint**: the one Azure DevOps says is current for the team.
- **My work**: work items assigned to the signed-in user.
