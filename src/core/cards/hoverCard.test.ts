import { describe, expect, it } from "vitest";
import { buildChain, type ChainDep } from "./hoverCard";

const it2 = { name: "Iteration 2", start: "2026-11-09", finish: "2026-11-20" };
const it3 = { name: "Iteration 3", start: "2026-11-23", finish: "2026-12-04" };
const dep = (id: number, extra: Partial<ChainDep> = {}): ChainDep => ({
  id,
  title: `Item ${id}`,
  state: { name: "Active", category: "InProgress" },
  ...extra,
});
const self = { id: 24, title: "Pay with a saved card", sprint: it2 };

describe("buildChain", () => {
  it("is absent without predecessors or successors", () => {
    expect(buildChain({ self, predecessors: [], successors: [] })).toBeUndefined();
  });

  it("puts predecessors above, the item, then successors below, each in id order", () => {
    const chain = buildChain({
      self,
      predecessors: [dep(18, { sprint: it2 }), dep(16, { sprint: it2 })],
      successors: [dep(30, { sprint: it3 }), dep(28, { sprint: it3 })],
    })!;
    expect(chain.lines.map((l) => [l.dir, l.id])).toEqual([
      ["up", 16],
      ["up", 18],
      ["self", 24],
      ["down", 28],
      ["down", 30],
    ]);
  });

  it("gives each line its short sprint and its full name", () => {
    const chain = buildChain({ self, predecessors: [dep(16, { sprint: it3 })], successors: [] })!;
    expect(chain.lines[0]).toMatchObject({ sprint: "I3", sprintName: "Iteration 3" });
    expect(chain.lines[1]).toMatchObject({ dir: "self", sprint: "I2", sprintName: "Iteration 2" });
  });

  it("marks a predecessor red when its sprint ends after the item's sprint, with a note", () => {
    const chain = buildChain({ self, predecessors: [dep(16, { sprint: it3 })], successors: [] })!;
    expect(chain.lines[0]?.tone).toBe("red");
    expect(chain.notes).toEqual(["#16 is planned in Iteration 3, after this item’s sprint"]);
  });

  it("does not mark a predecessor in the same or an earlier sprint", () => {
    const early = { name: "Iteration 1", start: "2026-10-26", finish: "2026-11-06" };
    const chain = buildChain({
      self,
      predecessors: [dep(16, { sprint: it2 }), dep(17, { sprint: early })],
      successors: [],
    })!;
    expect(chain.lines.map((l) => l.tone)).toEqual([undefined, undefined, undefined]);
    expect(chain.notes).toEqual([]);
  });

  it("does not mark a closed predecessor, nor a successor, red", () => {
    const chain = buildChain({
      self,
      predecessors: [dep(16, { sprint: it3, state: { name: "Closed", category: "Completed" } })],
      successors: [dep(30, { sprint: it3 })],
    })!;
    expect(chain.lines.map((l) => l.tone)).toEqual([undefined, undefined, undefined]);
  });

  it("marks a held line with no sprint amber", () => {
    const chain = buildChain({ self, predecessors: [], successors: [dep(30)] })!;
    expect(chain.lines.map((l) => l.id)).toEqual([24, 30]);
    expect(chain.lines[1]).toMatchObject({
      sprint: "none",
      sprintName: "no sprint",
      tone: "amber",
    });
    expect(chain.notes).toEqual([]);
  });

  it("says nothing when the dates are not known", () => {
    const chain = buildChain({
      self,
      predecessors: [dep(16, { sprint: { name: "Iteration 3" } })],
      successors: [],
    })!;
    expect(chain.lines[0]).toMatchObject({ sprint: "I3", sprintName: "Iteration 3" });
    expect(chain.lines[0]?.tone).toBeUndefined();
    const noOwn = buildChain({
      self: { id: 24, title: "x" },
      predecessors: [dep(16, { sprint: it3 })],
      successors: [],
    })!;
    expect(noOwn.lines[0]?.tone).toBeUndefined();
  });

  it("an item the view does not hold is its id only, without a sprint or a tone", () => {
    const chain = buildChain({
      self,
      predecessors: [{ id: 41 }],
      successors: [{ id: 44 }],
    })!;
    expect(chain.lines[0]).toEqual({
      dir: "up",
      id: 41,
      held: false,
      sprint: "–",
      sprintName: "–",
    });
    expect(chain.lines[2]).toMatchObject({ dir: "down", id: 44, held: false });
    expect(chain.lines[2]?.tone).toBeUndefined();
  });

  it("lists the predecessors with the latest sprint first, then by id", () => {
    const it1 = { name: "Iteration 1", start: "2026-10-26", finish: "2026-11-06" };
    const chain = buildChain({
      self,
      predecessors: [dep(16, { sprint: it1 }), dep(18, { sprint: it3 }), dep(17, { sprint: it3 })],
      successors: [],
    })!;
    expect(chain.lines.slice(0, 3).map((l) => l.id)).toEqual([17, 18, 16]);
  });

  it("carries the team of a line and of the item", () => {
    const team = { name: "Payments", initials: "PAY", colour: 4 };
    const chain = buildChain({
      self: { ...self, team },
      predecessors: [dep(16, { team })],
      successors: [],
    })!;
    expect(chain.lines.map((l) => l.team?.initials)).toEqual(["PAY", "PAY"]);
  });
});
