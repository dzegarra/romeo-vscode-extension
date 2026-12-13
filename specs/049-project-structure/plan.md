# Implementation Plan: Project structure panel

**Branch**: `049-project-structure` | **Date**: 2026-12-13 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/049-project-structure/spec.md`

## Summary

A read-only editor panel, "Teams, areas and iterations", built like the Glossary panel (030): one reused tab, a store that reads the project's iteration and area trees and, per team, its settings, areas and sprints, and a page with two tabs that draw the same matrix component (tree rows × team columns). The marks and hints are computed by pure functions in `src/core/structure/`, tested with recorded answers of the four test projects. No new endpoint: all reads exist and are verified (API-TEAM-4, -6, -7, -20, -22).

## Technical Context

Shared stack: docs/architecture.md. This feature adds nothing to it.

**Performance Goals**: first open 2 + 3 × teams requests (FR-015), at most 4 team reads at a time; 0 on reopen within the metadata time (`DAY_MS` of processStore, 006); Refresh bypasses the cache. No polling.

**Scale/Scope**: up to ~30 teams, trees of a few hundred nodes and up to 10 levels (`$depth: 10` of the existing endpoints). Rows are few enough to draw without virtualization; columns scroll.

## Constitution Check

- I Any process: only area and iteration paths, team settings and `System.AreaPath` as the team field (API-TEAM-6); no type or state names. ✔
- II Unknown means silent: a failed team shows "Couldn't read" and suppresses every all-team hint of that tab (FR-010, FR-011); a team field other than the area path shows no Areas hints. ✔
- III Read first: the panel never writes (FR-016). ✔
- IV Budget: counted in FR-015, cached with the metadata time, reads only while visible. ✔
- V Verified facts: every read is in docs/azure-devops-api.md. The web addresses of FR-014 are checked in the first task and written there as a fact (API-WEB-…) before the links are built. ✔
- VI Pure logic: path matching, marks and hints in `src/core/structure/`, tested on the four projects' fixtures. ✔
- IX UI: every row of the UI table below is a new design with a blocking canvas task; tokens only. ✔

## Project Structure

```text
specs/049-project-structure/
├── spec.md
├── plan.md
└── tasks.md

src/
├── core/structure/
│   ├── model.ts            # StructureModel, TeamColumn, TreeRow, Mark, Hint (Data)
│   ├── paths.ts            # one path key for both formats (API-TEAM-8, -22)
│   ├── iterations.ts       # iteration rows + marks + "No team" hint + past filter (FR-003–005, FR-009)
│   ├── areas.ts            # area rows + owned/inherited/default marks + "No team"/"Shared" (FR-006, FR-009)
│   └── teams.ts            # team order (yours first), "Not set up", "Couldn't read" (FR-002, FR-009, FR-010)
├── store/structureStore.ts # reads, QueryCache with DAY_MS, ≤4 team reads at a time, refresh
├── commands/structure.ts   # romeo-azdo.structure.open
├── views/structurePanel.ts, structurePanelHost.ts   # copies of the glossary panel pair
└── webview/
    ├── structureProtocol.ts (+ .test.ts)
    ├── structure/          # the page: toolbar, tabs, legend, the two tabs
    └── components/
        ├── StructureMatrix/   # fixed tree column, team header row, mark cells, horizontal scroll
        └── StructureMark/     # one mark glyph per kind, with its accessible name
```

**Structure Decision**: same split as the Glossary (030): logic in `core`, reads and caching in `store`, a `vscode`-free panel class plus a thin host in `views`, the page under `webview/structure`. The matrix is one component used by both tabs; only its rows and marks differ.

**UI**

| Component / screen                                                       | Path       | Reference                                  | States                                                                                   |
| ------------------------------------------------------------------------ | ---------- | ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Structure page (toolbar, tabs, legend, toggles)                          | new design | canvas board "Project structure" (to draw) | loading, no project, no teams, Refresh in progress                                       |
| StructureMatrix (tree column, team headers, cells, fold)                 | new design | same board                                 | one team, 20+ teams (scroll), long names, folded, deep tree, team unreadable, not set up |
| StructureMark (selected, current, backlog, default, owned ×2, inherited) | new design | same board                                 | each mark alone and combined in one cell                                                 |
| Hint label ("No team", "Shared by N teams", "Not set up")                | variant    | `Badge`                                    | —                                                                                        |
| Tabs                                                                     | reuse      | `SidebarTabs`                              | —                                                                                        |

Panel width 600 px (memory: panels other than the sidebar are ≥ 600 px); dark and light.

## Decisions

- **Panel pattern**: copy the Glossary pair (`glossaryPanel.ts` + host, `glossaryProtocol.ts`): the page sends `ready` on each creation, the host answers with the model; rejected a new pattern because 030's is tested and handles hidden-page disposal.
- **Data source per piece**: teams through `projectTeams` (teamStore's cached list); iteration tree with `iterationTree` and area tree with `areaTree` (already used by plannerStore; the structure store keeps its own `QueryCache` with `DAY_MS`, as the Glossary does); per team `teamSettings`, `teamFieldValues`, `teamIterations`. Rejected sharing plannerStore's cache: it is keyed to planner teams and refresh cycle.
- **Path matching**: one key per node built from the names (as `areaItemPaths` does), never from the node's `path`, so `\P\Iteration\R1\S1` and `P\R1\S1` meet (API-TEAM-8, -22). Sprints of a team are matched by node `identifier` first (API-TEAM-7 `id` is the node GUID), by path key as a fallback.
- **Current sprint**: the server's `timeFrame: "current"` (API-TEAM-7/-11), not computed from today; with overlapping sprints (API-TEAM-12) every sprint the server marks current gets the mark.
- **Inheritance**: an area is owned by a team if the team lists it, or lists an ancestor with `includeChildren`. "Shared" counts teams by this rule. A team listing both a parent (with children) and a child counts once.
- **Backlog iteration not set**: `backlogIteration.id` all zeros = not set (API-TEAM-3); no row gets the mark.
- **Default iteration macro**: `defaultIterationMacro` present → no row mark, header tooltip text (spec US1 #5).
- **Past filter**: today's date part vs `finishDate` date part (API-TEAM-9); a node without dates is never "past".
- **Matrix**: built here; baby-ui has no tree table (searched 2026-12-13), the implement brief re-checks shadcn and spectrum-ui first. A CSS grid with a sticky first column and sticky header row; rejected a `<table>` with nested rows because folding and sticky cells are simpler in a grid with `role="treegrid"`.
- **Names (FR-018)**: no `text-transform` on tree rows, unlike the sidebar's uppercase iteration names.
- **Tabs**: `SidebarTabs` (approved, in use); baby-ui `tabs` only if SidebarTabs cannot fit the panel toolbar.
- **Links (FR-014)**: the settings page addresses are checked on the test organization in the first task of US4 and recorded in docs/azure-devops-api.md; opened with `vscode.env.openExternal`.
- **Project switch / sign-out**: the store listens to the connection like glossaryStore and reloads; signed out shows the no-project state.

## Data

```ts
type MarkKind =
  | "selected"
  | "current"
  | "backlog"
  | "default"
  | "ownsWithChildren"
  | "ownsOnly"
  | "inherited";
type Hint = { kind: "noTeam" } | { kind: "shared"; teams: number };

interface TeamColumn {
  id: string;
  name: string;
  yours: boolean;
  status: "ok" | "notSetUp" | "unreadable";
  reason?: string;
  backlogIteration?: string;
  defaultIteration?: string;
  defaultMacro?: string;
  defaultArea?: string;
}
interface TreeRow {
  key: string;
  name: string;
  depth: number;
  hasChildren: boolean;
  start?: string;
  finish?: string;
  past?: boolean; // iterations only
  marks: Record<string /* team id */, MarkKind[]>;
  hint?: Hint;
}
interface StructureModel {
  project: string;
  teams: TeamColumn[];
  iterations: {
    state: "loading" | "ready" | "error";
    rows: TreeRow[];
    unknownSprints: Record<string, string[]>;
  };
  areas: { state: "loading" | "ready" | "error"; rows: TreeRow[]; teamFieldIsArea: boolean };
}
```

## Messages

- Command `romeo-azdo.structure.open`, "Show teams, areas and iterations", Romeo category; in the sidebar's `…` menu (`2_settings`, next to the Glossary).
- Page → host: `ready`, `refresh`, `openLink { target: "projectIterations" | "projectAreas" | "teamIterations" | "teamAreas"; teamId? }`.
- Host → page: `model { model: StructureModel }`, `refreshing { on: boolean }`.
- Setting `romeo-azdo.structure.teamColours` (boolean, default true, FR-018); the host sends it with the model and resends on change.
- Fold state, tab, "Show past" and "Only rows with a hint" live in the page's webview state (not settings).

## Checks

1. Scrum test project: open the panel; each team column matches its Iterations and Areas settings pages (SC-002).
2. Repeat on Basic, Agile and CMMI; and on the Custom project for nested areas with inherited marks.
3. A team created through the API shows "Not set up"; an area with no team shows "No team"; "Only rows with a hint" leaves only those rows.
4. Request log: first open = 2 + 3 × teams (+1 if the team list was cold); close and reopen = 0; Refresh = full count again.
5. Each link opens the right Azure DevOps page; select a sprint there, Refresh, the mark appears.
6. With one team's reads failing (a fixture, or a team removed while the panel is open, then Refresh): "Couldn't read" on it and no all-team hints on that tab.
