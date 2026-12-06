import { describe, expect, it } from "vitest";
import { boardArrows, sprintTagOf } from "./arrowScene.ts";
import { buildBoard } from "./board.ts";
import { LINKED, OPTIONS } from "./fixtures.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";

const plan = (
  LINKED.find((m) => m.type === "plan") as Extract<PlannerHostMessage, { type: "plan" }>
).plan;
const view = (open: number[], groupsOpen: number[]) => ({
  open: new Set(open),
  unfolded: new Set<string>(),
  groupsOpen: new Set(groupsOpen),
  foldedLanes: new Set<string>(),
  density: "compact" as const,
  pxPerWeek: 80,
});
const board = (open: number[], groupsOpen: number[]) => {
  const b = buildBoard({
    plan,
    options: OPTIONS,
    epicColours: {},
    view: view(open, groupsOpen),
    light: false,
  });
  if (!b) throw new Error("no board");
  return b;
};

describe("boardArrows (032 T030)", () => {
  it("names the sprint of a tag by its number", () => {
    expect(sprintTagOf("Sprint 42")).toBe("S42");
    expect(sprintTagOf("Iteration 3")).toBe("S3");
    expect(sprintTagOf("Backlog")).toBe("Backlog");
  });

  it("draws the late arrow across cadences between open Features, with each lane's own rails", () => {
    const b = board([101, 301], [100, 300]);
    const { arrows } = boardArrows(b, plan, 80);
    const late = arrows.find((a) => a.key === "104>303");
    expect(late?.kind).toBe("late");
    expect(late?.d).toBeDefined();
    expect(arrows.find((a) => a.key === "103>105")?.kind).toBe("earlier");
  });

  it("rolls up the links between folded Epics and ends an arrow into a closed Feature with the item's sprint", () => {
    const folded = boardArrows(board([], []), plan, 80);
    expect(folded.arrows.some((a) => a.count !== undefined)).toBe(true);
    expect(folded.arrows.some((a) => a.key === "104>303")).toBe(false);
    // 104's Feature open, 303's closed (inside an open Epic): the end on the closed Feature carries "#303 · S1"
    const half = boardArrows(board([101], [100, 300]), plan, 80);
    const into = half.arrows.find((a) => a.key === "104>303");
    expect(into?.unfold?.ids).toEqual([303]);
    expect(into?.label?.text).toBe("#303 · S1");
  });

  it("draws a Related line between two drawn cards only when Generic links is on (034)", () => {
    const related = {
      ...plan,
      items: plan.items.map((i) => (i.id === 103 ? { ...i, relatedIds: [104] } : i)),
    };
    const b = board([101, 301], [100, 300]);
    expect(boardArrows(b, related, 80).related).toEqual([]);
    const on = boardArrows(b, related, 80, true).related;
    expect(on.map((r) => r.key)).toEqual(["103~104"]);
  });
});
