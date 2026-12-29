import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../tokens.css";
import "./page.css";
import { installHarness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { CAPACITY_BY_PERSON, CAPACITY_BY_TEAM_ESTIMATES } from "./capacityFixtures.ts";
import { TODAY } from "./fixtures.ts";
import { CapacityPlanner } from "./CapacityPlanner.tsx";

// One now line per board (058): on today's chip, over the headers, gone where the pinned columns start.

MotionGlobalConfig.skipAnimations = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

async function mount(messages: readonly PlannerHostMessage[]) {
  const h = installHarness();
  host = document.createElement("div");
  host.style.cssText = "width:740px;height:700px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<CapacityPlanner today={TODAY} />));
  for (const m of messages) await act(async () => h.send(m));
}

/** The now lines, the axis's first (it comes first in the DOM). */
const lines = () => [...host!.querySelectorAll<HTMLElement>("span[style*='--x']")];
const scrollerOf = (el: HTMLElement): HTMLElement => {
  let at = el.parentElement!;
  while (!/auto|scroll/.test(getComputedStyle(at).overflowX)) at = at.parentElement!;
  return at;
};

describe.each([
  ["By team", CAPACITY_BY_TEAM_ESTIMATES],
  ["By person", CAPACITY_BY_PERSON],
] as const)("now line, %s", (_, messages) => {
  it("is one line, on the axis's, and disappears under the pinned columns", async () => {
    await mount(messages);
    expect(lines()).toHaveLength(2);
    const [axis, lane] = lines() as [HTMLElement, HTMLElement];
    const scroller = scrollerOf(lane);
    const x = (el: HTMLElement) => el.getBoundingClientRect().left;
    expect(x(lane)).toBeCloseTo(x(axis), 0);
    const pinned = Math.max(
      ...[...host!.querySelectorAll("[data-section-lane] > :first-child")].map(
        (el) => el.getBoundingClientRect().right,
      ),
    );
    await act(async () => scroller.scrollBy(x(lane) - pinned - 20, 0));
    await vi.waitFor(() => expect(getComputedStyle(lane).opacity).toBe("1"));
    await act(async () => scroller.scrollBy(40, 0));
    expect(x(lane)).toBeLessThan(pinned);
    await vi.waitFor(() => expect(getComputedStyle(lane).opacity).toBe("0"));
  });

  it("starts a header's lane after the pinned columns", async () => {
    await mount(messages);
    const labelled = [...host!.querySelectorAll<HTMLElement>("[data-section-lane]")];
    expect(labelled.length).toBeGreaterThan(0);
    for (const row of labelled) expect(row.children).toHaveLength(2);
  });
});
