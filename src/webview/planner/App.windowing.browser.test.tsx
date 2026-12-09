import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it } from "vitest";
import "../tokens.css";
import "./page.css";
import { T } from "../../../design/data.ts";
import { pxPerWeekOf, DEFAULT_STEP } from "../../core/planner/geometry.ts";
import { installHarness } from "../testing/harness.ts";
import type { PlanItem, PlanSnapshot } from "../plannerProtocol.ts";
import { App } from "./App.tsx";
import { boardArrows } from "./arrowScene.ts";
import { buildBoard } from "./board.ts";
import { OPTIONS, TODAY, planModelMessage, planModelOf, ONE_CADENCE } from "./fixtures.ts";

// 037 T011: the planner draws 500 items without a virtual list. The board mounts only what is in the render
// window (`renderWindow`); the arrows come from the pure layout, so one whose target is off screen is still drawn.

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const SPRINTS = 26;
const FEATURES = 90;
const PBIS = 400;
const FAR_TO = 1000 + FEATURES - 1;

function bigPlan(): PlanSnapshot {
  const base = planModelOf(ONE_CADENCE).plan;
  const first = base.cadences[0]!;
  const start = first.sprints[0]!.start;
  const sprints = Array.from({ length: SPRINTS }, (_, i) => ({
    name: `Sprint ${String(i + 1)}`,
    start: start + i * 14,
    end: start + i * 14 + 11,
  }));
  const common = {
    rev: 1,
    category: "InProgress",
    iterationPath: "P\\R",
    tone: "committed",
  } as const;
  const items: PlanItem[] = [];
  for (let e = 0; e < 10; e++)
    items.push({
      ...common,
      id: 100 + e,
      title: `Epic ${String(e)}`,
      type: T.Epic.name,
      level: "group",
      lane: "Team A",
      badges: [],
    });
  for (let f = 0; f < FEATURES; f++)
    items.push({
      ...common,
      id: 1000 + f,
      title: `Feature ${String(f)}`,
      type: T.Feature.name,
      level: "card",
      lane: "Team A",
      parentId: 100 + (f % 10),
      badges: [],
    });
  for (let j = 0; j < PBIS; j++) {
    const f = j % FEATURES;
    const s = sprints[Math.floor((f * SPRINTS) / FEATURES)]!;
    items.push({
      ...common,
      id: 10_000 + j,
      title: `Item ${String(j)}`,
      type: T.Pbi.name,
      level: "requirement",
      lane: "Team A",
      parentId: 1000 + f,
      span: [s.start, s.end],
      effort: 1,
      badges: [],
      ...(j === 0 ? { successorIds: [10_000 + FEATURES - 1] } : {}),
      ...(j === FEATURES - 1 ? { predecessorIds: [10_000] } : {}),
    });
  }
  return { ...base, cadences: [{ ...first, teams: ["Team A"], sprints }], items };
}

describe("the planner with 500 items (037 T011)", () => {
  it("mounts fewer than 100 cards and still draws an arrow whose target is off screen", async () => {
    MotionGlobalConfig.skipAnimations = true;
    const h = installHarness();
    const plan = bigPlan();
    expect(plan.items).toHaveLength(500);
    host = document.createElement("div");
    host.style.width = "1200px";
    host.style.height = "700px";
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App today={TODAY} />));
    await act(async () => h.send({ type: "loading", loading: false }));
    await act(async () =>
      h.send(planModelMessage({ plan, footer: "", releaseLabel: "Release 3", options: OPTIONS })),
    );

    // Every group unfolded: all 100 Epics' and 90 Features' cards are laid out, only the window mounts.
    const unfold = [...host.querySelectorAll("button")].find((b) => b.textContent === "Unfolded");
    await act(async () => unfold!.click());
    const cards = host.querySelectorAll("[data-tip][data-id]");
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThan(100);

    // The pure layout: the target's card box and the arrow that ends on it.
    const pxPerWeek = pxPerWeekOf(DEFAULT_STEP);
    const input = {
      plan,
      options: OPTIONS,
      epicColours: {},
      view: {
        open: new Set<number>(),
        unfolded: new Set<string>(),
        groupsOpen: new Set<number>(),
        foldedLanes: new Set<string>(),
        density: "compact" as const,
        pxPerWeek,
      },
      light: false,
    };
    const folded = buildBoard(input)!;
    const board = buildBoard({
      ...input,
      view: { ...input.view, groupsOpen: new Set(folded.groupIds) },
    })!;
    const mounted = new Set(
      [...host.querySelectorAll("[data-flip]")].map((e) => e.getAttribute("data-flip")),
    );
    const target = board.layout.cards.find((c) => c.card.id === FAR_TO)!;
    expect(mounted.has(`card|${target.key}`)).toBe(false);
    // Both ends lie in closed Features: one arrow between the two Feature cards.
    const pure = boardArrows(board, plan, pxPerWeek).arrows.filter((a) => a.d);
    // The arrow's own route is in the page though the target card is not: its path ends in the target's sprint.
    const drawn = [...host.querySelectorAll<SVGGElement>("[data-arrow]")];
    const mine = pure.length
      ? drawn.filter((g) => pure.some((a) => a.key === g.getAttribute("data-arrow")))
      : [];
    expect(pure).toHaveLength(1);
    expect(mine.length).toBeGreaterThan(0);
    const ds = [...mine[0]!.querySelectorAll("path")].map((p) => p.getAttribute("d"));
    expect(ds).toContain(pure[0]!.d ?? pure[0]!.long?.out ?? null);
  });
});
