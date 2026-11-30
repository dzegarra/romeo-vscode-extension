import { describe, expect, it } from "vitest";
import {
  ancestorChain,
  assignTitle,
  buildAssignRows,
  choiceOf,
  countAssignees,
  countingText,
  descendantsOf,
  samePerson,
  teamBadge,
  type AssignRow,
  type AssignTeam,
  type WorkHead,
} from "./assignChoices";

const ana = { name: "Ana Silva", uniqueName: "Ana.Silva@example.com" };
const lee = { name: "Lee Chen", uniqueName: "lee@example.com" };
const piotr = { name: "Piotr Kowal", uniqueName: "piotr@example.com" };
const omar = { name: "Omar Haddad", uniqueName: "omar@example.com" };

const head = (
  id: number,
  type: string,
  parentId?: number,
  rest: Partial<WorkHead> = {},
): WorkHead => ({
  id,
  title: `Title ${String(id)}`,
  type,
  ...(parentId === undefined ? {} : { parentId }),
  ...rest,
});

const top = head(1, "Level A");
const mid = head(2, "Level B", 1);
const req = head(3, "Level C", 2, { assignee: ana });
const leaf = head(4, "Level D", 3);
const heads = new Map([top, mid, req, leaf].map((h) => [h.id, h]));

describe("ancestorChain", () => {
  it("lists the parents nearest first", () => {
    expect(ancestorChain(leaf, heads)).toEqual([req, mid, top]);
    expect(ancestorChain(top, heads)).toEqual([]);
  });

  it("stops at a head not read and survives a loop", () => {
    const orphan = head(9, "Level C", 8);
    expect(ancestorChain(orphan, new Map([[9, orphan]]))).toEqual([]);
    const a = head(10, "T", 11);
    const b = head(11, "T", 10);
    expect(ancestorChain(a, new Map([a, b].map((h) => [h.id, h])))).toEqual([b]);
  });
});

describe("descendantsOf and countAssignees", () => {
  const edges = [
    { source: null, target: 1 },
    { source: 1, target: 2 },
    { source: 2, target: 3 },
    { source: 3, target: 4 },
    { source: 1, target: 5 },
    { source: 5, target: 6 },
  ];

  it("lists everything below the root, and not the root", () => {
    expect(descendantsOf(1, edges).sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6]);
    expect(descendantsOf(2, edges).sort((a, b) => a - b)).toEqual([3, 4]);
    expect(descendantsOf(6, edges)).toEqual([]);
  });

  it("counts each person, the most first then by name, without removed work", () => {
    const facts = new Map([
      [3, { assignee: lee, removed: false }],
      [4, { assignee: lee, removed: false }],
      [5, { assignee: { name: "Ana Silva" }, removed: false }],
      [6, { assignee: { name: "ana silva", uniqueName: "ana.silva@example.com" }, removed: false }],
      [7, { assignee: omar, removed: true }],
      [8, { removed: false }],
    ]);
    expect(countAssignees([3, 4, 5, 6, 7, 8, 99], facts)).toEqual([
      { person: { name: "Ana Silva" }, count: 2 },
      { person: lee, count: 2 },
    ]);
  });
});

describe("samePerson", () => {
  it("compares the sign-in names without case, else the names", () => {
    expect(samePerson(ana, { name: "Other", uniqueName: "ana.silva@example.com" })).toBe(true);
    expect(samePerson({ name: "ANA SILVA" }, ana)).toBe(true);
    expect(samePerson(ana, lee)).toBe(false);
  });
});

const teams: AssignTeam[] = [
  { name: "Team One", badge: "T1", members: [ana, piotr, omar] },
  { name: "Team Two", badge: "T2", members: [piotr, lee] },
];

const shape = (rows: AssignRow[]): string[] =>
  rows.map((row) => {
    switch (row.kind) {
      case "separator":
        return `-- ${row.label}`;
      case "person":
        return `${row.current ? "[x] " : ""}${row.label} | ${row.description}${row.detail ? ` | ${row.detail}` : ""}`;
      case "busy":
        return row.label;
      case "unassign":
        return `${row.label} | ${row.description}`;
    }
  });

describe("buildAssignRows (FR-007)", () => {
  const counted = [
    {
      head: mid,
      counts: [
        { person: ana, count: 4 },
        { person: lee, count: 3 },
      ],
    },
    {
      head: top,
      counts: [
        { person: lee, count: 9 },
        { person: omar, count: 2 },
      ],
    },
  ];

  it("lists a person once, in the first section, marks the current one, skips empty sections", () => {
    const item = { ...leaf, assignee: ana };
    const rows = buildAssignRows({
      item,
      parent: { ...req, assignee: piotr },
      ancestors: counted,
      teams,
    });
    expect(shape(rows)).toEqual([
      "-- Assigned to the parent · Level C #3",
      "Piotr Kowal | T1 · T2",
      "-- Most work under Level B #2 · Title 2",
      "[x] Ana Silva | current | 4 work items",
      "Lee Chen | T2 | 3 work items",
      "-- Most work under Level A #1 · Title 1",
      "Omar Haddad | T1 | 2 work items",
      "-- ",
      "Unassigned | remove the assignee",
    ]);
  });

  it("shows the team members and a Counting row while the counts are read", () => {
    const rows = buildAssignRows({
      item: leaf,
      ancestors: [{ head: mid }, { head: top }],
      teams,
    });
    expect(shape(rows)).toEqual([
      "-- Most work under Level B #2 and Level A #1",
      "Counting…",
      "-- Team members",
      "Ana Silva | T1",
      "Lee Chen | T2",
      "Omar Haddad | T1",
      "Piotr Kowal | T1 · T2",
    ]);
    expect(countingText([{ head: mid }, { head: top }])).toBe(
      "Counting the work under Level B #2 and Level A #1…",
    );
  });

  it("has no Unassigned without an assignee and no section without data", () => {
    const rows = buildAssignRows({ item: leaf, ancestors: [], teams });
    expect(shape(rows)[0]).toBe("-- Team members");
    expect(rows.some((row) => row.kind === "unassign")).toBe(false);
    expect(buildAssignRows({ item: leaf, ancestors: [], teams: [] })).toEqual([]);
  });

  it("carries what the write needs", () => {
    const rows = buildAssignRows({ item: { ...leaf, assignee: ana }, ancestors: [], teams });
    const choices = rows.flatMap((r) => ("choice" in r ? [r.choice] : []));
    expect(choices).toContainEqual({ kind: "assign", value: "lee@example.com" });
    expect(choices.at(-1)).toEqual({ kind: "remove" });
    expect(choiceOf({ name: "No Mail" })).toEqual({ kind: "assign", value: "No Mail" });
  });

  it("titles the pick", () => {
    expect(assignTitle(leaf)).toBe("Assign Level D #4 · Title 4");
  });
});

describe("teamBadge", () => {
  it("takes the initials of the words", () => {
    expect(teamBadge("Team One")).toBe("TO");
    expect(teamBadge("alpha-beta_gamma delta")).toBe("ABG");
    expect(teamBadge("Solo")).toBe("S");
  });
});
