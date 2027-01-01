import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterAll, describe, expect, it } from "vitest";
import "../tokens.css";
import "./page.css";
import { measureRenders, takeRenderCounts } from "../pageStore.ts";
import { installHarness } from "../testing/harness.ts";
import { BASIC, TODAY } from "./fixtures.ts";
import { largeCapacityFixture, LARGE_ITEMS } from "./largeFixture.ts";
import { App } from "./App.tsx";

// 062 SC-002 to SC-004 on the large fixture: a list opens and a tick shows within half a second, only the cards whose
// look changes are drawn again, nothing on the board moves or changes and no request is made.

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterAll(async () => {
  measureRenders(false);
  await act(async () => root?.unmount());
  host?.remove();
});

const frame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

describe("filters on a large Release planner (062 SC-002 to SC-004)", () => {
  it("opens a list and follows a tick within 0.5 s, redrawing only what it lights", async () => {
    const h = installHarness();
    MotionGlobalConfig.skipAnimations = true;
    const { plan } = largeCapacityFixture();
    // As the Release planner's host sends them: each item with the days of its sprint, and one in five tagged.
    const sprints = plan.model.plan.cadences.flatMap((cadence) => cadence.sprints);
    const items = plan.model.plan.items.map((item) => {
      const sprint = sprints.find((s) => item.iterationPath.endsWith(`\\${s.name}`));
      const work = item.level === "requirement" || item.level === "bug";
      return {
        ...item,
        ...(work ? { span: [sprint!.start, sprint!.end] as [number, number] } : {}),
        ...(work && item.id % 5 === 0 ? { tags: ["api"] } : {}),
      };
    });
    expect(items.length).toBe(LARGE_ITEMS);
    host = document.createElement("div");
    host.style.width = "1200px";
    host.style.height = "700px";
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App today={TODAY} />));
    await act(async () => h.send(BASIC[0]));
    await act(async () =>
      h.send({ ...plan, model: { ...plan.model, plan: { ...plan.model.plan, items } } }),
    );

    const button = () => host!.querySelector<HTMLButtonElement>('button[aria-label^="Filter"]')!;
    const status = () => host!.querySelector('[role="search"] [role="status"]')!.textContent;
    const cards = () => [...host!.querySelectorAll<HTMLElement>(".pl-scroll [data-tip][data-id]")];
    const lit = () => cards().filter((card) => card.hasAttribute("data-lit")).length;
    // Timed from before the click: React renders inside it.
    const settle = async (start: () => void, done: () => boolean): Promise<number> => {
      const from = performance.now();
      start();
      while (!done()) {
        await frame();
        if (performance.now() - from > 3000) throw new Error("the board never followed");
      }
      await new Promise((painted) => setTimeout(painted, 0));
      return performance.now() - from;
    };
    const drawn = () => ({
      boxes: cards().map((card) => {
        const { x, y, width, height } = card.getBoundingClientRect();
        const view = host!.querySelector(".pl-scroll")!.getBoundingClientRect();
        return [card.dataset["id"], x - view.x, y - view.y, width, height];
      }),
      text: host!.querySelector(".pl-scroll")!.textContent,
    });

    // Two Epics open, so there are cards to light.
    for (const epic of [...host.querySelectorAll<HTMLElement>('[data-tip="epic"]')].slice(0, 2))
      await act(async () => epic.click());
    await sleep(600);
    const before = drawn();
    const posted = h.posted.length;

    const click = (selector: string) => () =>
      document.querySelector<HTMLElement>(selector)!.click();
    await settle(
      () => button().click(),
      () => document.querySelector('[data-property="tags"]') !== null,
    );
    const listing = await settle(
      click('[data-property="tags"]'),
      () => document.querySelector('[role="checkbox"]') !== null,
    );

    await sleep(300);
    measureRenders(true);
    const ticking = await settle(click('[role="checkbox"]'), () => status() !== "" && lit() > 0);
    await sleep(100);
    const renders = takeRenderCounts()["Plan.Card"] ?? 0;
    console.log(
      `filters on ${String(items.length)} items: list in ${listing.toFixed(0)} ms, tick in ${ticking.toFixed(0)} ms; ` +
        `${String(renders)} of ${String(cards().length)} drawn cards redrawn, ${String(lit())} lit`,
    );
    expect(listing).toBeLessThan(500);
    expect(ticking).toBeLessThan(500);
    expect(cards().length).toBeGreaterThan(lit());
    expect(renders).toBeLessThanOrEqual(lit());
    // Let the scroll's window settle after the chip row took its height.
    await sleep(300);
    const after = drawn();
    const known = new Map(before.boxes.map((box) => [box[0], box]));
    for (const box of after.boxes) if (known.has(box[0])) expect(box).toEqual(known.get(box[0]));
    expect(h.posted.slice(posted)).toEqual([]);
  });
});
