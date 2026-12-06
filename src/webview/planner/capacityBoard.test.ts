import { T } from "../../../design/data.ts";
import { describe, expect, it } from "vitest";
import type { CapacityData, PlannerHostMessage } from "../plannerProtocol.ts";
import {
  CAPACITY_BY_PERSON,
  CAPACITY_BY_TEAM_ESTIMATES,
  CAPACITY_BY_TEAM_TASK_HOURS,
  CAPACITY_OFF,
} from "./capacityFixtures.ts";
import { TODAY } from "./fixtures.ts";
import { buildCapacityBoard } from "./capacityBoard.ts";

const of = (messages: PlannerHostMessage[]) => {
  const plan = messages.find((m) => m.type === "plan");
  const capacity = messages.find((m) => m.type === "capacity");
  if (plan?.type !== "plan" || capacity?.type !== "capacity") throw new Error("fixture");
  const { type: _t, ...data } = capacity;
  return { plan: plan.plan, capacity: data as CapacityData };
};
const build = (
  messages: PlannerHostMessage[],
  grouping: "team" | "person" = "team",
  everyone = false,
) =>
  buildCapacityBoard({
    ...of(messages),
    grouping,
    everyone,
    today: TODAY,
    open: new Set(),
    unassignedOpen: false,
  });

describe("capacity board (035/FR-001–FR-004)", () => {
  it("By team, estimates: skill groups with a thick bar, pool lane, no-skill count, level name in the mode", () => {
    const board = build(CAPACITY_BY_TEAM_ESTIMATES);
    expect(board.modeLabel).toBe(`${T.Pbi.name} estimates`);
    expect(board.unit).toBe("");
    expect(board.axisRows).toHaveLength(2); // one row per cadence
    const names = board.groups.map((g) => g.name);
    expect(names).toContain("Team A");
    expect(names).toContain("Development");
    const dev = board.groups.find((g) => g.name === "Development");
    expect(dev?.meters?.length).toBeGreaterThan(0);
    expect(board.withoutSkill).toBeGreaterThan(0);
    expect(board.groups.some((g) => g.lanes.some((l) => l.pool))).toBe(true);
  });

  it("By team, Task hours: meters in hours on the people's sprints", () => {
    const board = build(CAPACITY_BY_TEAM_TASK_HOURS);
    expect(board.unit).toBe("h");
    expect(board.modeLabel).toBe("Task hours");
    const lane = board.groups.flatMap((g) => g.lanes).find((l) => l.label.name === "You");
    const meter = lane?.cells.find((c) => c.meter)?.meter;
    expect(meter?.unit).toBe("h");
    expect(meter?.capacity).toBe(40);
    expect(meter?.done).toBe(6);
  });

  it("By person: a section per person with the aggregate bar, Unassigned last", () => {
    const board = build(CAPACITY_BY_PERSON, "person");
    const u2 = board.groups.find((g) => g.name === "User 2");
    expect(u2?.lanes.map((l) => l.label.name)).toEqual(["Team A", "Team B"]);
    expect(u2?.meters?.length).toBeGreaterThan(2); // split at the teams' sprint boundaries
    expect(board.groups.at(-1)?.name).toBe("Unassigned");
    expect(board.unassigned).toBe(2);
  });

  it("Off: no meters, bars or pools; a note while no people are known", () => {
    const board = build(CAPACITY_OFF);
    expect(board.modeLabel).toBeUndefined();
    expect(board.groups.flatMap((g) => g.meters ?? [])).toEqual([]);
    expect(board.groups.flatMap((g) => g.lanes).filter((l) => l.pool)).toEqual([]);
    // The plan's assignees give the lanes, with their cards and no meter.
    const lanes = board.groups.flatMap((g) => g.lanes);
    expect(lanes.map((l) => l.label.name)).toContain("User 2");
    expect(lanes.flatMap((l) => l.cells.flatMap((c) => c.items)).length).toBeGreaterThan(0);
    expect(lanes.flatMap((l) => l.cells).filter((c) => c.meter)).toEqual([]);
    expect(board.noVelocity).toEqual([]);
  });

  it("names the teams without a velocity", () => {
    const data = of(CAPACITY_BY_TEAM_ESTIMATES);
    const board = buildCapacityBoard({
      plan: data.plan,
      capacity: {
        ...data.capacity,
        conversion: { kind: "velocity", sprints: 3 },
        velocity: [{ team: "Team B" }, { team: "Team A", value: 14 }],
      },
      grouping: "team",
      everyone: false,
      today: TODAY,
      open: new Set(),
      unassignedOpen: false,
    });
    expect(board.noVelocity).toEqual(["Team B"]);
  });

  it("everyone adds the people with no card", () => {
    const count = (b: ReturnType<typeof build>) => b.groups.flatMap((g) => g.lanes).length;
    expect(count(build(CAPACITY_BY_TEAM_TASK_HOURS, "team", true))).toBeGreaterThanOrEqual(
      count(build(CAPACITY_BY_TEAM_TASK_HOURS, "team", false)),
    );
  });

  it("the Unassigned lanes and the pool lanes carry their cards, and the counts agree", () => {
    const person = build(CAPACITY_BY_PERSON, "person");
    const un = person.groups.find((g) => g.name === "Unassigned");
    const ids = un?.lanes.flatMap((l) => l.cells.flatMap((c) => c.items.map((i) => i.id))) ?? [];
    expect(ids.sort((a, b) => a - b)).toEqual([1219, 1310]);
    expect(un?.sub).toBe("2 items");
    const cols = un?.lanes.flatMap((l) => l.cells.map((c) => c.col)) ?? [];
    expect(new Set(cols).size).toBe(cols.length / (un?.lanes.length ?? 1)); // one col per cell of a lane

    const team = build(CAPACITY_BY_TEAM_ESTIMATES);
    const pool = team.groups.find((g) => g.name === "No skill");
    const pooled = pool?.lanes.flatMap((l) => l.cells.flatMap((c) => c.items.map((i) => i.id)));
    expect(pooled?.sort((a, b) => a - b)).toEqual([1219]);
    expect(pool?.sub).toBe("1 unassigned");
  });
});
