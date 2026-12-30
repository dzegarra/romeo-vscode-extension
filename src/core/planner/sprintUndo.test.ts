import { describe, expect, it } from "vitest";
import {
  decideSprintUndo,
  sprintIterations,
  type IterationCheck,
  type SprintWrite,
} from "./sprintUndo";

const write = (kind: SprintWrite["kind"], n: number, team?: string) => ({
  sprint: {
    kind,
    path: `P\\Release 1\\Sprint ${n}`,
    id: `id-${n}`,
    start: n * 14,
    end: n * 14 + 13,
    team,
  },
});

const lines = [
  write("created", 8),
  write("added", 8, "a"),
  write("added", 8, "b"),
  write("added", 9, "a"),
  {},
];
const [reused, created] = sprintIterations(lines);

const free: IterationCheck = {
  node: { id: "ID-8", path: "p\\release 1\\sprint 8", start: 112, end: 125, hasChildren: false },
  workItems: 0,
  capacity: [],
};
const node = free.node as Exclude<IterationCheck["node"], string | undefined>;

const reason = (check: IterationCheck) => {
  const decision = decideSprintUndo(created!, check);
  return decision.action === "keep" ? decision.reason : decision.action;
};

describe("sprintIterations", () => {
  it("groups the writes by iteration, newest first, and ignores other lines", () => {
    expect([reused, created]).toMatchObject([
      { name: "Sprint 9", created: false, teams: ["a"], lines: [lines[3]] },
      { name: "Sprint 8", created: true, teams: ["b", "a"], lines: lines.slice(0, 3) },
    ]);
  });
});

describe("decideSprintUndo", () => {
  it("deletes an unused iteration", () => {
    expect(reason(free)).toBe("delete");
  });

  it("only takes an iteration that existed before off its teams", () => {
    expect(decideSprintUndo(reused!)).toEqual({ action: "leave", teams: ["a"] });
  });

  it("counts one already gone as such", () => {
    expect(reason({ node: "gone" })).toBe("gone");
  });

  it.each([
    [{ workItems: 3 }, "Sprint 8 is used by 3 work items: it stays"],
    [{ workItems: 1 }, "Sprint 8 is used by 1 work item: it stays"],
    [{ node: { ...node, hasChildren: true } }, "Sprint 8 has iterations below it: it stays"],
    [{ capacity: ["Quality", "Web"] }, "Sprint 8 has capacity of Quality, Web: it stays"],
  ])("keeps one in use: %j", (change, text) => {
    expect(reason({ ...free, ...change })).toBe(text);
  });

  it.each([
    { id: "other" },
    { path: "P\\Release 1\\Sprint 8b" },
    { path: "P\\Sprint 8" },
    { start: 111 },
    { end: undefined },
  ])("keeps one changed since: %j", (change) => {
    expect(reason({ ...free, node: { ...node, ...change } })).toBe(
      "Sprint 8 was changed since it was created: it stays",
    );
  });

  it.each(["node", "workItems", "capacity"] as const)(
    "keeps one whose %s cannot be read",
    (key) => {
      const text = "Sprint 8 could not be checked: it stays";
      expect(reason({ ...free, [key]: "unreadable" })).toBe(text);
      expect(reason({ ...free, [key]: undefined })).toBe(text);
    },
  );
});
