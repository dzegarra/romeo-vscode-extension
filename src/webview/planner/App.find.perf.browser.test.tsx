import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterAll, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { measureRenders, takeRenderCounts } from "../pageStore.ts";
import { installHarness } from "../testing/harness.ts";
import { BASIC, TODAY } from "./fixtures.ts";
import { largeCapacityFixture, LARGE_ITEMS } from "./largeFixture.ts";
import { App } from "./App.tsx";

// 042 SC-002 on the large fixture: the result is on screen within half a second of the last key, and only the cards
// whose look changes are drawn again. The time is printed and asserted.

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterAll(async () => {
  measureRenders(false);
  await act(async () => root?.unmount());
  host?.remove();
});

const frame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

describe("find on a large Release planner (042 SC-002)", () => {
  it("shows the result within 0.5 s and redraws only what it lights", async () => {
    const h = installHarness();
    MotionGlobalConfig.skipAnimations = true;
    const { plan } = largeCapacityFixture();
    // The capacity fixture places nothing: each item gets the days of its sprint, as the Release planner's host sends.
    const sprints = plan.model.plan.cadences.flatMap((cadence) => cadence.sprints);
    const items = plan.model.plan.items.map((item) => {
      const sprint = sprints.find((s) => item.iterationPath.endsWith(`\\${s.name}`));
      return item.level === "requirement" || item.level === "bug"
        ? { ...item, span: [sprint!.start, sprint!.end] as [number, number] }
        : item;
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

    const box = host.querySelector<HTMLInputElement>('input[aria-label^="Find a work item"]')!;
    const status = () => host!.querySelector('[role="search"] [role="status"]')!.textContent;
    const lit = () => host!.querySelectorAll(".pl-scroll [data-lit][data-tip]").length;
    const cards = () => host!.querySelectorAll(".pl-scroll [data-tip][data-id]").length;
    const settle = async (done: () => boolean): Promise<number> => {
      const from = performance.now();
      while (!done()) {
        await frame();
        if (performance.now() - from > 3000) throw new Error("the search never settled");
      }
      await new Promise((painted) => setTimeout(painted, 0));
      return performance.now() - from;
    };

    // Every PBI matches: everything opens, the most a search can do.
    await userEvent.fill(box, "story");
    const opening = await settle(() => status() !== "" && lit() > 0);
    await userEvent.fill(box, "");
    await settle(() => lit() === 0);
    await sleep(500);

    // Nothing left to open: only the lit cards may be drawn again.
    measureRenders(true);
    const drawn = cards();
    await userEvent.fill(box, "bug");
    const lighting = await settle(() => status() !== "" && lit() > 0);
    await sleep(100);
    const renders = takeRenderCounts()["Plan.Card"] ?? 0;
    console.log(
      `find on ${String(items.length)} items: ${opening.toFixed(0)} ms opening everything, ${lighting.toFixed(0)} ms lighting; ` +
        `${String(renders)} of ${String(drawn)} drawn cards redrawn, ${String(lit())} lit`,
    );
    expect(opening).toBeLessThan(500);
    expect(lighting).toBeLessThan(500);
    expect(drawn).toBeGreaterThan(lit());
    expect(renders).toBeLessThanOrEqual(lit());
  });
});
