import { describe, expect, it } from "vitest";
import { plannerFixture } from "./plannerFixture";
import { buildPlannerModel } from "./model";
import { buildCadences } from "./cadences";
import { sprintsInRelease } from "./release";
import { toPlanSnapshot } from "./snapshot";

describe("toPlanSnapshot (032 T011)", () => {
  const input = plannerFixture("scrum", { kind: "node", path: "My Scrum project\\Release 1" });
  const model = buildPlannerModel(input);
  const sprints = sprintsInRelease(
    input.release,
    input.teams.flatMap((t) => [...t.sprints]),
  );
  const cadences = buildCadences(
    sprints,
    input.teams.map((t) => t.name),
    model.range?.end ?? 0,
  );
  const snap = toPlanSnapshot({ release: input.release, levels: input.levels, cadences, model });

  it("spans become inclusive days", () => {
    const placed = model.items.filter((i) => i.from !== undefined && i.to !== undefined);
    expect(placed.length).toBeGreaterThan(0);
    for (const p of placed) {
      const item = snap.items.find((i) => i.id === p.id)!;
      expect(item.span).toEqual([p.from, (p.to as number) - 1]);
    }
    expect(snap.items.filter((i) => i.span === undefined).length).toBe(
      model.items.length - placed.length,
    );
  });

  it("carries the values the filters read (062)", () => {
    const first = {
      ...model.items[0]!,
      tags: ["web"],
      assignee: { key: "u1", name: "Ana", signIn: "ana@x.test" },
    };
    const out = toPlanSnapshot({
      types: [{ name: first.type, states: [{ name: "One", color: "fff" }, { name: "Two" }] }],
      typesWith: { effort: [first.type] },
      levels: input.levels,
      cadences,
      model: { items: [first] },
    });
    expect(out.items[0]).toMatchObject({
      state: first.state,
      tags: ["web"],
      assignee: first.assignee,
    });
    expect(out.types![0]!.states).toEqual([
      { name: "One", color: "fff" },
      { name: "Two", color: "" },
    ]);
    expect(out.typesWith).toEqual({ effort: [first.type] });
  });

  it("levels, release and cadences are carried over", () => {
    expect(snap.release).toEqual(input.release);
    expect(snap.levels.requirement.types).toEqual(input.levels.requirement?.types);
    expect(snap.levels.portfolio.map((l) => l.rank)).toEqual(
      input.levels.portfolio.map((_, i) => i),
    );
    expect(snap.cadences.length).toBe(cadences.length);
    expect(snap.cadences[0]!.sprints[0]).toMatchObject({
      start: cadences[0]!.sprints[0]!.start,
      end: cadences[0]!.sprints[0]!.end,
    });
  });

  it("carries the links of every item, left out when none (T029)", () => {
    for (const i of model.items) {
      const item = snap.items.find((x) => x.id === i.id)!;
      expect(item.predecessorIds ?? []).toEqual(i.predecessorIds);
      expect(item.successorIds ?? []).toEqual(i.successorIds);
      expect(item.relatedIds ?? []).toEqual(i.relatedIds ?? []);
    }
    const plain = { ...model.items[0]!, predecessorIds: [], successorIds: [], relatedIds: [] };
    const bare = toPlanSnapshot({
      levels: input.levels,
      cadences,
      model: { items: [plain] },
    }).items[0]!;
    expect("predecessorIds" in bare || "successorIds" in bare || "relatedIds" in bare).toBe(false);
    const withLinks = toPlanSnapshot({
      levels: input.levels,
      cadences,
      model: { items: [{ ...plain, predecessorIds: [7], successorIds: [8], relatedIds: [9] }] },
    }).items[0]!;
    expect(withLinks).toMatchObject({ predecessorIds: [7], successorIds: [8], relatedIds: [9] });
  });
});

describe("toPlanSnapshot mark (060)", () => {
  it("sends wholeRelease with the item", () => {
    const input = plannerFixture("scrum", { kind: "node", path: "My Scrum project\\Release 1" });
    const model = buildPlannerModel(input);
    const [first, second] = model.items;
    const snap = toPlanSnapshot({
      levels: input.levels,
      cadences: [],
      model: { items: [{ ...first!, wholeRelease: true }, second!] },
    });
    expect(snap.items.map((i) => i.wholeRelease)).toEqual([true, undefined]);
  });
});
