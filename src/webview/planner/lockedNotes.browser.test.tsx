import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { App } from "./App.tsx";
import { CAPACITY_BY_TEAM_TASK_HOURS } from "./capacityFixtures.ts";
import { ONE_CADENCE, TODAY } from "./fixtures.ts";

// The locked hint and the "Moved" message on both planner pages (059/FR-011, FR-013).

MotionGlobalConfig.skipAnimations = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;

beforeAll(async () => {
  await page.viewport(1440, 900);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  // The click swallowed after a drag is waited for 60 ms: not the next test's.
  await new Promise((done) => setTimeout(done, 80));
});

type View = "release" | "capacity";

const send = async (h: Harness, ...messages: PlannerHostMessage[]) => {
  for (const m of messages) await act(async () => h.send(m));
};

async function mount(view: View, messages: PlannerHostMessage[]) {
  const h = installHarness();
  host = document.createElement("div");
  host.style.cssText = "display:flex;flex-direction:column;width:1400px;height:700px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App today={TODAY} view={view} />));
  await send(h, ...messages);
  if (view === "release") {
    for (const tip of ["epic", "feature"])
      await act(async () => host!.querySelector<HTMLElement>(`[data-tip="${tip}"]`)!.click());
  }
  return h;
}

const UNLOCKED: PlannerHostMessage = { type: "lockState", locked: false, remainingMinutes: 5 };
const LOCKED: PlannerHostMessage = { type: "lockState", locked: true };
const WRITES = ["drop", "dropFeature", "dropOnFeature", "dropSeveral", "assignDrop", "confirmMove"];
const writes = (h: Harness) =>
  h.posted.filter((m) => WRITES.includes((m as { type: string }).type));
const posted = (h: Harness, type: string) =>
  h.posted.filter((m) => (m as { type: string }).type === type);

const hint = () => document.querySelector<HTMLElement>('[aria-label="The plan is locked"]');
const toast = () => host!.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]');
const toastText = () => toast()?.querySelector("p")?.textContent;
const undoButton = () =>
  [...(toast()?.querySelectorAll("button") ?? [])].find((b) => b.textContent === "Undo");

const pointer = (target: EventTarget, type: string, x: number, y: number) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y }),
  );

/** Presses a card and moves it `dx` pixels; the returned function lets it go. */
async function drag(selector: string, dx = 40) {
  const card = host!.querySelector<HTMLElement>(selector)!;
  expect(card, selector).toBeTruthy();
  card.scrollIntoView({ block: "center", inline: "center" });
  const box = card.getBoundingClientRect();
  const from = { x: box.left + 8, y: box.top + 6 };
  await act(async () => pointer(card, "pointerdown", from.x, from.y));
  await act(async () => pointer(window, "pointermove", from.x + dx, from.y));
  return async () => {
    await act(async () => pointer(window, "pointerup", from.x + dx, from.y));
  };
}

const CARDS: [string, View, string][] = [
  ["an item", "release", '[data-tip="item"][data-id="104"]'],
  ["a Feature", "release", '[data-tip="feature"]'],
  ["a Capacity card", "capacity", '[data-tip="item"]'],
];
const planOf = (view: View) => (view === "release" ? ONE_CADENCE : CAPACITY_BY_TEAM_TASK_HOURS);

describe.each(CARDS)("drag of %s on a locked plan (059/FR-011)", (_name, view, selector) => {
  it("shows the hint, writes nothing and does not look draggable", async () => {
    const h = await mount(view, planOf(view));
    const card = host!.querySelector<HTMLElement>(selector)!;
    // The Capacity board's pan cursor is inherited: the card itself adds no look of its own.
    expect(card.className).not.toContain("draggable");
    const clicks = vi.fn();
    card.addEventListener("click", clicks);
    const release = await drag(selector);
    await vi.waitFor(() => expect(hint()).not.toBeNull());
    await release();
    await act(async () => card.click());
    expect(clicks).not.toHaveBeenCalled();
    expect(writes(h)).toEqual([]);
  });

  it("a press without a drag shows nothing and keeps its click", async () => {
    await mount(view, planOf(view));
    const release = await drag(selector, 2);
    await release();
    expect(hint()).toBeNull();
    const card = host!.querySelector<HTMLElement>(selector)!;
    const clicks = vi.fn();
    card.addEventListener("click", clicks);
    await act(async () => card.click());
    expect(clicks).toHaveBeenCalledOnce();
  });

  it("Edit plan unlocks, carries no drag out, and the hint closes on the change only", async () => {
    const h = await mount(view, planOf(view));
    const release = await drag(selector);
    await release();
    // The click that follows the drag, which the page swallows.
    await act(async () => host!.querySelector<HTMLElement>(selector)!.click());
    await vi.waitFor(() => expect(hint()).not.toBeNull());
    await send(h, LOCKED);
    expect(hint()).not.toBeNull();
    await act(async () => hint()!.querySelector("button")!.click());
    expect(posted(h, "unlock")).toEqual([{ type: "unlock" }]);
    await send(h, UNLOCKED);
    await vi.waitFor(() => expect(hint()).toBeNull());
    expect(writes(h)).toEqual([]);
  });

  it("a lock while the card is in the hand: the drop writes nothing and shows the hint", async () => {
    const h = await mount(view, [...planOf(view), UNLOCKED]);
    const release = await drag(selector, 300);
    await send(h, LOCKED);
    expect(hint()).toBeNull();
    await release();
    await vi.waitFor(() => expect(hint()).not.toBeNull());
    expect(writes(h)).toEqual([]);
  });
});

const moved = (group: string, id: number, sprint: string): PlannerHostMessage => ({
  type: "moved",
  group,
  id,
  sprint,
});

describe.each<View>(["release", "capacity"])("Moved message, %s planner (059/FR-013)", (view) => {
  const start = async () => {
    const h = await mount(view, [...planOf(view), UNLOCKED]);
    await send(h, moved("g1", 104, "Sprint 7"));
    await vi.waitFor(() => expect(toastText()).toBe("Moved #104 to Sprint 7"));
    return h;
  };

  it("stands above the footer and moves nothing", async () => {
    const h = await mount(view, [...planOf(view), UNLOCKED]);
    const footer = () => host!.querySelector("footer")!.getBoundingClientRect();
    const lane = () => host!.querySelector("[data-lane]")!.getBoundingClientRect();
    const before = [footer().top, lane().top];
    await send(h, moved("g1", 104, "Sprint 7"));
    await vi.waitFor(() => expect(toast()).not.toBeNull());
    expect([footer().top, lane().top]).toEqual(before);
    await vi.waitFor(() =>
      expect(toast()!.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        window.innerHeight - footer().height,
      ),
    );
  });

  it("Undo posts the undo of the group and the message goes", async () => {
    const h = await start();
    await act(async () => undoButton()!.click());
    expect(posted(h, "undo")).toEqual([{ type: "undo", group: "g1" }]);
    await vi.waitFor(() => expect(toast()).toBeNull());
  });

  it("goes when the plan locks, and does not come back", async () => {
    const h = await start();
    await send(h, LOCKED);
    await vi.waitFor(() => expect(toast()).toBeNull());
    await send(h, UNLOCKED);
    expect(toast()).toBeNull();
  });

  it("a newer move replaces it", async () => {
    const h = await start();
    await send(h, moved("g2", 105, "Sprint 8"));
    await vi.waitFor(() => expect(toastText()).toBe("Moved #105 to Sprint 8"));
    await act(async () => undoButton()!.click());
    expect(posted(h, "undo")).toEqual([{ type: "undo", group: "g2" }]);
  });
});
