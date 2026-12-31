// A family to move or split in each of the four processes (041), for tests and stories: generic data, no node
// imports. It is the one file here that writes the type and state names of each process.
import type { WorkItem } from "../myWork/model";
import { pathIsUnder } from "../sprints/paths";
import { parseDay } from "./dates";
import type { FamilyItem, FamilyLevel, PartCandidate, Work } from "./releaseFamily";
import type { PlannerTeam } from "./model";
import type { IterationNode, Release } from "./release";

export type ReleaseProcess = "basic" | "agile" | "scrum" | "cmmi";

export const RELEASE_PATH = "Shop\\Release 1";
export const TARGET_PATH = "Shop\\Release 2";
const SPRINT_1 = `${RELEASE_PATH}\\Sprint 1`;
const SPRINT_2 = `${RELEASE_PATH}\\Sprint 2`;
const AREA = "Shop\\Web";
const OTHER_AREA = "Shop\\Mobile";

const day = (iso: string): number => parseDay(iso)!;

const node = (
  path: string,
  start: string,
  end: string,
  children: IterationNode[] = [],
): IterationNode => ({
  path,
  name: path.split("\\").at(-1)!,
  start: day(start),
  end: day(end),
  children,
});

export const releaseTree: IterationNode[] = [
  {
    path: "Shop",
    name: "Shop",
    children: [
      node(RELEASE_PATH, "2026-01-05", "2026-02-01", [
        node(SPRINT_1, "2026-01-05", "2026-01-18"),
        node(SPRINT_2, "2026-01-19", "2026-02-01"),
      ]),
      node(TARGET_PATH, "2026-02-02", "2026-03-01"),
    ],
  },
];

export const releaseShown: Release = { kind: "node", path: RELEASE_PATH };

export const inReleaseShown = (path: string): boolean => pathIsUnder(path, RELEASE_PATH, true);

export const releaseTeams: PlannerTeam[] = [
  {
    name: "Web",
    field: "System.AreaPath",
    areas: [{ value: AREA, includeChildren: true }],
    sprints: [],
  },
  {
    name: "Mobile",
    field: "System.AreaPath",
    areas: [{ value: OTHER_AREA, includeChildren: true }],
    sprints: [],
  },
];

interface Names {
  /** The level above the cards; none in a process with one portfolio level. */
  group?: string;
  card: string;
  requirement: string;
  bug?: string;
  task: string;
  /** Unstarted, started, finished, removed: of the portfolio types, the requirement and bug, the tasks. */
  portfolio: States;
  work: States;
  tasks: States;
}

type States = [string, string, string, string?];

const agile: States = ["New", "Active", "Closed", "Removed"];
const scrumPortfolio: States = ["New", "In Progress", "Done", "Removed"];
const cmmi: States = ["Proposed", "Active", "Closed"];
const basic: States = ["To Do", "Doing", "Done"];

const NAMES: Record<ReleaseProcess, Names> = {
  basic: {
    card: "Epic",
    requirement: "Issue",
    task: "Task",
    portfolio: basic,
    work: basic,
    tasks: basic,
  },
  agile: {
    group: "Epic",
    card: "Feature",
    requirement: "User Story",
    bug: "Bug",
    task: "Task",
    portfolio: agile,
    work: agile,
    tasks: agile,
  },
  scrum: {
    group: "Epic",
    card: "Feature",
    requirement: "Product Backlog Item",
    bug: "Bug",
    task: "Task",
    portfolio: scrumPortfolio,
    work: ["New", "Committed", "Done", "Removed"],
    tasks: ["To Do", "In Progress", "Done", "Removed"],
  },
  cmmi: {
    group: "Epic",
    card: "Feature",
    requirement: "Requirement",
    bug: "Bug",
    task: "Task",
    portfolio: cmmi,
    work: cmmi,
    tasks: cmmi,
  },
};

interface Row {
  id: number;
  level: FamilyLevel;
  title: string;
  work: Work | "removed";
  iteration?: string;
  parent?: number;
  area?: string;
  related?: number[];
}

// The group (100) holds two cards: 110 has only unstarted and finished work, 120 has started work.
// Without a group level (one portfolio level) the two cards have no parent.
const ROWS: Row[] = [
  { id: 100, level: "group", title: "Checkout", work: "started", related: [900] },
  { id: 110, level: "card", title: "Saved cards", work: "unstarted", parent: 100 },
  { id: 111, level: "requirement", title: "Save a card", work: "unstarted", parent: 110 },
  {
    id: 112,
    level: "requirement",
    title: "Delete a card",
    work: "unstarted",
    parent: 110,
    iteration: SPRINT_2,
    area: OTHER_AREA,
  },
  { id: 113, level: "task", title: "Form", work: "unstarted", parent: 111 },
  { id: 114, level: "task", title: "Design", work: "finished", parent: 111 },
  {
    id: 115,
    level: "requirement",
    title: "List cards",
    work: "finished",
    parent: 110,
    iteration: SPRINT_1,
  },
  { id: 116, level: "requirement", title: "Old idea", work: "removed", parent: 110 },
  { id: 120, level: "card", title: "Vouchers", work: "started", parent: 100 },
  {
    id: 121,
    level: "requirement",
    title: "Apply a voucher",
    work: "started",
    parent: 120,
    iteration: SPRINT_1,
  },
  {
    id: 122,
    level: "requirement",
    title: "Voucher history",
    work: "unstarted",
    parent: 120,
    iteration: SPRINT_2,
  },
  {
    id: 123,
    level: "bug",
    title: "Total is not updated",
    work: "unstarted",
    parent: 120,
    iteration: SPRINT_2,
  },
  { id: 124, level: "task", title: "Query", work: "unstarted", parent: 122, iteration: SPRINT_2 },
];

export interface ReleaseFixture {
  /** As read from Azure DevOps, Removed items included. */
  items: WorkItem[];
  /** What `readFamily` gives for `items`. */
  family: FamilyItem[];
  /** In the target: the group's part (900, related) and a card with 110's title and a tag (910). */
  candidates: PartCandidate[];
}

const SPRINT_DAYS: Record<string, [string, string]> = {
  [SPRINT_1]: ["2026-01-05", "2026-01-19"],
  [SPRINT_2]: ["2026-01-19", "2026-02-02"],
};

export function releaseFixture(slug: ReleaseProcess): ReleaseFixture {
  const names = NAMES[slug];
  // A process with no bug type has no bug row.
  const rows = ROWS.filter(
    (r) => (r.level !== "group" || names.group) && (r.level !== "bug" || names.bug),
  );
  const present = new Set(rows.map((r) => r.id));
  const typeOf = (level: FamilyLevel): string => names[level]!;
  const stateOf = (row: Row): string => {
    const states =
      row.level === "task"
        ? names.tasks
        : row.level === "group" || row.level === "card"
          ? names.portfolio
          : names.work;
    const index = ["unstarted", "started", "finished", "removed"].indexOf(row.work);
    // A process with no removed state has no removed item (below).
    return states[index] ?? "";
  };
  const read = rows.filter((r) => stateOf(r) !== "");
  const items = read.map((r): WorkItem => {
    const parent = r.parent !== undefined && present.has(r.parent) ? r.parent : undefined;
    return {
      id: r.id,
      rev: 1,
      fields: {
        "System.WorkItemType": typeOf(r.level),
        "System.Title": r.title,
        "System.State": stateOf(r),
        "System.IterationPath": r.iteration ?? RELEASE_PATH,
        "System.AreaPath": r.area ?? AREA,
        ...(parent === undefined ? {} : { "System.Parent": parent }),
      },
      relations: (r.related ?? []).map((id) => ({
        rel: "System.LinkTypes.Related",
        url: `https://dev.azure.com/org/_apis/wit/workItems/${id}`,
      })),
    };
  });
  const family = read.flatMap((r): FamilyItem[] => {
    if (r.work === "removed") return [];
    const iteration = r.iteration ?? RELEASE_PATH;
    const days = SPRINT_DAYS[iteration];
    return [
      {
        id: r.id,
        type: typeOf(r.level),
        level: r.level,
        title: r.title,
        state: stateOf(r),
        work: r.work,
        iteration,
        inRelease: true,
        teamValue: r.area ?? AREA,
        ...(r.parent !== undefined && present.has(r.parent) ? { parentId: r.parent } : {}),
        related: r.related ?? [],
        // The release node itself has no days here: no team is release-long.
        ...(days ? { from: day(days[0]), to: day(days[1]) } : {}),
      },
    ];
  });
  const candidates: PartCandidate[] = [
    ...(names.group
      ? [{ id: 900, type: names.group, title: "Checkout", teamValue: AREA, finished: false }]
      : []),
    {
      id: 910,
      type: names.card,
      title: "[Next] Saved cards",
      teamValue: AREA,
      finished: false,
    },
  ];
  return { items, family, candidates };
}
