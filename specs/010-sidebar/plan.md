# Implementation Plan: The sidebar: Now, Work and PRs

**Branch**: `010-sidebar` | **Date**: 2026-11-15 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/010-sidebar/spec.md`

## Summary

The sidebar becomes three tabs (Now, Work, PRs) under a sprint strip. The Work tab is 004's list with search, filters and two densities. The Now tab is a "Needs you" queue (review, unblock, finish, ship, clean) and the items being worked on, each card with a six-station track. The PRs tab is the sections of 009 and 008. 010 adds no data and no request of its own. Three new pure modules take plain inputs from 004 and the read parts of 007–009 ([contracts/inputs.md](contracts/inputs.md)): the queue, the track and the filters. Their output goes into the sidebar's view model ([contracts/view-model.md](contracts/view-model.md)).

The work comes in two slices, so the sidebar improves before 007–009 are built (research R1):

- **Slice A**: stories 1 and 4 on 004's data.
- **Slice B**: stories 2, 3 and 6, after the read slices of 007–009.

Design comes before each slice's page code (constitution VIII, research R11). The seeding of pull requests and builds on the test organization comes before slice B's acceptance (research R10).

## Technical Context

**Language/Version**: TypeScript 7 (strict); extension host on the Node of VS Code 1.95 (Node 20)

**Primary Dependencies**: VS Code API 1.95, including the git extension API (`vscode.git`, version 1); webviews in React 18 with CSS Modules, Motion, lucide-react. No new runtime dependency: the tabs are our own component (research R6).

**Storage**: webview state for the tab, density, unfolded cards and search; `globalState` for the filter choices per organization and project (research R7). Nothing on disk.

**Testing**: Vitest 5:

- **unit**: `src/core/sidebar/*` on the recorded process and work item fixtures of the five projects, plus hand-built inputs in the contract shape for pull requests until they are recorded.
- **stories**: every new component state.
- **browser**: the page's tabs, keys, filters and reveal.

**Target Platform**: VS Code 1.95+ desktop, Azure DevOps Services

**Project Type**: VS Code extension (extension host + webviews)

**Performance Goals**: 0 requests of its own. An idle sidebar costs 3 requests per cycle (my work, my pull requests, reviews), about 90 per hour at the default 120 s, and nothing while hidden. A tab switch costs 0 (research R9, SC-002). The queue, the tracks and the filters are built in under 20 ms for 200 cards, measured in the unit tests.

**Constraints**: strict webview CSP; every request through `src/azdo/gateway.ts`; `src/core` imports neither `vscode` nor `src/azdo`; process-agnostic, with no type, state or field names of one process (constitution I, 002/FR-010 scan); unknown means silent (constitution II).

**Scale/Scope**: up to 200 work items (004/SC-002), 100 active pull requests of mine, 100 reviews, 10 followed teams, 5 worktrees.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes._

| Principle                                    | How the plan meets it                                                                                                                                                                                                                                      | Status                      |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| I. Any process, no configuration             | The queue, track and filters use only state categories, the per-type state order (API-PROC-9), backlog levels and links. Filter values come from what the list contains. The team-rule checks are left out. 002/FR-010's name scan covers the new modules. | Pass                        |
| II. Unknown means silent                     | Every input carries `known` / `unknown` / `failed` (contracts/inputs.md). The queue drops verbs whose source failed, counts are hidden rather than 0, and Finished stays silent when children, pull requests or the state order are unknown (FR-005).      | Pass                        |
| III. Read first, write on purpose            | 010 writes nothing. The writes of 007–009 arrive later, with their own confirmations.                                                                                                                                                                      | Pass                        |
| IV. A small request budget                   | 0 requests of its own; 3 per idle cycle from the specs it builds on; nothing while hidden (research R9).                                                                                                                                                   | Pass                        |
| V. Verified facts only                       | It cites API-PROC-9, API-DEV-1, API-PR-3, API-PR-6, API-BLD-1 and API-BLD-2. Two facts are not verified yet and are marked so: the linked pull requests of others (V2) and the worktree list (V3). The scenarios are seeded on the five projects (R10).    | Pass, with checks V2 and V3 |
| VI. Pure logic, tested on the four processes | `core/sidebar/` is pure and tested with the fixtures of the four system processes and the inherited one.                                                                                                                                                   | Pass                        |
| VII. Secrets stay secret                     | The seed script reads the PATs from `.env` into its own environment, never prints them, and never commits them. The extension reads no PAT from `.env`.                                                                                                    | Pass                        |
| VIII. Specs first, design first              | The spec is agreed, and the design phase comes before each slice's page code (research R11).                                                                                                                                                               | Pass                        |

## Checks to run during the build

These are the points the plan marks as not verified yet. Each check updates research.md and, for an API fact, docs/azure-devops-api.md.

- **V1**: the process model keeps each type's states in the order of API-PROC-9. Assert the first `InProgress` state of every requirement and bug type on the five fixtures. Expected: Basic Doing, Agile Active, Scrum Committed, CMMI Active, Custom Active.
- **V2**: one list of the project's active pull requests is enough to read the status of pull requests linked to my items that I did not create. Checked during seeding, and recorded as API-PR-7 (for 008's plan).
- **V3**: whether the git extension API of a current VS Code lists worktrees. If not, `git worktree list --porcelain` with the git extension's binary (research R5).
- **V4**: whether a `WebviewView`'s state survives a window reload. Checked on F5, together with 004 T016 (research R7).

## Order of work

The phases are numbered across specs. Steps marked **(007)**, **(008)** or **(009)** are planned by those specs' own `/speckit-plan`, limited to what [contracts/inputs.md](contracts/inputs.md) asks for.

| Step | What                                                                                                                                                                                                         | Depends on | Unblocks              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | --------------------- |
| 1    | **Design, slice A**: SidebarTabs, SprintStrip, FilterPanel, SearchBox, FilterChip, DensityToggle, WorkItemCard `density`; Work tab screens. Owner approves, artifacts republished together.                  | spec       | 3                     |
| 2    | **Slice A core**: `core/sidebar/strip.ts`, `filters.ts`, `tabs.ts` (counts), with V1; the sidebar view model, which extends 004's.                                                                           | 004 core   | 3                     |
| 3    | **Slice A page**: tabs (Now and PRs not drawn until step 8), strip, search, filters, density, reveal; `globalState` filters; browser tests; V4.                                                              | 1, 2       | first release         |
| 4    | **Seeding, part 1** (owner only): repositories, pipelines, policies, and the pull requests without a second identity (research R10); V2; fixtures recorded.                                                  | none       | 6, 8                  |
| 5    | **Seeding, part 2**: review, vote, ship and auto-complete scenarios, with the second identity (open question 22, answered).                                                                                  | 4          | 8 (review parts)      |
| 6    | **Read slices**: **(007)** stories 1 and 3 and the detection of story 4, with V3; **(008)** story 1, including linked pull requests (V2); **(009)** story 1. Each produces its input of contracts/inputs.md. | 4          | 8                     |
| 7    | **Design, slice B**: NeedsYouQueue, CleanRow, Track, PullRequestCard, WorkItemCard `track` and working-on icon; Now and PRs screens with Agile, Scrum and Custom data.                                       | 1          | 8                     |
| 8    | **Slice B**: `core/sidebar/track.ts`, `queue.ts`, `workingOn.ts`; Now and PRs tabs; story 6 on all five fixtures; SC-001 on the test org.                                                                    | 5, 6, 7    | the writes of 007–009 |
| 9    | **Writes (007, 008, 009)**: create branch, checkout, delete, create, publish and complete a pull request, vote. They attach to the cards' context menu.                                                      | 8          | none                  |

specs/README.md gets this order as "Implementation order (phase two)".

## Project Structure

### Documentation (this feature)

```text
specs/010-sidebar/
├── plan.md              # this file
├── research.md          # R1–R11: decisions and what is not verified yet
├── data-model.md        # SidebarState, SprintStrip, NeedsYouEntry, Track, FilterSet
├── quickstart.md        # how to check each story on the test organization
├── contracts/
│   ├── inputs.md        # what 010 consumes from 004 and 007–009
│   └── view-model.md    # the view model and the messages of the page
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks, not written yet
```

### Source Code (repository root)

```text
src/
├── core/sidebar/                 # NEW, pure, each with *.test.ts on the five fixtures
│   ├── inputs.ts                 # the input types of contracts/inputs.md (Known<T>)
│   ├── strip.ts                  # the sprint of the strip, its days and teams (story 1)
│   ├── tabs.ts                   # the tab counts, unknown parts left out (FR-003)
│   ├── filters.ts                # search, the values present, hidden counts, pass-through (story 4)
│   ├── track.ts                  # the six stations, the station to look at, caption (story 3, FR-006)
│   ├── finish.ts                 # first InProgress state, the finish condition (FR-005, R3)
│   ├── queue.ts                  # the Now queue: verbs, order, deduplication (story 2, FR-004)
│   ├── workingOn.ts              # the items of this window's and other worktrees' branches (FR-007)
│   └── viewModel.ts              # the sidebar view model: tabs, strip, the three tabs' contents
├── core/process/processModel.ts  # CHANGED only if V1 shows the state order is not kept
├── store/sidebarStore.ts         # NEW: gathers the inputs from the stores, filter choices in globalState
├── vscode/gitState.ts            # NEW: the branches of this window and the other worktrees (R5)
├── views/myWorkView.ts           # CHANGED: posts the sidebar view model, handles the new messages
├── commands/sidebar.ts           # NEW: romeo-azdo.sidebar.revealWorkItem
└── webview/
    ├── protocol.ts               # CHANGED: SidebarViewModel, reveal, setFilters, unfold messages
    ├── components/
    │   ├── SidebarTabs/  SprintStrip/  FilterPanel/  SearchBox/  FilterChip/  DensityToggle/   # slice A
    │   ├── NeedsYouQueue/  CleanRow/  Track/  PullRequestCard/                                 # slice B
    │   └── WorkItemCard/         # CHANGED: density, track, working-on icon
    └── myWork/                   # CHANGED: the page draws the tabs; one file per tab
        ├── App.tsx  NowTab.tsx  WorkTab.tsx  PrsTab.tsx
design/
├── data.ts                       # CHANGED: sidebar screens with Agile, Scrum and Custom data
├── canvas.ts                     # CHANGED: the three tabs at 260, 300 and 340 px
└── previewMeta.ts                # CHANGED: one line per new component
scripts/seed-pull-requests.mjs    # NEW: test-org seeding (R10), run by hand
test/fixtures/<project>/pullRequests/   # NEW: recorded and anonymised after seeding
```

**Structure Decision**: one new pure area, `core/sidebar/`, because the queue and the track combine 004, 007, 008 and 009 and belong to none of them. The view stays `romeo-azdo.myWork` (no new view id), so users keep their layout. The page splits into one file per tab to stay small. The worktree reader is a thin `vscode/` adapter, since it runs git, and it hands plain branch names to `core/sidebar/workingOn.ts`.

**Design**: the components and their states are in research R11, in two parts: slice A in step 1, slice B in step 7. Screens: the three tabs at 260, 300 and 340 px with Agile, Scrum and inherited-process data, dark and light, including the empty Now tab and a failed source. Each part is approved by the owner and both artifacts are republished together before its page code.

## Settings

None new. The poll interval is 006's. Filter choices are not settings: they are personal state per project (research R7).

## Complexity Tracking

No violations to justify.
