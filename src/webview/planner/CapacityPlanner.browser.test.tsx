import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { CAPACITY_BY_TEAM_ESTIMATES } from "./capacityFixtures.ts";
import { TODAY, planModelOf } from "./fixtures.ts";
import { largeCapacityFixture } from "./largeFixture.ts";
import { CapacityPlanner } from "./CapacityPlanner.tsx";

// The Capacity planner's estimate editor (035/FR-016): a click on the estimate while editing, Enter, Esc.

MotionGlobalConfig.skipAnimations = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;

const LARGE = largeCapacityFixture();

async function mount(unlocked: boolean, today = TODAY) {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = "900px";
  host.style.height = "800px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<CapacityPlanner today={today} />));
  const messages: PlannerHostMessage[] = [
    ...CAPACITY_BY_TEAM_ESTIMATES,
    { type: "lockState", locked: !unlocked },
  ];
  for (const m of messages) await act(async () => h.send(m));
  return h;
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const estimates = () => host!.querySelectorAll<HTMLElement>('button[aria-label^="Estimate of #"]');
const type = async (input: HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const key = async (input: HTMLElement, k: string) =>
  act(
    async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })),
  );

describe("Capacity planner estimate editor", () => {
  it("has no estimate button while locked", async () => {
    await mount(false);
    expect(estimates().length).toBe(0);
  });

  it("opens on a click, Esc closes without writing, a new value is written once", async () => {
    const h = await mount(true);
    expect(estimates().length).toBeGreaterThan(0);
    await act(async () => estimates()[0]!.click());
    let input = document.querySelector<HTMLInputElement>("input[inputmode=decimal]")!;
    expect(input).not.toBeNull();
    await key(input, "Escape");
    expect(document.querySelector("input[inputmode=decimal]")).toBeNull();
    expect(h.posted.some((m) => (m as { type: string }).type === "estimateWrite")).toBe(false);
    await act(async () => estimates()[0]!.click());
    input = document.querySelector<HTMLInputElement>("input[inputmode=decimal]")!;
    // Enter on the value it has: only closes.
    await key(input, "Enter");
    expect(h.posted.some((m) => (m as { type: string }).type === "estimateWrite")).toBe(false);
    await act(async () => estimates()[0]!.click());
    input = document.querySelector<HTMLInputElement>("input[inputmode=decimal]")!;
    await type(input, "13");
    await key(input, "Enter");
    expect(h.posted.filter((m) => (m as { type: string }).type === "estimateWrite")).toEqual([
      { type: "estimateWrite", id: expect.any(Number), value: 13 },
    ]);
    expect(document.querySelector("input[inputmode=decimal]")?.hasAttribute("disabled")).toBe(true);
  });
});

describe("Capacity planner pending marks", () => {
  it("marks the cards of a write, says so in the footer, and keeps the mark until the next plan", async () => {
    const h = await mount(true);
    const card = host!.querySelector<HTMLElement>("[data-flip^='item|']")!;
    const id = Number(card.dataset["flip"]!.split("|")[1]);
    const busy = () =>
      host!.querySelector(`[data-flip='item|${String(id)}'] [aria-busy='true']`) !== null;
    expect(busy()).toBe(false);
    await act(async () => h.send({ type: "pending", ids: [id] }));
    await act(async () => h.send({ type: "writeProgress", group: "g", done: 0, total: 1 }));
    expect(busy()).toBe(true);
    expect(host!.textContent).toContain("Writing · 0 of 1…");
    await act(async () => h.send({ type: "pending", ids: [] }));
    expect(busy()).toBe(true); // until the reloaded plan
    const plan = CAPACITY_BY_TEAM_ESTIMATES.find((m) => m.type === "model")!;
    await act(async () => h.send({ type: "loading", loading: false }));
    await act(async () => h.send(plan));
    expect(busy()).toBe(false);
  });
});

describe("Capacity planner card motion", () => {
  it("after a write, a card given to a person slides from its old lane to the new one", async () => {
    const h = await mount(true);
    const plan = planModelOf(CAPACITY_BY_TEAM_ESTIMATES);
    const giver = plan.plan.items.find((i) => i.assignee)!;
    const free = plan.plan.items.find(
      (i) =>
        !i.assignee && i.lane === giver.lane && (i.level === "requirement" || i.level === "bug"),
    )!;
    const node = () => host!.querySelector<HTMLElement>(`[data-flip='item|${String(free.id)}']`)!;
    const laneOf = () => node().closest("[data-lane]")?.getAttribute("data-lane");
    const before = laneOf();
    const given = {
      type: "model" as const,
      seq: 0,
      model: {
        ...plan,
        plan: {
          ...plan.plan,
          items: plan.plan.items.map((i) =>
            i.id === free.id ? { ...i, assignee: giver.assignee! } : i,
          ),
        },
      },
    };
    const animate = vi.spyOn(Element.prototype, "animate");
    const skip = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = false;
    try {
      await act(async () => h.send({ type: "pending", ids: [free.id] }));
      await act(async () => h.send({ type: "pending", ids: [] }));
      await act(async () => h.send({ type: "loading", loading: false }));
      await act(async () => h.send(given));
      expect(laneOf()).not.toBe(before);
      expect(animate.mock.contexts.filter((el) => el === node()).length).toBe(1);
      // The capacity that follows the plan redraws mid-slide: the slide goes on to the same end, never back.
      const end = () => {
        const calls = animate.mock.calls.filter((_, i) => animate.mock.contexts[i] === node());
        const frames = calls[calls.length - 1]![0] as Keyframe[];
        return frames[frames.length - 1];
      };
      const target = end();
      const capacity = CAPACITY_BY_TEAM_ESTIMATES.find((m) => m.type === "capacity")!;
      await act(async () => h.send({ ...capacity }));
      expect(end()).toEqual(target);
      expect(node().getAnimations().length).toBeLessThanOrEqual(1);
    } finally {
      MotionGlobalConfig.skipAnimations = skip;
      animate.mockRestore();
    }
  });
});

describe("Capacity planner header rows", () => {
  it("the Team sprints line is tinted, activity rows in capitals; both stay under the axis while the lanes scroll", async () => {
    await mount(false);
    host!.style.height = "320px";
    const board = host!.querySelector<HTMLElement>(".pl-capacity-board")!;
    // The section's first row (the Team sprints line) and the group header (an activity), the shells' parts.
    const team = board.querySelector<HTMLElement>("[data-section-lane]")!;
    const activity = board.querySelector<HTMLElement>("[data-group-header]")!;
    expect(team).not.toBeNull();
    expect(activity).not.toBeNull();
    expect(getComputedStyle(team).position).toBe("sticky");
    expect(getComputedStyle(activity).position).toBe("sticky");
    expect(team.getBoundingClientRect().height).toBe(28);
    expect(activity.getBoundingClientRect().height).toBe(32);
    expect(getComputedStyle(team).backgroundColor).not.toBe(
      getComputedStyle(activity).backgroundColor,
    );
    const name = (rail: HTMLElement) =>
      [...rail.querySelectorAll<HTMLElement>("span:not([aria-hidden])")].find(
        (el) => el.textContent !== "" && !el.querySelector("span"),
      )!;
    expect(getComputedStyle(name(activity)).textTransform).toBe("uppercase");
    expect(team.firstElementChild!.textContent).toBe("Team sprints");
    const axisH = parseFloat(getComputedStyle(team).top);
    expect(parseFloat(activity.style.top)).toBe(axisH + 28);
    expect(board.scrollHeight).toBeGreaterThan(board.clientHeight);
    await act(async () => {
      board.scrollTop = 120;
    });
    const top = board.getBoundingClientRect().top;
    expect(team.getBoundingClientRect().top).toBeCloseTo(top + axisH, 0);
    expect(activity.getBoundingClientRect().top).toBeCloseTo(top + axisH + 28, 0);
  });

  it("cards show no avatar (the lane is the person's), and the activity carries its name as a tooltip", async () => {
    const h = await mount(false);
    const capacity = CAPACITY_BY_TEAM_ESTIMATES.find((m) => m.type === "capacity")!;
    if (capacity.type !== "capacity") throw new Error("fixture");
    const first = host!.querySelector<HTMLElement>("[data-card-id]")!.dataset["cardId"]!;
    const long = "Development and integration testing";
    await act(async () =>
      h.send({ ...capacity, itemActivities: { ...capacity.itemActivities, [first]: long } }),
    );
    const cards = host!.querySelectorAll<HTMLElement>("[data-card-id]");
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards)
      expect(card.querySelector('[role="img"]:not([aria-label^="No capacity"])')).toBeNull();
    const card = host!.querySelector<HTMLElement>(`[data-card-id='${first}']`)!;
    const activity = card.querySelector<HTMLElement>(`span[title='${long}']`);
    expect(activity?.textContent).toBe(long);
    expect(getComputedStyle(activity!).textOverflow).toBe("ellipsis");
    // Cut inside the card: the effort after it stays within the card's box
    const box = card.getBoundingClientRect();
    for (const el of card.querySelectorAll<HTMLElement>("span"))
      expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(box.right + 0.5);
  });
});

describe("Capacity planner panels", () => {
  const open = () =>
    [...document.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute("aria-label"));
  const byLabel = (label: string) =>
    document.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!;

  it("the settings hang from their button: it toggles, Escape returns the focus, a click outside closes", async () => {
    await mount(true);
    await userEvent.click(byLabel("View options"));
    await vi.waitFor(() => expect(open()).toEqual(["Capacity settings"]));
    // It leaves with its transition: still in the page, and fading, right after the press.
    const fades = vi.fn();
    document.querySelector('[role="dialog"]')!.addEventListener("transitionrun", fades);
    await new Promise((r) => setTimeout(r, 250));
    fades.mockClear();
    await userEvent.click(byLabel("View options"));
    await vi.waitFor(() => expect(fades).toHaveBeenCalled());
    await vi.waitFor(() => expect(open()).toEqual([]));
    await userEvent.click(byLabel("View options"));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(open()).toEqual([]));
    expect(document.activeElement).toBe(byLabel("View options"));
    await userEvent.click(byLabel("View options"));
    await userEvent.click(document.body, { position: { x: 3, y: 3 } });
    await vi.waitFor(() => expect(open()).toEqual([]));
  });
});

describe("Capacity planner Changes popover", () => {
  it("opens under its button, toggles, closes on Escape (focus back) and on a press outside", async () => {
    const h = await mount(true);
    await act(async () =>
      h.send({
        type: "changes",
        groups: [
          {
            id: "g1",
            at: Date.now(),
            title: "Ana Ruiz · Days off",
            lines: [{ id: 0, field: "Days off", old: "none", new: "Dec 22", rev: 1 }],
            state: "applied",
          },
        ],
      }),
    );
    const trigger = () =>
      [...host!.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Changes"))!;
    const panel = () => document.querySelector('[aria-label="Changes written by the planner"]');
    await userEvent.click(trigger());
    await vi.waitFor(() => expect(panel()).not.toBeNull());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(panel()!.getBoundingClientRect().top).toBeGreaterThan(
      trigger().getBoundingClientRect().bottom - 8, // the popup is mid-transition
    );
    await userEvent.click(trigger());
    await vi.waitFor(() => expect(panel()).toBeNull());
    await userEvent.click(trigger());
    await vi.waitFor(() => expect(panel()).not.toBeNull());
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(panel()).toBeNull());
    expect(document.activeElement).toBe(trigger());
    await userEvent.click(trigger());
    await vi.waitFor(() => expect(panel()).not.toBeNull());
    await userEvent.click(host!.querySelector<HTMLElement>(".pl-capacity-board")!);
    await vi.waitFor(() => expect(panel()).toBeNull());
  });
});

describe("Capacity planner zoom (058)", () => {
  const board = () => host!.querySelector<HTMLElement>('[aria-label="Capacity planner board"]')!;
  const width = () => board().scrollWidth;

  it("the − / + buttons change the width of the days, and Ctrl + wheel zooms too", async () => {
    await mount(false);
    const before = width();
    await act(async () => host!.querySelector<HTMLElement>('[aria-label^="Zoom in"]')!.click());
    const closer = width();
    expect(closer).toBeGreaterThan(before);
    await act(async () => host!.querySelector<HTMLElement>('[aria-label^="Zoom out"]')!.click());
    expect(width()).toBe(before);
    await act(async () => {
      board().dispatchEvent(
        new WheelEvent("wheel", { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true }),
      );
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(width()).toBeGreaterThan(before);
    // A wheel over a bar that took it never zooms (045/FR-009).
    const now = width();
    const prevented = new WheelEvent("wheel", {
      deltaY: -100,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    prevented.preventDefault();
    await act(async () => {
      board().dispatchEvent(prevented);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(width()).toBe(now);
  });
});

const button = (label: string) =>
  host!.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const press = async (label: string) => act(async () => button(label).click());
const count = (selector: string) => host!.querySelectorAll(selector).length;

describe("Capacity planner corner: one level per press", () => {
  const openRows = () => count("[data-lane][data-open]");

  it("folds the open rows, then the groups, then the teams; unfolds the other way", async () => {
    await mount(false);
    const lanes = count("[data-lane]");
    const groups = count("[data-group-header]");
    expect(groups).toBeGreaterThan(0);
    expect(button("Fold one level").disabled).toBe(false);
    // Open every row that hides cards, if any does.
    if (!button("Unfold one level").disabled) {
      await press("Unfold one level");
      expect(openRows()).toBeGreaterThan(0);
      expect(button("Unfold one level").disabled).toBe(true);
      await press("Fold one level");
      expect(openRows()).toBe(0);
      expect(count("[data-lane]")).toBe(lanes);
    }
    await press("Fold one level"); // the groups
    expect(count("[data-group-header]")).toBe(groups);
    expect(count("[data-lane]")).toBeLessThan(lanes);
    await press("Fold one level"); // the teams
    expect(count("[data-group-header]")).toBe(0);
    expect(button("Fold one level").disabled).toBe(true);
    await press("Unfold one level"); // the teams, their groups still folded
    expect(count("[data-group-header]")).toBe(groups);
    await press("Unfold one level"); // the groups
    expect(count("[data-lane]")).toBe(lanes);
  });

  it("Members capacity: every person at once", async () => {
    const h = await mount(false);
    await act(async () => h.send({ type: "sharedData", ...LARGE.shared }));
    await act(async () =>
      [...host!.querySelectorAll<HTMLElement>("button")]
        .find((b) => b.textContent === "Members capacity")!
        .click(),
    );
    const open = () => count('[data-section-header] [data-fold][aria-expanded="true"]');
    const all = count("[data-section-header] [data-fold]");
    expect(all).toBeGreaterThan(1);
    expect(button("Fold one level").disabled).toBe(true);
    await press("Unfold one level");
    expect(open()).toBe(all);
    expect(button("Unfold one level").disabled).toBe(true);
    await press("Fold one level");
    expect(open()).toBe(0);
  });
});

describe("Capacity planner Today", () => {
  const board = () => host!.querySelector<HTMLElement>(".pl-capacity-board")!;

  it("goes back to where the board opened", async () => {
    await mount(false);
    host!.style.width = "700px";
    for (let i = 0; i < 4; i++) await act(async () => button("Zoom in (Ctrl + wheel)").click());
    await press("Scroll to today");
    await vi.waitFor(() => expect(board().scrollLeft).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 600));
    const at = board().scrollLeft;
    board().scrollLeft = 0;
    await press("Scroll to today");
    await vi.waitFor(() => expect(board().scrollLeft).toBeCloseTo(at, 0), { timeout: 3000 });
  });

  it("is disabled when today is not among the days drawn", async () => {
    await mount(false, TODAY + 400);
    expect(button("Today is outside the dates shown").disabled).toBe(true);
  });
});

describe("Capacity planner zoom reset and density", () => {
  const percent = () => host!.querySelector('[aria-label="Zoom"] [aria-live]')!.textContent;

  it("shows the zoom in percent and resets it to 100 %", async () => {
    await mount(false);
    expect(percent()).toBe("100 %");
    expect(button("Reset zoom (100 %)").disabled).toBe(true);
    await press("Zoom in (Ctrl + wheel)");
    expect(percent()).not.toBe("100 %");
    await press("Reset zoom (100 %)");
    expect(percent()).toBe("100 %");
  });

  it("Compact rows: 24 px cards inside their rows, kept across views", async () => {
    await mount(false);
    const heights = () =>
      new Set(
        [...host!.querySelectorAll<HTMLElement>("[data-card-id]")].map(
          (el) => el.getBoundingClientRect().height,
        ),
      );
    expect(heights()).toEqual(new Set([48]));
    await press("Compact rows");
    expect(heights()).toEqual(new Set([24]));
    for (const card of host!.querySelectorAll<HTMLElement>("[data-card-id]")) {
      const row = card.closest("[data-lane]")!.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      expect(box.top).toBeGreaterThanOrEqual(row.top);
      expect(box.bottom).toBeLessThanOrEqual(row.bottom);
    }
    await act(async () =>
      [...host!.querySelectorAll<HTMLElement>("button")]
        .find((b) => b.textContent === "By person")!
        .click(),
    );
    expect(button("Compact rows").getAttribute("aria-pressed")).toBe("true");
  });
});

describe("Capacity planner drag to pan", () => {
  it.each(["By team", "By person", "Members capacity"])(
    "%s: the hand is over the days, and the pinned column neither shows it nor pans",
    async (view) => {
      const h = await mount(false);
      await act(async () => h.send({ type: "sharedData", ...LARGE.shared }));
      const tab = [...host!.querySelectorAll<HTMLElement>('button, [role="radio"]')].find(
        (b) => b.textContent === view,
      )!;
      await act(async () => tab.click());
      const area = host!.querySelector<HTMLElement>(".pl-capacity-board")!;
      await vi.waitFor(() => expect(area.querySelector("[data-pinned]")).not.toBeNull());
      expect(getComputedStyle(area).cursor).toBe("grab");
      for (const cell of area.querySelectorAll("[data-pinned]"))
        expect(getComputedStyle(cell).cursor).not.toBe("grab");

      // A synthetic pointer cannot be captured.
      const capture = vi
        .spyOn(Element.prototype, "setPointerCapture")
        .mockImplementation(() => undefined);
      const drag = async (on: Element) => {
        const box = area.getBoundingClientRect();
        for (const [type, d] of [
          ["pointerdown", 0],
          ["pointermove", 60],
        ] as const)
          await act(async () => {
            on.dispatchEvent(
              new PointerEvent(type, {
                bubbles: true,
                button: 0,
                pointerType: "mouse",
                clientX: box.left + 300 - d,
                clientY: box.top + 200,
              }),
            );
          });
        const panning = area.hasAttribute("data-panning");
        await act(async () => {
          on.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
        });
        return panning;
      };
      try {
        await act(async () => area.scrollTo(0, 0));
        expect(await drag(area.querySelector("[data-pinned]")!)).toBe(false);
        expect(area.scrollLeft).toBe(0);
        expect(await drag(area.firstElementChild!)).toBe(true);
        expect(area.scrollLeft).toBe(60);
      } finally {
        capture.mockRestore();
      }
    },
  );
});
