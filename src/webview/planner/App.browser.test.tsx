// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (034)
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { App } from "./App.tsx";
import {
  ERROR,
  FIRST_LOAD,
  FIT_SUGGESTIONS,
  LINKED,
  NOT_READ,
  suggestionAnswer,
  SUGGESTIONS,
  planModelMessage,
  planModelOf,
  ONE_CADENCE,
  TODAY,
  TWO_CADENCES,
} from "./fixtures.ts";

// The planner page in a real browser (032 T020): each state, and what it posts.

let root: Root | undefined;
let host: HTMLDivElement | undefined;

async function mount(h: Harness, messages?: PlannerHostMessage[]) {
  host = document.createElement("div");
  host.style.width = "1200px";
  host.style.height = "700px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App today={TODAY} />));
  for (const m of messages ?? []) await act(async () => h.send(m));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const text = () => host?.textContent ?? "";
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
};
const button = (label: string): HTMLElement | null =>
  host?.querySelector<HTMLElement>(`button[aria-label="${label}"]`) ?? null;

describe("planner page (032 T020)", () => {
  it("says it is ready and shows the skeleton while it loads", async () => {
    const h = installHarness();
    await mount(h, FIRST_LOAD);
    expect(h.posted[0]).toEqual({ type: "ready" });
    expect(host?.querySelector('[aria-label="Loading the release"]')).not.toBeNull();
  });

  it("draws the lanes, the groups and the footer once the plan arrives", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    expect(host?.querySelector('[aria-label="Loading the release"]')).toBeNull();
    expect(text()).toContain("Release planner");
    expect(text()).toContain("Release 3");
    expect(host?.querySelector('[data-lane="Team A"]')).not.toBeNull();
    expect(host?.querySelector('[data-lane="Team B"]')).not.toBeNull();
    expect(text()).toContain("Checkout revamp");
    expect(text()).toContain("Release 3 · 12 items");
  });

  it("marks the day work must end by on the release strip (043/FR-010)", async () => {
    const h = installHarness();
    const model = planModelOf(ONE_CADENCE);
    await mount(h, [planModelMessage({ ...model, workEndsBy: TODAY + 30 })]);
    expect(text()).toContain("work ends by Jan 9");
    await act(async () => h.send(planModelMessage(model)));
    expect(text()).not.toContain("work ends by");
  });

  it("draws a team that was not read as a lane that says why", async () => {
    const h = installHarness();
    await mount(h, NOT_READ);
    expect(host?.querySelector('[data-lane="Team E"]')).not.toBeNull();
    expect(text()).toContain("Team E was not read: its backlog could not be loaded.");
  });

  it("unfolds a group to show its cards", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    const before = host!.querySelectorAll('[data-tip="feature"]').length;
    await click(host!.querySelector('[data-tip="epic"]'));
    expect(host!.querySelectorAll('[data-tip="feature"]').length).toBeGreaterThan(before);
  });

  it("has one header row for one cadence and two for a 2 and a 3 week team", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    // The axis draws one `data-row` per sprint row (a cadence).
    const rows = () => host!.querySelectorAll("[data-row]").length;
    const one = rows();
    expect(one).toBeGreaterThan(0);
    await act(async () => root?.unmount());
    host?.remove();
    await mount(installHarness(), TWO_CADENCES);
    expect(rows()).toBe(one + 1);
    expect(text()).toContain("Sprint 1");
    expect(text()).toContain("Iteration 1");
  });

  it("the release button asks the host to choose a release", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    await click([...host!.querySelectorAll("button")].find((b) => b.textContent === "Release 3"));
    expect(h.posted).toContainEqual({ type: "chooseRelease" });
  });

  it("a switch of the options posts setOptions with that option", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    await click(button("View options"));
    // The Capacity settings open from the Capacity planner only.
    const panel = document.querySelector('[role="dialog"][aria-label="View options"]');
    expect(panel!.textContent).not.toContain("Capacity");
    expect(panel!.textContent).not.toContain("Settings…");
    await click(
      [...document.querySelectorAll("label")]
        .filter((l) => l.textContent === "Hide title prefixes")
        .map((l) => document.getElementById(l.htmlFor))[0],
    );
    expect(h.posted).toContainEqual({
      type: "setOptions",
      options: [{ name: "hideTitlePrefixes", value: true }],
    });
  });

  it("View options has no Capacity row", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    await click(button("View options"));
    const panel = document.querySelector('[role="dialog"][aria-label="View options"]');
    expect(panel!.textContent).not.toContain("Capacity");
  });

  it("the legend and the options toggle, close on Escape and outside, and one is open at a time", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    const open = () =>
      [...document.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute("aria-label"));
    await click(button("Legend"));
    await vi.waitFor(() => expect(open()).toEqual(["Legend"]));
    await click(button("Legend"));
    await vi.waitFor(() => expect(open()).toEqual([]));
    await click(button("Legend"));
    await click(button("View options"));
    await vi.waitFor(() => expect(open()).toEqual(["View options"]));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(open()).toEqual([]));
    expect(document.activeElement).toBe(button("View options"));
    await click(button("Legend"));
    await userEvent.click(document.body, { position: { x: 3, y: 3 } });
    await vi.waitFor(() => expect(open()).toEqual([]));
  });

  it("the id of an item card posts openItem", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    await click(host!.querySelector('[data-tip="epic"]'));
    await click(host!.querySelector('[data-tip="feature"]'));
    const badge = host!.querySelector<HTMLElement>(
      '[data-tip="item"] button, [data-tip="item"] [role="button"]',
    );
    await click(badge);
    expect(h.posted.some((m) => (m as { type: string }).type === "openItem")).toBe(true);
  });

  it("Refresh posts refresh and the error line offers Retry", async () => {
    const h = installHarness();
    await mount(h, ERROR);
    expect(text()).toContain("could not be read");
    await click([...host!.querySelectorAll("button")].find((b) => b.textContent === "Retry"));
    expect(h.posted).toContainEqual({ type: "refresh" });
  });

  it("Today is always in the corner and brings today back into view", async () => {
    MotionGlobalConfig.skipAnimations = true;
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    const scroll = host!.querySelector<HTMLElement>(".pl-scroll")!;
    for (let i = 0; i < 3; i++) await click(button("Zoom in (Ctrl + wheel)"));
    const today = button("Scroll to today") as HTMLButtonElement;
    expect(today.disabled).toBe(false);
    await click(today);
    const at = scroll.scrollLeft;
    await act(async () => {
      scroll.scrollLeft = 5000;
    });
    expect(scroll.scrollLeft).not.toBe(at);
    await click(today);
    await vi.waitFor(() => expect(scroll.scrollLeft).toBe(at));
    MotionGlobalConfig.skipAnimations = false;
  });

  it("shows the hand over the days, not over the pinned column", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    const scroll = host!.querySelector<HTMLElement>(".pl-scroll")!;
    expect(getComputedStyle(scroll).cursor).toBe("grab");
    const cells = [...scroll.querySelectorAll("[data-pinned]")];
    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) expect(getComputedStyle(cell).cursor).not.toBe("grab");
  });

  it("Today is disabled when the release does not hold today", async () => {
    const h = installHarness();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App today={TODAY + 3000} />));
    for (const m of ONE_CADENCE) await act(async () => h.send(m));
    const today = button("Today is outside the dates shown") as HTMLButtonElement;
    expect(today.disabled).toBe(true);
  });

  it("fold and unfold work one level at a time: lanes, groups, cards", async () => {
    MotionGlobalConfig.skipAnimations = true;
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    const count = (selector: string) => host!.querySelectorAll(selector).length;
    const cards = () => count('[data-tip="feature"]');
    const items = () => count('[data-tip="item"]');
    const groups = () => count('[data-tip="epic"]');
    const fold = () => button("Fold one level") as HTMLButtonElement;
    const unfold = () => button("Unfold one level") as HTMLButtonElement;
    const all = groups();

    // All folded but the lanes: there is one level to close.
    expect([cards(), items()]).toEqual([0, 0]);
    await click(unfold());
    expect(cards()).toBeGreaterThan(0);
    expect(items()).toBe(0);
    await click(unfold());
    expect(items()).toBeGreaterThan(0);
    expect(unfold().disabled).toBe(true);

    await click(fold());
    expect(items()).toBe(0);
    expect(cards()).toBeGreaterThan(0);
    await click(fold());
    expect(cards()).toBe(0);
    expect(groups()).toBe(all);
    await click(fold());
    expect(groups()).toBe(0);
    expect(fold().disabled).toBe(true);
    await click(unfold());
    expect(groups()).toBe(all);
    MotionGlobalConfig.skipAnimations = false;
  });

  it("Compact rows is on at first and switches off and on", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    const toggle = () => button("Compact rows")!;
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    await click(toggle());
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    await click(toggle());
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
  });

  it("the header zoom writes its percent, stops at its limits and resets to 100 %", async () => {
    const h = installHarness();
    await mount(h, ONE_CADENCE);
    const zoom = () => host!.querySelector('[role="group"][aria-label="Zoom"]')!.textContent;
    const out = () => button("Zoom out (Ctrl + wheel)") as HTMLButtonElement;
    const into = () => button("Zoom in (Ctrl + wheel)") as HTMLButtonElement;
    const reset = () => button("Reset zoom (100 %)") as HTMLButtonElement;
    expect(zoom()).toBe("100 %");
    expect(reset().disabled).toBe(true);
    await click(into());
    expect(zoom()).toBe("150 %");
    while (!into().disabled) await click(into());
    expect(zoom()).toBe("300 %");
    await click(reset());
    expect(zoom()).toBe("100 %");
    while (!out().disabled) await click(out());
    expect(zoom()).toBe("38 %");
  });

  describe("edit plan: drag, drop and the dialog (032 T027)", () => {
    /** Opens the first group and card of Team A so its items are drawn; returns the card of "Validate the address". */
    async function openItems(h: Harness) {
      await mount(h, ONE_CADENCE);
      await click(host!.querySelector('[data-tip="epic"]'));
      await click(host!.querySelector('[data-tip="feature"]'));
      const card = host!.querySelector<HTMLElement>('[data-tip="item"][data-id="104"]');
      expect(card).not.toBeNull();
      return card!;
    }

    /** A drag of the card to `weeks` weeks after the release start, in the lane of Team A (the page of the test is narrow: stay near the left). */
    async function dragTo(card: HTMLElement, weeks: number, release = true) {
      const lane = host!.querySelector<HTMLElement>('[data-lane="Team A"]')!;
      const point = () => {
        const left = lane.parentElement!.getBoundingClientRect().left;
        return {
          x: left + 200 + weeks * 80 + 40,
          y: lane.getBoundingClientRect().top + 8,
        };
      };
      const from = card.getBoundingClientRect();
      const down = { bubbles: true, button: 0, clientX: from.left + 20, clientY: from.top + 6 };
      await act(async () => card.dispatchEvent(new PointerEvent("pointerdown", down)));
      const to = point();
      for (const p of [{ x: from.left + 40, y: from.top + 20 }, to])
        await act(async () =>
          window.dispatchEvent(
            new PointerEvent("pointermove", { bubbles: true, clientX: p.x, clientY: p.y }),
          ),
        );
      if (release)
        await act(async () =>
          window.dispatchEvent(
            new PointerEvent("pointerup", { bubbles: true, clientX: to.x, clientY: to.y }),
          ),
        );
    }

    it("locked: a card cannot be dragged and nothing is posted", async () => {
      const h = installHarness();
      const card = await openItems(h);
      await dragTo(card, 1);
      // The click that follows the drag, which the page swallows (059/FR-011).
      await click(card);
      expect(host!.querySelector('[data-testid="drag-ghost"]')).toBeNull();
      expect(h.posted.some((m) => (m as { type: string }).type === "drop")).toBe(false);
    });

    it("Edit plan posts unlock and follows lockState", async () => {
      const h = installHarness();
      await mount(h, ONE_CADENCE);
      const lock = host!.querySelector<HTMLButtonElement>('[data-testid="edit-lock"]')!;
      await click(lock);
      expect(h.posted).toContainEqual({ type: "unlock" });
      await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
      expect(text()).toContain("Editing the plan");
      await click(lock);
      expect(h.posted).toContainEqual({ type: "lock" });
    });

    it("unlocked: the sprint under the card is highlighted and the drop posts drop", async () => {
      const h = installHarness();
      const card = await openItems(h);
      await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
      await dragTo(card, 1, false);
      expect(host!.querySelector('[data-testid="drag-ghost"]')).not.toBeNull();
      expect(host!.querySelector('[data-testid="drop-zone"]')).not.toBeNull();
      expect(text()).toMatch(/Drop: Sprint \d · 10 wd/);
      await act(async () => window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })));
      const drop = h.posted.find((m) => (m as { type: string }).type === "drop") as
        | { id: number; lane: string; day: number }
        | undefined;
      expect(drop).toMatchObject({ type: "drop", id: 104, lane: "Team A" });
      // The click that follows a drop is swallowed for a moment.
      await act(async () => new Promise((r) => setTimeout(r, 80)));
    });

    /** Shift + click on a card. */
    const shiftClick = async (el: Element) =>
      act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })));

    it("Shift + click picks cards, a plain click and Esc let them go (033 FR-009)", async () => {
      const h = installHarness();
      const first = await openItems(h);
      const second = [...host!.querySelectorAll<HTMLElement>('[data-tip="item"]')].find(
        (el) => el !== first,
      )!;
      await shiftClick(first);
      await shiftClick(second);
      expect(host!.querySelectorAll('[data-tip="item"][aria-selected="true"]')).toHaveLength(2);
      await shiftClick(second);
      expect(host!.querySelectorAll('[data-tip="item"][aria-selected="true"]')).toHaveLength(1);
      await act(async () =>
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
      );
      expect(host!.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
      await shiftClick(first);
      await click(first);
      expect(host!.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
    });

    it("unlocked: a picked card drags all of them: +N, dashed places, dropSeveral", async () => {
      const h = installHarness();
      const first = await openItems(h);
      const second = [...host!.querySelectorAll<HTMLElement>('[data-tip="item"]')].find(
        (el) => el !== first,
      )!;
      await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
      await shiftClick(first);
      await shiftClick(second);
      await dragTo(first, 1, false);
      expect(host!.querySelector('[data-testid="drag-ghost"]')?.textContent).toContain("+1");
      expect(host!.querySelectorAll('[data-tip="item"][class*="dragSource"]')).toHaveLength(2);
      await act(async () => window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })));
      const drop = h.posted.find((m) => (m as { type: string }).type === "dropSeveral") as
        | { ids: number[]; day: number }
        | undefined;
      expect(drop?.ids).toEqual([Number(first.dataset["id"]), Number(second.dataset["id"])]);
      await act(async () => new Promise((r) => setTimeout(r, 80)));
    });

    it("unlocked: a Feature card dragged to a later sprint shows the shift and posts dropFeature", async () => {
      const h = installHarness();
      await openItems(h);
      await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
      const feature = host!.querySelector<HTMLElement>('[data-tip="feature"]')!;
      await dragTo(feature, 2, false);
      expect(host!.querySelector('[data-testid="drop-zone"]')).not.toBeNull();
      expect(text()).toMatch(/Shift \+\d sprints? · Sprint \d/);
      await act(async () => window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })));
      const drop = h.posted.find((m) => (m as { type: string }).type === "dropFeature") as
        | { featureId: number; lane: string; grabDay: number; day: number }
        | undefined;
      expect(drop).toMatchObject({ type: "dropFeature", lane: "Team A" });
      expect(drop!.day).toBeGreaterThan(drop!.grabDay);
      await act(async () => new Promise((r) => setTimeout(r, 80)));
    });

    it("unlocked: a Feature card dropped on the sprint it came from is refused and posts nothing", async () => {
      const h = installHarness();
      await openItems(h);
      await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
      const feature = host!.querySelector<HTMLElement>('[data-tip="feature"]')!;
      const from = feature.getBoundingClientRect();
      await act(async () =>
        feature.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            clientX: from.left + 20,
            clientY: from.top + 6,
          }),
        ),
      );
      await act(async () =>
        window.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            clientX: from.left + 30,
            clientY: from.top + 10,
          }),
        ),
      );
      expect(text()).toMatch(/another sprint/i);
      await act(async () => window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })));
      expect(h.posted.some((m) => (m as { type: string }).type === "dropFeature")).toBe(false);
      await act(async () => new Promise((r) => setTimeout(r, 80)));
    });

    it("unlocked: a mouse drag of a card does not pan the board", async () => {
      const h = installHarness();
      const card = await openItems(h);
      await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
      const from = card.getBoundingClientRect();
      const at = (dx: number, dy: number) => ({
        bubbles: true,
        button: 0,
        pointerType: "mouse",
        clientX: from.left + 20 + dx,
        clientY: from.top + 6 + dy,
      });
      // A synthetic pointer cannot be captured: let the pan start as it would with a real mouse.
      const capture = vi
        .spyOn(Element.prototype, "setPointerCapture")
        .mockImplementation(() => undefined);
      try {
        await act(async () => card.dispatchEvent(new PointerEvent("pointerdown", at(0, 0))));
        for (const d of [20, 60])
          await act(async () => card.dispatchEvent(new PointerEvent("pointermove", at(d, d))));
      } finally {
        capture.mockRestore();
      }
      expect(host!.querySelector("[data-panning]")).toBeNull();
      expect(host!.querySelector('[data-testid="drag-ghost"]')).not.toBeNull();
      await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
      await act(async () => window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })));
      await act(async () => new Promise((r) => setTimeout(r, 80)));
    });

    it("Escape cancels the drag: no drop is posted", async () => {
      const h = installHarness();
      const card = await openItems(h);
      await act(async () => h.send({ type: "lockState", locked: false }));
      await dragTo(card, 1, false);
      await act(async () =>
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
      );
      expect(host!.querySelector('[data-testid="drag-ghost"]')).toBeNull();
      expect(h.posted.some((m) => (m as { type: string }).type === "drop")).toBe(false);
    });

    describe("new links (034 T007)", () => {
      const types = (h: Harness) => h.posted.map((m) => (m as { type: string }).type);
      const handleOf = (card: HTMLElement) => card.querySelector<HTMLElement>("[data-link-handle]");
      /** Presses the handle of `card`, moves to the centre of `over` and, with `release`, lets go there. */
      async function linkTo(card: HTMLElement, over: HTMLElement, release = true) {
        const from = handleOf(card)!.getBoundingClientRect();
        const to = over.getBoundingClientRect();
        const point = { x: to.left + to.width / 2, y: to.top + to.height / 2 };
        await act(async () =>
          handleOf(card)!.dispatchEvent(
            new PointerEvent("pointerdown", {
              bubbles: true,
              button: 0,
              clientX: from.left + 2,
              clientY: from.top + 2,
            }),
          ),
        );
        await act(async () =>
          window.dispatchEvent(
            new PointerEvent("pointermove", { bubbles: true, clientX: point.x, clientY: point.y }),
          ),
        );
        if (release)
          await act(async () =>
            window.dispatchEvent(
              new PointerEvent("pointerup", { bubbles: true, clientX: point.x, clientY: point.y }),
            ),
          );
      }
      const otherItem = (card: HTMLElement) =>
        [...host!.querySelectorAll<HTMLElement>('[data-tip="item"]')].find((el) => el !== card)!;
      const offers = (from: number, to: number): PlannerHostMessage => ({
        type: "linkOffers",
        from,
        to,
        offers: [
          { link: { kind: "dependency", first: from, then: to } },
          { link: { kind: "related", a: from, b: to } },
        ],
      });

      it("locked: the cards have no handle", async () => {
        const h = installHarness();
        const card = await openItems(h);
        expect(handleOf(card)).toBeNull();
      });

      it("unlocked: a drag from the handle onto another card lights it, posts linkDrop and hides the hover and the handles", async () => {
        const h = installHarness();
        const card = await openItems(h);
        await act(async () => h.send({ type: "lockState", locked: false }));
        const other = otherItem(card);
        await linkTo(card, other, false);
        expect(other.hasAttribute("data-link-target")).toBe(true);
        expect(host!.querySelector(".pl-scroll")?.hasAttribute("data-dragging")).toBe(true);
        expect(handleOf(other)!.parentElement!.className).toMatch(/linkHandleHidden/);
        await act(async () =>
          window.dispatchEvent(
            new PointerEvent("pointerup", {
              bubbles: true,
              clientX: other.getBoundingClientRect().left + 10,
              clientY: other.getBoundingClientRect().top + 10,
            }),
          ),
        );
        expect(h.posted).toContainEqual({
          type: "linkDrop",
          from: 104,
          to: Number(other.dataset["id"]),
        });
        expect(other.hasAttribute("data-link-target")).toBe(false);
        // The card move drag did not start.
        expect(types(h)).not.toContain("drop");
      });

      it("Esc during the drag posts nothing; a drop on the empty board ends the drag", async () => {
        const h = installHarness();
        const card = await openItems(h);
        await act(async () => h.send({ type: "lockState", locked: false }));
        await linkTo(card, otherItem(card), false);
        await act(async () =>
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
        );
        expect(host!.querySelector("[data-link-target]")).toBeNull();
        await linkTo(card, host!.querySelector<HTMLElement>("header, .pl-head")!);
        expect(types(h)).not.toContain("linkDrop");
        expect(types(h)).not.toContain("cancelLink");
      });

      it("linkOffers opens the link card; a kind posts linkWrite; null closes it", async () => {
        const h = installHarness();
        const card = await openItems(h);
        await act(async () => h.send({ type: "lockState", locked: false }));
        const other = otherItem(card);
        const to = Number(other.dataset["id"]);
        await act(async () => h.send(offers(104, to)));
        expect(document.querySelector('[role="dialog"][aria-label^="Link #104"]')).not.toBeNull();
        // While it is open no new link starts.
        expect(handleOf(card)).toBeNull();
        await click(
          [...document.querySelectorAll("button")].find((b) => b.textContent === "Related link"),
        );
        expect(h.posted).toContainEqual({
          type: "linkWrite",
          link: { kind: "related", a: 104, b: to },
        });
        await act(async () => h.send({ type: "linkOffers", from: 104, to, offers: null }));
        expect(document.querySelector('[role="dialog"][aria-label^="Link #104"]')).toBeNull();
      });

      it("Esc on the open link card posts cancelLink and closes it", async () => {
        const h = installHarness();
        const card = await openItems(h);
        await act(async () => h.send({ type: "lockState", locked: false }));
        const to = Number(otherItem(card).dataset["id"]);
        await act(async () => h.send(offers(104, to)));
        await userEvent.keyboard("{Escape}");
        await vi.waitFor(() =>
          expect(document.querySelector('[role="dialog"][aria-label^="Link #104"]')).toBeNull(),
        );
        expect(h.posted.filter((m) => (m as { type?: string }).type === "cancelLink")).toHaveLength(
          1,
        );
      });

      it("a press outside leaves the open link card where it is", async () => {
        const h = installHarness();
        const card = await openItems(h);
        await act(async () => h.send({ type: "lockState", locked: false }));
        const to = Number(otherItem(card).dataset["id"]);
        await act(async () => h.send(offers(104, to)));
        await userEvent.click(host!.querySelector<HTMLElement>("header, .pl-head")!);
        expect(document.querySelector('[role="dialog"][aria-label^="Link #104"]')).not.toBeNull();
        expect(h.posted.filter((m) => (m as { type?: string }).type === "cancelLink")).toHaveLength(
          0,
        );
      });
    });

    it("Changes opens under its button, toggles, closes on Escape (focus back) and on a press outside", async () => {
      const h = installHarness();
      await openItems(h);
      await act(async () =>
        h.send({
          type: "changes",
          groups: [
            {
              id: "g1",
              at: Date.now(),
              title: "Move Validate the address",
              lines: [{ id: 104, field: "Iteration", old: "Sprint 2", new: "Sprint 3", rev: 2 }],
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
      await userEvent.click(host!.querySelector<HTMLElement>("header, .pl-head")!);
      await vi.waitFor(() => expect(panel()).toBeNull());
    });

    it("a moveDialog is confirmed with confirmMove and cancelled with cancelMove", async () => {
      const h = installHarness();
      await mount(h, ONE_CADENCE);
      const dialog = {
        type: "moveDialog" as const,
        dialog: {
          itemId: 104,
          title: "Move Validate the address",
          lines: [{ label: "Iteration", text: "Sprint 2 to Sprint 3", tone: "plain" as const }],
        },
      };
      await act(async () => h.send(dialog));
      expect(document.querySelector('[role="dialog"]')).not.toBeNull();
      await click([...document.querySelectorAll("button")].find((b) => b.textContent === "Move"));
      expect(h.posted).toContainEqual({ type: "confirmMove" });
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      await act(async () => h.send(dialog));
      await click([...document.querySelectorAll("button")].find((b) => b.textContent === "Cancel"));
      expect(h.posted).toContainEqual({ type: "cancelMove" });
    });

    it("after a write the plan of the reload slides the moved card, which stays pending until then", async () => {
      const h = installHarness();
      const card = await openItems(h);
      const [loaded, old] = ONE_CADENCE as [PlannerHostMessage, PlannerHostMessage];
      const oldPlan = planModelOf(ONE_CADENCE);
      const span = oldPlan.plan.items.find((i) => i.id === 106)!.span!;
      const moved = planModelMessage({
        ...oldPlan,
        plan: {
          ...oldPlan.plan,
          items: oldPlan.plan.items.map((i) => (i.id === 104 ? { ...i, span } : i)),
        },
      });
      const animate = vi.spyOn(Element.prototype, "animate");
      const skip = MotionGlobalConfig.skipAnimations;
      MotionGlobalConfig.skipAnimations = false;
      try {
        await act(async () => h.send({ type: "pending", ids: [104] }));
        await act(async () => h.send({ type: "pending", ids: [] }));
        // The reload: the old plan while it loads, then the new one.
        await act(async () => h.send({ type: "loading", loading: true }));
        await act(async () => h.send(old));
        // A reload takes longer than the slide.
        await act(() => new Promise((r) => setTimeout(r, 600)));
        await act(async () => h.send(loaded));
        const flips = () =>
          animate.mock.contexts.filter((el) => el === card.closest("[data-flip]")).length;
        expect(flips()).toBe(0);
        // Still waiting for the reload: the card keeps its pending mark.
        expect(card.getAttribute("aria-busy")).toBe("true");
        await act(async () => h.send(moved));
        expect(flips()).toBe(1);
        expect(card.getAttribute("aria-busy")).toBeNull();
      } finally {
        MotionGlobalConfig.skipAnimations = skip;
        animate.mockRestore();
      }
    });

    it("pending marks the card, writeProgress the footer, changes opens the log with Undo", async () => {
      const h = installHarness();
      const card = await openItems(h);
      await act(async () => h.send({ type: "lockState", locked: false }));
      await act(async () => h.send({ type: "pending", ids: [104] }));
      await act(async () => h.send({ type: "writeProgress", group: "g1", done: 1, total: 3 }));
      expect(card.getAttribute("aria-busy")).toBe("true");
      expect(text()).toContain("Writing · 1 of 3…");
      await act(async () => h.send({ type: "pending", ids: [] }));
      await act(async () =>
        h.send({
          type: "changes",
          groups: [
            {
              id: "g1",
              at: Date.now(),
              title: "Move Validate the address",
              lines: [{ id: 104, field: "Iteration", old: "Sprint 2", new: "Sprint 3", rev: 2 }],
              state: "applied",
            },
          ],
        }),
      );
      await click(
        button("Changes") ??
          [...host!.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Changes")),
      );
      expect(
        document.querySelector('[aria-label="Changes written by the planner"]'),
      ).not.toBeNull();
      await click([...document.querySelectorAll("button")].find((b) => b.textContent === "Undo"));
      expect(h.posted).toContainEqual({ type: "undo", group: "g1" });
    });

    it("showChanges before the groups waits for the button; the move dialog leaves the popover open", async () => {
      const h = installHarness();
      await openItems(h);
      const panel = () => document.querySelector('[aria-label="Changes written by the planner"]');
      await act(async () => h.send({ type: "showChanges" }));
      expect(panel()).toBeNull();
      const line = { id: 104, field: "Iteration", old: "Sprint 2", new: "Sprint 3", rev: 2 };
      await act(async () =>
        h.send({
          type: "changes",
          groups: [{ id: "g1", at: Date.now(), title: "Move", lines: [line], state: "applied" }],
        }),
      );
      await vi.waitFor(() => expect(panel()).not.toBeNull());
      const trigger = [...host!.querySelectorAll("button")].find((b) =>
        b.textContent?.startsWith("Changes"),
      )!;
      // The window is narrow here, so the popover may shift sideways: what counts is that it hangs under the button.
      await vi.waitFor(() => {
        const gap = panel()!.getBoundingClientRect().top - trigger.getBoundingClientRect().bottom;
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThan(12);
      });
      for (const [name, sent] of [
        ["Move", "confirmMove"],
        ["Cancel", "cancelMove"],
      ] as const) {
        await act(async () =>
          h.send({
            type: "moveDialog",
            dialog: { itemId: 104, title: "Undo the move", lines: [] },
          }),
        );
        const pick = () =>
          [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
        await vi.waitFor(() => expect(pick()).toBeDefined());
        await userEvent.click(pick());
        expect(h.posted).toContainEqual({ type: sent });
        await act(() => new Promise((r) => setTimeout(r, 300)));
        expect(panel()).not.toBeNull();
      }
    });
  });
});

describe("planner arrows (032 T030)", () => {
  const unfoldAll = async () => {
    for (const kind of ["epic", "feature"])
      for (const el of host!.querySelectorAll<HTMLElement>(`[data-tip="${kind}"]`)) await click(el);
  };

  it("draws a red late arrow from Team A to Team C, across two cadences", async () => {
    const h = installHarness();
    await mount(h, LINKED);
    await unfoldAll();
    const arrow = host!.querySelector<SVGGElement>('[data-arrow="104>303"]');
    expect(arrow?.dataset.kind).toBe("late");
    const stroke = getComputedStyle(arrow!.querySelector("path")!).stroke;
    const probe = document.createElement("span");
    probe.style.color = "var(--danger)";
    host!.append(probe);
    expect(stroke).toBe(getComputedStyle(probe).color);
    // faint at rest
    expect(Number(getComputedStyle(arrow!).opacity)).toBeLessThan(0.5);
  });

  it("brings an arrow to full strength when one of its cards is hovered", async () => {
    const h = installHarness();
    await mount(h, LINKED);
    await unfoldAll();
    const arrow = host!.querySelector<SVGGElement>('[data-arrow="103>105"]');
    expect(arrow).not.toBeNull();
    await act(async () =>
      host!
        .querySelector('[data-tip="item"][data-id="103"]')!
        .dispatchEvent(new PointerEvent("pointerover", { bubbles: true })),
    );
    expect(Number(getComputedStyle(arrow!).opacity)).toBe(1);
  });

  it("unfolds a closed Feature from the arrow into it, and rolls up folded Epics", async () => {
    const h = installHarness();
    await mount(h, LINKED);
    expect(host!.querySelector('[data-arrow-layer] button[title*="link"]')).not.toBeNull();
    for (const el of host!.querySelectorAll<HTMLElement>('[data-tip="epic"]')) await click(el);
    const label = host!.querySelector<HTMLElement>(
      '[data-arrow-layer] button[title*="click to unfold"]',
    );
    expect(label).not.toBeNull();
    const before = host!.querySelectorAll('[data-tip="item"]').length;
    await click(label);
    expect(host!.querySelectorAll('[data-tip="item"]').length).toBeGreaterThan(before);
  });

  it("locked: no link takes the right click (034 T010)", async () => {
    const h = installHarness();
    await mount(h, LINKED);
    await unfoldAll();
    expect(host!.querySelector("path[data-link-line]")).toBeNull();
  });

  it("writes the link menu context on arrows and tags, none on roll-ups (034)", async () => {
    const h = installHarness();
    await mount(h, LINKED);
    await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
    await unfoldAll();
    const hit = host!.querySelector<SVGPathElement>('path[data-link-line="dependency"]');
    expect(hit).not.toBeNull();
    const context = JSON.parse(hit!.dataset.vscodeContext ?? "null") as Record<string, unknown>;
    expect(Object.keys(context).sort()).toEqual(
      ["linkA", "linkB", "linkFrom", "linkTo", "planEditing", "plannerLink"].sort(),
    );
    expect(context.plannerLink).toBe("dependency");
    expect(context.planEditing).toBe(true);
  });

  it("writes no link context on a roll-up", async () => {
    const h = installHarness();
    await mount(h, LINKED);
    const roll = host!.querySelector<HTMLElement>('[data-arrow-layer] button[title*="link"]');
    expect(roll).not.toBeNull();
    expect(roll!.dataset.vscodeContext).toBeUndefined();
    expect(roll!.dataset.linkLine).toBeUndefined();
  });

  describe("Suggestions: dismiss and split (043/FR-009, FR-016)", () => {
    const card = (n: number) =>
      host!.querySelector<HTMLElement>(`article[aria-label="Suggestion ${String(n)}"]`);
    const named = (root: ParentNode, selector: string, name: string) =>
      [...root.querySelectorAll<HTMLElement>(selector)].find((el) =>
        el.textContent?.startsWith(name),
      );
    async function openCard(h: Harness, list: PlannerHostMessage) {
      await mount(h, [...LINKED, list]);
      await click(host!.querySelector('button[data-tool="suggestions"]'));
      await click(card(1)?.querySelector("button"));
    }

    it("the card's menu dismisses the previewed card, and the foot counts it", async () => {
      const h = installHarness();
      await openCard(h, SUGGESTIONS);
      const pick = h.posted.find((m) => (m as { type: string }).type === "selectSuggestion");
      await act(async () => h.send(suggestionAnswer((pick as { seq: number }).seq)));
      expect(host!.querySelector("[data-preview]")).not.toBeNull();
      await act(async () => userEvent.click(named(card(1)!, "button", "Dismiss")!));
      await act(async () => userEvent.click(named(document.body, '[role="menuitem"]', "Not now")!));
      expect(h.posted).toContainEqual({
        type: "dismissSuggestion",
        key: "dependency:104>303",
        verdict: "notNow",
      });
      const left = SUGGESTIONS.items.slice(1).map((s) => ({ ...s, n: 1 }));
      await act(async () =>
        h.send({ ...SUGGESTIONS, items: left, stats: { applied: 3, notNow: 2, wrong: 0 } }),
      );
      expect(host!.querySelector("[data-preview]")).toBeNull();
      expect(card(2)).toBeNull();
      expect(text()).toContain('you applied 3 of 5 · dismissed 2 as "not now"');
    });

    it("Open Split… asks the host, once the plan is unlocked", async () => {
      const h = installHarness();
      await openCard(h, FIT_SUGGESTIONS);
      expect(named(card(1)!, "button", "Edit plan to split")).toHaveProperty("disabled", true);
      await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
      await click(named(card(1)!, "button", "Open Split…"));
      expect(h.posted).toContainEqual({ type: "suggestionSecondary", key: "fit:101" });
    });
  });
});
