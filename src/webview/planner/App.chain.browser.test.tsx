import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { PlannerHostMessage, PlannerModel } from "../plannerProtocol.ts";
import { App } from "./App.tsx";
import { ONE_CADENCE, planModelMessage, planModelOf, TODAY, withLinks } from "./fixtures.ts";

// The chain on the Release planner in a real browser (042 US2).

let root: Root | undefined;
let host: HTMLDivElement | undefined;

/** 104 waits for 206 (planned later: wrong order) and for 999 (not held); 106 and 205 wait for it. */
const LINKS = withLinks(ONE_CADENCE, [
  [206, 104],
  [999, 104],
  [104, 106],
  [104, 205],
]);
/** Team A's first Epic and Feature are open: 104 is drawn. */
const SAVED = { open: [101], groupsOpen: [100] };

const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));
async function until(check: () => void): Promise<void> {
  for (let tries = 0; ; tries++) {
    try {
      check();
      return;
    } catch (error) {
      if (tries > 80) throw error;
      await wait(25);
    }
  }
}

async function mount(h: Harness, messages: PlannerHostMessage[] = LINKS) {
  host = document.createElement("div");
  host.style.width = "700px";
  host.style.height = "600px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App today={TODAY} />));
  for (const m of messages) await act(async () => h.send(m));
}
async function unmount() {
  await act(async () => root?.unmount());
  host?.remove();
}
afterEach(unmount);

const q = (selector: string) => host!.querySelector<HTMLElement>(selector);
const box = () => q('input[aria-label="Find a work item by id, title or person"]')!;
const chip = () => q('[role="search"] [title^="Chain of"]')?.title;
const card = (id: number) => q(`.pl-scroll [data-id="${String(id)}"][data-tip="item"]`);
const lit = () =>
  [...host!.querySelectorAll<HTMLElement>('.pl-scroll [data-tip="item"][data-lit]')]
    .map((el) => Number(el.dataset["id"]))
    .sort((a, b) => a - b);
const click = async (el: Element | null | undefined, init: MouseEventInit = {}) => {
  expect(el).toBeTruthy();
  await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true, ...init })));
};
const laneToggle = (team: string) =>
  [...host!.querySelectorAll<HTMLElement>(`[data-lane="${team}"] button[aria-expanded]`)][0];
const picked = () =>
  [...host!.querySelectorAll<HTMLElement>('.pl-scroll [aria-selected="true"]')]
    .map((el) => Number(el.dataset["id"]))
    .sort((a, b) => a - b);
const esc = () =>
  act(async () =>
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
  );
const type = async (text: string) => {
  await act(async () => userEvent.fill(box(), text));
  await wait(250);
};
const chain = async () => {
  await click(card(104));
  await until(() => expect(lit()).toEqual([104, 106, 205, 206]));
};
/** The chain's own lines in the hover card, once it shows. */
async function hover(id: number): Promise<HTMLElement> {
  // The pointer may rest where the last test left it: leave first, so the card sees it come in.
  await act(async () => userEvent.hover(box()));
  await act(async () => userEvent.hover(card(id)!.querySelector('[class*="title"]')!));
  await until(() => expect(document.querySelector("[data-hover-popover]")).not.toBeNull());
  return document.querySelector<HTMLElement>("[data-hover-popover]")!;
}

describe("the chain on the Release planner (042 US2)", () => {
  it("opens and lights the direct links, without scrolling, and ends on a second click", async () => {
    const h = installHarness("dark", SAVED);
    await mount(h);
    expect(card(206)).toBeNull();
    const at = [q(".pl-scroll")!.scrollLeft, q(".pl-scroll")!.scrollTop];
    await chain();
    expect(chip()).toBe("Chain of #104");
    expect(card(104)!.parentElement!.hasAttribute("data-current")).toBe(true);
    expect([q(".pl-scroll")!.scrollLeft, q(".pl-scroll")!.scrollTop]).toEqual(at);
    const strengths = () =>
      [...host!.querySelectorAll<HTMLElement>("[data-arrow]")].map((el) => [
        el.getAttribute("data-ids")!.split(" ").includes("item:104"),
        el.dataset["strength"],
      ]);
    expect(strengths().length).toBeGreaterThan(0);
    for (const [touches, strength] of strengths())
      expect(strength).toBe(touches ? "lit" : "outside");
    await click(card(104));
    expect(chip()).toBeUndefined();
    expect(q("[data-finding]")).toBeNull();
    // The Epic and the Feature stay open.
    expect(card(106)).not.toBeNull();
  });

  it("is narrowed by text; Esc clears the text first, then the chain (scenario 1)", async () => {
    await mount(installHarness("dark", SAVED));
    await chain();
    await type("206");
    await until(() => expect(lit()).toEqual([206]));
    box().focus();
    await act(async () => userEvent.keyboard("{Escape}"));
    expect((box() as HTMLInputElement).value).toBe("");
    expect(chip()).toBe("Chain of #104");
    await act(async () => userEvent.keyboard("{Escape}"));
    expect(chip()).toBeUndefined();
  });

  it("picks with Shift + click, the first adding the chain's card; Esc ends both", async () => {
    await mount(installHarness("dark", SAVED));
    await chain();
    await click(card(105), { shiftKey: true });
    expect(picked()).toEqual([104, 105]);
    expect(chip()).toBe("Chain of #104");
    await esc();
    expect(picked()).toEqual([]);
    expect(chip()).toBeUndefined();
  });

  it("ends with the ×, a click on the empty board and another release", async () => {
    const h = installHarness("dark", SAVED);
    await mount(h);
    await chain();
    await click(q('button[aria-label="Clear the text, the filters and the chain"]'));
    expect(chip()).toBeUndefined();

    await chain();
    const area = q(".pl-scroll")!;
    const rect = area.getBoundingClientRect();
    const at = {
      bubbles: true,
      button: 0,
      pointerType: "mouse",
      clientX: rect.left + 300,
      clientY: rect.bottom - 30,
    };
    await act(async () => area.dispatchEvent(new PointerEvent("pointerdown", at)));
    await act(async () => area.dispatchEvent(new PointerEvent("pointerup", at)));
    expect(chip()).toBeUndefined();

    await chain();
    const model = planModelOf(LINKS);
    await act(async () =>
      h.send(
        planModelMessage({
          ...model,
          plan: { ...model.plan, release: { kind: "node", path: "Project\\Release 4" } },
        } as PlannerModel),
      ),
    );
    await until(() => expect(chip()).toBeUndefined());
  });

  it("leaves the id to the Details panel, and a drag shows no chain (scenario 3)", async () => {
    const h = installHarness("dark", SAVED);
    await mount(h);
    await click(card(104)!.querySelector("button"));
    expect(h.posted).toContainEqual({ type: "openItem", id: 104 });
    expect(chip()).toBeUndefined();

    await act(async () => h.send({ type: "lockState", locked: false, remainingMinutes: 10 }));
    const from = card(104)!.getBoundingClientRect();
    const at = (dx: number) => ({
      bubbles: true,
      button: 0,
      clientX: from.left + 20 + dx,
      clientY: from.top + from.height - 6,
    });
    await act(async () => card(104)!.dispatchEvent(new PointerEvent("pointerdown", at(0))));
    await act(async () => window.dispatchEvent(new PointerEvent("pointermove", at(40))));
    await act(async () => window.dispatchEvent(new PointerEvent("pointerup", at(40))));
    await click(card(104));
    expect(chip()).toBeUndefined();
  });

  it("goes to the item of a chain line and keeps the chain, over a reload too (scenario 2)", async () => {
    const h = installHarness("dark", SAVED);
    await mount(h);
    await chain();
    await type("104");
    await until(() => expect(lit()).toEqual([104]));
    const popover = await hover(104);
    expect(popover.textContent).toContain("#999 is not on this board");
    expect(popover.textContent).toContain("Click a line to go to it on the board");
    expect(popover.textContent).not.toContain("Details panel");
    expect(popover.querySelector('[data-chain-line="999"]')).toBeNull();
    const line = popover.querySelector<HTMLElement>('[data-chain-line="206"]')!;
    expect(line.title).toBe("Go to #206 on the board");
    const posted = h.posted.length;
    await click(line);
    await until(() => expect(card(206)?.hasAttribute("data-flash")).toBe(true));
    expect(chip()).toBe("Chain of #104");
    expect(h.posted.slice(posted)).toEqual([]);

    await unmount();
    h.reload();
    await mount(h);
    await until(() => expect(chip()).toBe("Chain of #104"));
  });

  it("opens a folded lane for a chain line with no search, and the lane can be folded again", async () => {
    await mount(installHarness("dark", { ...SAVED, foldedLanes: ["Team B"] }));
    const popover = await hover(104);
    expect(card(206)).toBeNull();
    await click(popover.querySelector('[data-chain-line="206"]'));
    await until(() => expect(card(206)?.hasAttribute("data-flash")).toBe(true));
    await click(laneToggle("Team B"));
    await until(() => expect(card(206)).toBeNull());
  });
});

// "Show in Release planner" (042/FR-014): the host's `focus`.
describe("focus from the host (042 US3)", () => {
  const show = (h: Harness, id: number, chain: boolean) =>
    act(async () => h.send({ type: "focus", id, chain }));
  const flashed = () => Number(q(".pl-scroll [data-flash]")?.getAttribute("data-id") ?? Number.NaN);
  const inView = (id: number) => {
    const area = q(".pl-scroll")!.getBoundingClientRect();
    const rect = card(id)?.getBoundingClientRect();
    return !!rect && rect.top >= area.top && rect.bottom <= area.bottom;
  };
  const chipText = () => q('[role="search"] [title^="#"]')?.title;

  it("shows a PBI's chain, clearing text and badges, and flashes it again when asked again", async () => {
    const h = installHarness("dark", { foldedLanes: ["Team A"] });
    await mount(h);
    await type("zz");
    await show(h, 104, true);
    await until(() => expect(flashed()).toBe(104));
    expect((box() as HTMLInputElement).value).toBe("");
    expect(chip()).toBe("Chain of #104");
    await until(() => expect(lit()).toEqual([104, 106, 205, 206]));

    // Scrolled away from it (a short view, at the bottom): asked again, the board goes back to it.
    host!.style.height = "400px";
    await wait(100);
    q(".pl-scroll [data-flash]")!.removeAttribute("data-flash");
    q(".pl-scroll")!.scrollTo({ top: 5000 });
    await wait(100);
    expect(inView(104)).toBe(false);
    await show(h, 104, true);
    await until(() => expect(flashed()).toBe(104));
    await until(() => expect(inView(104)).toBe(true));
  });

  it("lights a Feature alone, with a #id chip", async () => {
    const h = installHarness("dark", {});
    await mount(h);
    await show(h, 101, false);
    await until(() => expect(flashed()).toBe(101));
    expect(chipText()).toBe("#101");
    expect(chip()).toBeUndefined();
    expect(q('.pl-scroll [data-id="101"]')!.hasAttribute("data-lit")).toBe(true);
    expect(lit()).toEqual([]);
    await esc();
    expect(chipText()).toBeUndefined();
  });

  it("waits for the release posted with it, and keeps the focus there", async () => {
    const h = installHarness("dark", {});
    await mount(h, [{ type: "loading", loading: false }]);
    const other = planModelOf(LINKS);
    await act(async () => {
      h.send({ type: "focus", id: 104, chain: true });
    });
    await act(async () => {
      h.send(planModelMessage(other));
    });
    await until(() => expect(chip()).toBe("Chain of #104"));

    // Another release and the focus in one go: the old release's chain goes, the new one stays.
    await act(async () => {
      h.send(
        planModelMessage({
          ...other,
          plan: { ...other.plan, release: { kind: "node", path: "Project\\Release 4" } },
        } as PlannerModel),
      );
      h.send({ type: "focus", id: 206, chain: true });
    });
    await until(() => expect(chip()).toBe("Chain of #206"));
    await until(() => expect(flashed()).toBe(206));
    await wait(300);
    expect(chip()).toBe("Chain of #206");
  });
});
