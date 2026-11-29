import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, projectAnswer } from "../../../test/fixtures";
import { processModelOf, typeStatesOf } from "../../../test/support/processFixtures";
import type { Classified } from "./model";
import {
  classify,
  isClosed,
  isDone,
  isInProgress,
  isNotStarted,
  isOpen,
  isRemoved,
  isResolved,
  isUnknown,
} from "./stateCategory";

interface Items {
  value: { id: number; fields: Record<string, string> }[];
}

const itemOf = (slug: (typeof PROJECT_SLUGS)[number], id: number) => {
  const w = projectAnswer<Items>(slug, "workitems.json").value.find((x) => x.id === id)!;
  return [w.fields["System.WorkItemType"]!, w.fields["System.State"]!] as const;
};

describe("classify (002/FR-004, FR-005)", () => {
  it("Agile: Resolved is InProgress on a story (#12 family) and Resolved on a bug (#20)", () => {
    const m = processModelOf("agile");
    const [bugType, bugState] = itemOf("agile", 20);
    expect(bugState).toBe("Resolved");
    expect(classify(m, bugType, bugState)).toBe("Resolved");
    const story = projectAnswer<Items>("agile", "workitems.json").value.find(
      (w) => w.fields["System.State"] === "Resolved" && w.fields["System.WorkItemType"] !== bugType,
    )!;
    expect(classify(m, story.fields["System.WorkItemType"]!, "Resolved")).toBe("InProgress");
  });

  it("Scrum: Approved is Proposed, like New", () => {
    const m = processModelOf("scrum");
    const pbi = m.types.find(
      (t) => t.states.filter((s) => s.category === "Proposed").length === 2,
    )!;
    expect(
      pbi.states.filter((s) => s.category === "Proposed").map((s) => classify(m, pbi.name, s.name)),
    ).toEqual(["Proposed", "Proposed"]);
  });

  it("a hidden state (#52) is Unknown", () => {
    const [type, state] = itemOf("agile-custom", 52);
    expect(classify(processModelOf("agile-custom"), type, state)).toBe("Unknown");
  });

  it('a type with no Proposed state left (Scrum Custom PBI): its states are never "not started"', () => {
    const m = processModelOf("scrum-custom");
    const t = m.types.find((x) => x.states.map((s) => s.category).join() === "Completed,Removed")!;
    expect(t.states.some((s) => isNotStarted(classify(m, t.name, s.name)))).toBe(false);
  });

  it("an unknown type is Unknown", () => {
    expect(classify(processModelOf("agile"), "No such type", "New")).toBe("Unknown");
  });

  it("predicates are defined by categories only; Unknown is neither open nor closed", () => {
    const table: [Classified, string[]][] = [
      ["Proposed", ["notStarted", "open"]],
      ["InProgress", ["inProgress", "open"]],
      ["Resolved", ["resolved", "open"]],
      ["Completed", ["done", "closed"]],
      ["Removed", ["removed", "closed"]],
      ["Unknown", ["unknown"]],
    ];
    const preds = {
      notStarted: isNotStarted,
      inProgress: isInProgress,
      resolved: isResolved,
      done: isDone,
      removed: isRemoved,
      closed: isClosed,
      open: isOpen,
      unknown: isUnknown,
    };
    for (const [c, expected] of table) {
      const actual = Object.entries(preds)
        .filter(([, p]) => p(c))
        .map(([n]) => n);
      expect(actual.sort()).toEqual(expected.sort());
    }
  });

  // SC-001: every seeded item is classified like the metadata of its type (the project API).
  it.each(PROJECT_SLUGS)("%s: every item classified like its type metadata (SC-001)", (slug) => {
    const m = processModelOf(slug);
    for (const w of projectAnswer<Items>(slug, "workitems.json").value) {
      const type = w.fields["System.WorkItemType"]!;
      const state = w.fields["System.State"]!;
      const meta = typeStatesOf(slug, type).find((s) => s.name === state)?.category ?? "Unknown";
      expect([w.id, classify(m, type, state)]).toEqual([w.id, meta]);
    }
  });
});

describe("resolvedCountsAsDone (off by default)", () => {
  it("only a Resolved category turns into Completed, and only when the option is on", async () => {
    const { doneCategory } = await import("./stateCategory");
    expect(doneCategory("Resolved")).toBe("Resolved");
    expect(doneCategory("Resolved", { resolvedCountsAsDone: false })).toBe("Resolved");
    expect(doneCategory("Resolved", { resolvedCountsAsDone: true })).toBe("Completed");
    for (const c of ["Proposed", "InProgress", "Completed", "Removed", "Unknown"] as const)
      expect(doneCategory(c, { resolvedCountsAsDone: true })).toBe(c);
  });
});
