import type { Meta, StoryObj } from "@storybook/react-vite";
import type { MarkKind, TeamColumn, TreeRow } from "../../../core/structure/model.ts";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { StructureMatrix } from "./StructureMatrix.tsx";
import { TeamLinksMenu } from "./TeamLinksMenu.tsx";

const meta = {
  title: "Layout/StructureMatrix",
  component: StructureMatrix,
  args: { rows: [], teams: [], corner: "Iteration", mode: "iterations" },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", padding: 8 },
  },
  // The panel is at least 600 px wide.
  decorators: [width(600)],
} satisfies Meta<typeof StructureMatrix>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Sprint n of the ManyTeams story: two weeks each, `day` days after its start. */
const sprintDate = (n: number, day: number) =>
  new Date(Date.UTC(2027, 0, 11 + n * 14 + day)).toISOString().slice(0, 10);
const team = (id: string, name: string, extra: Partial<TeamColumn> = {}): TeamColumn => ({
  id,
  name,
  yours: false,
  status: "ok",
  ...extra,
});
const row = (
  key: string,
  name: string,
  depth: number,
  marks: Record<string, MarkKind[]> = {},
  extra: Partial<TreeRow> = {},
): TreeRow => ({ key, name, depth, hasChildren: false, marks, ...extra });

const CHECKOUT = team("t0", "Checkout", {
  yours: true,
  backlogIteration: "Project\\Release 2026.4",
  defaultIteration: "Project\\Release 2026.4",
  defaultArea: "Project\\Web",
});
const MOBILE = team("t1", "Mobile", {
  yours: true,
  status: "notSetUp",
  backlogIteration: "Project\\Release 2026.4",
  defaultMacro: "@currentIteration",
});
const ONBOARDING = team("t5", "Customer Experience and Onboarding", {
  backlogIteration: "Project\\Release 2026.4",
  defaultIteration: "Project\\Release 2026.4",
  defaultArea: "Project\\Onboarding",
});
const DATA = team("t2", "Data", {
  status: "unreadable",
  reason: "Azure DevOps answered 403 (no access to the team)",
});
const PLATFORM = team("t3", "Platform", { backlogIteration: "Project\\Release 2027.1" });
const TEAMS = [CHECKOUT, MOBILE, ONBOARDING, DATA, PLATFORM];

const ITERATIONS: TreeRow[] = [
  row(
    "r1",
    "Release 2026.4",
    0,
    { t0: ["backlog", "default"], t1: ["backlog"], t5: ["backlog"] },
    { hasChildren: true },
  ),
  row(
    "r1s21",
    "Sprint 21",
    1,
    { t0: ["selected", "current"], t5: ["selected", "current"] },
    { start: "2026-11-30", finish: "2026-12-11", past: true },
  ),
  row(
    "r1s22",
    "Sprint 22",
    1,
    { t0: ["selected"], t5: ["selected"] },
    { start: "2026-12-14", finish: "2026-12-25" },
  ),
  row(
    "r1s23",
    "Sprint 23",
    1,
    { t0: ["selected"], t5: ["selected"] },
    { start: "2026-12-28", finish: "2027-01-08", hint: { kind: "noTeam" } },
  ),
  row("r2", "Release 2027.1", 0, { t3: ["backlog"] }, { hasChildren: true }),
];

/** One team only. */
export const OneTeam: Story = {
  args: {
    corner: "Iteration",
    teams: [CHECKOUT],
    rows: ITERATIONS.map((r) => ({
      ...r,
      marks: Object.fromEntries(Object.entries(r.marks).filter(([id]) => id === "t0")),
    })),
  },
};

/** Teams, your teams first; hover or focus a header for its backlog iteration and defaults. */
export const Iterations: Story = { args: { corner: "Iteration", teams: TEAMS, rows: ITERATIONS } };

/** Every combination of marks of the Iterations tab in one column each. */
export const EachMark: Story = {
  args: {
    corner: "Iteration",
    teams: [CHECKOUT],
    rows: (
      [
        ["Follows", ["selected"]],
        ["Current", ["selected", "current"]],
        ["Backlog iteration", ["backlog"]],
        ["Default iteration", ["default"]],
        ["Follows + backlog", ["selected", "backlog"]],
        ["Follows + default", ["selected", "default"]],
        ["Current + default", ["selected", "current", "default"]],
        ["Backlog + default", ["backlog", "default"]],
        ["All four", ["selected", "current", "backlog", "default"]],
        ["Nothing", []],
      ] as [string, MarkKind[]][]
    ).map(([name, kinds], i) => row(`m${i}`, name, 1, { t0: kinds })),
  },
};

const NAMES = [
  "Inventory",
  "Marketing site",
  "Mobile",
  "Notifications",
  "Partner integrations",
  "Search",
  "Shipping",
  "Billing",
  "Identity",
  "Reporting",
  "Pricing",
  "Catalogue",
  "Support tools",
  "Loyalty",
  "Returns",
  "Fraud",
  "Analytics",
  "Admin",
  "Docs",
  "Release engineering",
  "QA",
  "Infrastructure",
];

/** 22 teams: scroll right and down; the tree column and the header row stay put. */
export const ManyTeams: Story = {
  args: {
    corner: "Iteration",
    maxHeight: 220,
    teams: NAMES.map((n, i) => team(`n${i}`, n, { yours: i === 0 })),
    rows: Array.from({ length: 12 }, (_, s) =>
      row(
        `s${s}`,
        `Sprint ${24 + s}`,
        1,
        Object.fromEntries(
          NAMES.flatMap((_, i) =>
            (i + s) % 3 === 0 ? [[`n${i}`, ["selected"] as MarkKind[]]] : [],
          ),
        ),
        { start: sprintDate(s, 0), finish: sprintDate(s, 11) },
      ),
    ),
  },
};

/** Long names are cut with an ellipsis; the tooltip has the full name or path. */
export const LongNames: Story = {
  args: {
    corner: "Iteration",
    teams: [ONBOARDING, team("t9", "Platform reliability, security and compliance engineering")],
    rows: [
      row(
        "l1",
        "Release 2026.4 with a very long name that does not fit the tree column",
        0,
        {
          t5: ["backlog"],
        },
        { hasChildren: true },
      ),
      row(
        "l2",
        "Sprint 22 for the customer experience and onboarding programme",
        1,
        {
          t5: ["selected"],
          t9: ["selected"],
        },
        { start: "2026-12-14", finish: "2026-12-25" },
      ),
    ],
  },
};

/** A folded row hides its children in every column and keeps its own marks. */
export const Folded: Story = {
  args: { corner: "Iteration", teams: TEAMS, rows: ITERATIONS, defaultFolded: new Set(["r1"]) },
};

/** One team that cannot be read: the alert in its header, the column tinted and empty. */
export const UnreadableTeam: Story = {
  args: { corner: "Iteration", teams: TEAMS, rows: ITERATIONS },
};

/** A team without an area or backlog iteration: a quiet "Not set up", never a warning colour. */
export const NotSetUp: Story = {
  args: { corner: "Iteration", teams: [CHECKOUT, MOBILE], rows: ITERATIONS },
};

const AREAS: TreeRow[] = [
  row("a1", "Project", 0, { t3: ["default"] }, { hasChildren: true }),
  row("a2", "Web", 1, { t0: ["ownsWithChildren", "default"] }, { hasChildren: true }),
  row(
    "a3",
    "Admin",
    2,
    { t0: ["inherited"], t3: ["ownsOnly"] },
    {
      hasChildren: true,
      hint: { kind: "shared", teams: 2 },
    },
  ),
  row("a4", "Storefront", 2, { t0: ["inherited"] }, { hasChildren: true }),
  row("a5", "Checkout flow", 3, { t0: ["inherited"] }, { hasChildren: true }),
  row("a6", "Payments", 4, { t0: ["inherited"] }, { hasChildren: true }),
  row("a7", "Cards", 5, { t0: ["inherited"] }, { hasChildren: true }),
  row("a8", "3-D Secure challenge and fraud review", 6, { t0: ["inherited"] }),
  row("a9", "Mobile", 1, { t1: ["ownsWithChildren", "default"] }, { hasChildren: true }),
  row("a10", "Onboarding", 1, { t5: ["ownsWithChildren"] }, { hasChildren: true }),
  row("a11", "Legacy", 1, {}, { hint: { kind: "noTeam" } }),
];

/** Seven levels, 14 px a level; the rail runs down the column from the owner to the last sub-area. */
export const DeepTree: Story = {
  args: {
    corner: "Area",
    mode: "areas",
    teams: [CHECKOUT, MOBILE, ONBOARDING, DATA, PLATFORM],
    rows: AREAS,
  },
};

/** The Areas tab folded to its top levels. */
export const DeepTreeFolded: Story = {
  args: {
    corner: "Area",
    mode: "areas",
    teams: [CHECKOUT, MOBILE, ONBOARDING, DATA, PLATFORM],
    rows: AREAS,
    defaultFolded: new Set(["a3", "a4"]),
  },
};

/** The hints: "No team" and "Shared by 2 teams" are quiet labels after the name; headers keep "Not set up" and "Couldn’t read" (hover for the reason). */
export const Hints: Story = {
  args: {
    corner: "Area",
    mode: "areas",
    teams: TEAMS,
    rows: [
      row("h1", "Web", 0, { t0: ["ownsWithChildren", "default"] }, { hasChildren: true }),
      row(
        "h2",
        "Admin",
        1,
        { t0: ["inherited"], t3: ["ownsOnly"] },
        { hint: { kind: "shared", teams: 2 } },
      ),
      row("h3", "Storefront", 1, { t0: ["inherited"] }),
      row("h4", "Legacy", 0, {}, { hint: { kind: "noTeam" } }),
    ],
  },
};

/** The team field is not the area path: rows without marks or hints. */
export const TeamFieldNotArea: Story = {
  args: {
    corner: "Area",
    mode: "areas",
    teams: [CHECKOUT, MOBILE],
    rows: [row("n1", "Web", 0, {}, { hasChildren: true }), row("n2", "Admin", 1)],
  },
};

/** The setting "team colours" off: every column uses the one accent. */
export const TeamColoursOff: Story = {
  args: { corner: "Area", mode: "areas", teams: TEAMS, rows: AREAS, teamColours: false },
};

/** The header's "…" slot (the links are the page's): shows on hover and focus of a header. */
export const HeaderMenu: Story = {
  args: {
    corner: "Iteration",
    teams: TEAMS,
    rows: ITERATIONS,
    headerMenu: (t) => <TeamLinksMenu teamName={t.name} items={ITEMS(t.name)} />,
  },
};

const ITEMS = (_name: string) => [
  { text: "Open team iterations in Azure DevOps", onPick: () => undefined },
  { text: "Open team areas in Azure DevOps", onPick: () => undefined },
];

/** The menu of the first header, open. */
export const HeaderMenuOpen: Story = {
  args: {
    corner: "Iteration",
    teams: TEAMS,
    rows: ITERATIONS,
    maxHeight: 220,
    headerMenu: (t) => (
      <TeamLinksMenu teamName={t.name} items={ITEMS(t.name)} open={t.id === TEAMS[0]?.id} />
    ),
  },
};
