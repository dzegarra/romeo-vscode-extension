import type { StructureModel, TeamColumn, TreeRow } from "../../core/structure/model.ts";

// A small project for the stories and the browser test: two releases of sprints, a platform
// cadence, five teams (one not set up).

const team = (id: string, name: string, extra: Partial<TeamColumn> = {}): TeamColumn => ({
  id,
  name,
  yours: false,
  status: "ok",
  ...extra,
});
export const TEAMS: TeamColumn[] = [
  team("t0", "Checkout", { yours: true, backlogIteration: "P\\Release 2026.4" }),
  team("t1", "Mobile", { yours: true, backlogIteration: "P\\Release 2026.4" }),
  team("t2", "Data", { status: "notSetUp" }),
  team("t3", "Platform"),
  team("t4", "Support tools"),
];

const row = (
  key: string,
  name: string,
  depth: number,
  marks: TreeRow["marks"] = {},
  extra: Partial<TreeRow> = {},
): TreeRow => ({ key, name, depth, hasChildren: false, marks, ...extra });

export const ITERATIONS: TreeRow[] = [
  row(
    "R4",
    "Release 2026.4",
    0,
    { t0: ["backlog", "default"], t1: ["backlog"] },
    { hasChildren: true },
  ),
  row(
    "R4/19",
    "Sprint 19",
    1,
    { t0: ["selected"], t1: ["selected"] },
    { past: true, start: "2026-11-02", finish: "2026-11-13" },
  ),
  row(
    "R4/21",
    "Sprint 21",
    1,
    { t0: ["selected", "current"], t1: ["selected", "current"], t4: ["selected", "current"] },
    { past: true, start: "2026-11-30", finish: "2026-12-11" },
  ),
  row(
    "R4/22",
    "Sprint 22",
    1,
    { t0: ["selected"], t1: ["selected"], t4: ["selected"] },
    { start: "2026-12-14", finish: "2026-12-25" },
  ),
  row("R5", "Release 2027.1", 0, { t3: ["backlog"], t4: ["backlog"] }, { hasChildren: true }),
  row(
    "R5/24",
    "Sprint 24",
    1,
    { t0: ["selected"], t1: ["selected"], t4: ["selected"] },
    { start: "2027-01-11", finish: "2027-01-22" },
  ),
  row(
    "R5/26",
    "Sprint 26",
    1,
    {},
    { start: "2027-02-08", finish: "2027-02-19", hint: { kind: "noTeam" } },
  ),
];

export const AREAS: TreeRow[] = [
  row("P", "Project", 0, { t4: ["default"] }, { hasChildren: true }),
  row("P/Web", "Web", 1, { t0: ["ownsWithChildren", "default"] }, { hasChildren: true }),
  row(
    "P/Web/Admin",
    "Admin",
    2,
    { t0: ["inherited"], t3: ["ownsOnly"] },
    { hint: { kind: "shared", teams: 2 } },
  ),
  row("P/Web/Shop", "Storefront", 2, { t0: ["inherited"] }),
  row("P/Legacy", "Legacy", 1, {}, { hint: { kind: "noTeam" } }),
];

/** The team field is not the area path: the rows keep their names and hints, without marks. */
export const AREAS_NO_OWNERSHIP: TreeRow[] = AREAS.map(({ hint: _hint, ...r }) => ({
  ...r,
  marks: {},
}));

export const MODEL: StructureModel = {
  project: "My Project",
  teams: TEAMS,
  iterations: { state: "ready", rows: ITERATIONS, unknownSprints: {} },
  areas: { state: "ready", rows: AREAS, teamFieldIsArea: true },
};
