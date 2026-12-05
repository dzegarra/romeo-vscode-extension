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
});
