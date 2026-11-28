import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, projectAnswer } from "../../../test/fixtures";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";
import type { WorkItem } from "../myWork/model";
import { classify } from "../process/stateCategory";
import {
  BATCH,
  assigneeOf,
  chunk,
  ownItemIds,
  requirementTypes,
  teamQuery,
  withoutRemoved,
} from "./query";
import type { Person } from "./people";

const SLUGS = PROJECT_SLUGS.filter((s) => ["basic", "agile", "scrum", "cmmi"].includes(s));
const ana: Person = { id: "A-1", name: "Ana", uniqueName: "ana@x.test" };
const bo: Person = { id: "b-2", name: "Bo" };

describe("teamQuery (FR-004)", () => {
  it("is one WIQL on the people, the iteration paths and the types", () => {
    const q = teamQuery({
      people: [ana, bo],
      iterationPaths: ["P\\S 1", "P\\S 2"],
      types: ["T"],
    })!;
    expect(q).toContain("[System.TeamProject] = @project");
    expect(q).toContain("[System.AssignedTo] IN ('ana@x.test', 'Bo')");
    expect(q).toContain("[System.IterationPath] IN ('P\\S 1', 'P\\S 2')");
    expect(q).toContain("[System.WorkItemType] IN ('T')");
    expect(q).not.toMatch(/IN GROUP/i);
    expect(q).not.toContain("@Me");
  });

  it("gives no query when nobody is chosen or no iteration is (nothing at all is asked)", () => {
    expect(teamQuery({ people: [], iterationPaths: ["P"] })).toBeUndefined();
    expect(teamQuery({ people: [ana], iterationPaths: [] })).toBeUndefined();
    expect(teamQuery({ people: [ana], iterationPaths: ["", ""] })).toBeUndefined();
  });

  it("doubles every quote of the people, the paths and the types (untrusted values)", () => {
    const q = teamQuery({
      people: [{ id: "x", name: "O'Neil'); DROP", uniqueName: "o'n@x.test" }],
      iterationPaths: ["P\\It's"],
      types: ["Bu'g"],
    })!;
    expect(q).toContain("'o''n@x.test'");
    expect(q).toContain("'P\\It''s'");
    expect(q).toContain("'Bu''g'");
    expect(
      teamQuery({
        people: [{ id: "x", name: "O'Neil" }],
        iterationPaths: ["P"],
        types: ["T"],
      }),
    ).toContain("'O''Neil'");
  });

  it("gives no query when no type is known: unknown gives less, never every type", () => {
    expect(teamQuery({ people: [ana], iterationPaths: ["P"], types: [] })).toBeUndefined();
    expect(teamQuery({ people: [ana], iterationPaths: ["P"] })).toBeUndefined();
  });

  it("repeats nothing", () => {
    const q = teamQuery({ people: [ana, ana], iterationPaths: ["P", "p"], types: ["T"] })!;
    expect(q.match(/'ana@x.test'/g)).toHaveLength(1);
    expect(q.match(/'P'/gi)).toHaveLength(1);
  });
});

describe("chunk", () => {
  it("cuts a list in batches of 200", () => {
    expect(BATCH).toBe(200);
    const ids = Array.from({ length: 450 }, (_, i) => i);
    expect(chunk(ids).map((c) => c.length)).toEqual([200, 200, 50]);
    expect(chunk([])).toEqual([]);
  });
});

describe("assigneeOf", () => {
  const item = (assigned: unknown): WorkItem => ({
    id: 1,
    fields: { "System.AssignedTo": assigned },
  });
  it("matches by identity id first, then by sign-in name", () => {
    expect(assigneeOf(item({ id: "a-1", uniqueName: "other@x.test" }), [bo, ana])).toBe(ana);
    expect(assigneeOf(item({ id: "zzz", uniqueName: "ANA@x.test" }), [bo, ana])).toBe(ana);
    expect(assigneeOf(item({ id: "zzz", uniqueName: "n@x.test" }), [bo, ana])).toBeUndefined();
    expect(assigneeOf(item("Ana"), [ana])).toBeUndefined();
    expect(assigneeOf({ id: 2, fields: {} }, [ana])).toBeUndefined();
  });
});

describe.each(SLUGS)("on %s", (slug) => {
  it("asks the requirement-level types of the teams, whatever their names", () => {
    const backlog = teamBacklogOf(slug);
    const types = requirementTypes([backlog, undefined]);
    const level = backlog.levels.find((l) => l.kind === "requirement")!;
    expect(types).toEqual([...new Set(level.types)].sort());
    expect(types.length).toBeGreaterThan(0);
    expect(requirementTypes([])).toEqual([]);
  });

  it("drops the Removed items by category, not by a state name", () => {
    const process = processModelOf(slug);
    const all = projectAnswer<{ value: WorkItem[] }>(slug, "workitems.json").value;
    const kept = withoutRemoved(all, process);
    const removed = all.filter(
      (w) =>
        classify(
          process,
          String(w.fields["System.WorkItemType"]),
          String(w.fields["System.State"]),
        ) === "Removed",
    );
    expect(kept.length).toBe(all.length - removed.length);
    expect(kept.every((w) => !removed.includes(w))).toBe(true);
  });
});

describe("ownItemIds (SC-001)", () => {
  it("is the user's own items only: a card shown for context belongs to its assignee", () => {
    const cards = [
      { id: 1, notAssignedToMe: false },
      { id: 2, notAssignedToMe: true },
      { id: 3, notAssignedToMe: false },
    ];
    expect([...ownItemIds(cards)].sort((a, b) => a - b)).toEqual([1, 3]);
  });
});
