import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { page } from "vitest/browser";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import "../tokens.css";
import "./page.css";
import type { CadenceSprint } from "../../core/planner/cadences.ts";
import { LABEL_W } from "../../core/planner/geometry.ts";
import { DragGhost } from "../components/DragLayer/DragLayer.tsx";
import { FOR_MOVE } from "../components/SprintDialog/fixtures.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import { App } from "./App.tsx";
import { ONE_CADENCE, TODAY } from "./fixtures.ts";
import { dropViewAt, parentView, type DropQuery } from "./usePlannerDrag.ts";

// Dropping on a projected sprint (040/FR-015, FR-017): the drop views, the label at the edge, and the dialog.

let root: Root | undefined;
const made: HTMLElement[] = [];

beforeAll(async () => {
  MotionGlobalConfig.skipAnimations = true;
  await page.viewport(1440, 900);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  made.splice(0).forEach((el) => el.remove());
});

const box = (style: Partial<CSSStyleDeclaration>, parent: HTMLElement = document.body) => {
  const el = document.createElement("div");
  Object.assign(el.style, style);
  parent.append(el);
  made.push(el);
  return el;
};

/** Ten days a sprint, 70 px a week: a day is 10 px. Sprints 1 and 2 exist; 3, 4 and 5 do not. */
const sprints = (names: (n: number) => string = (n) => `Sprint ${String(n)}`): CadenceSprint[] =>
  [1, 2, 3, 4, 5].map((n) => ({
    label: names(n),
    start: (n - 1) * 10,
    end: (n - 1) * 10 + 9,
    members: [],
    ...(n > 2 ? { projected: true as const } : {}),
  }));

/** Lanes A and B at the top left of the page, 40 px each; `x` is the middle of a sprint. */
function lanes(): { at: (lane: "A" | "B", sprint: number) => { x: number; y: number } } {
  // The lanes' days start after the label column.
  const body = box({ position: "fixed", left: "0", top: "0", width: "900px", zIndex: "99" });
  for (const name of ["A", "B"]) box({ height: "40px" }, body).dataset["lane"] = name;
  return { at: (lane, n) => ({ x: LABEL_W + (n - 1) * 100 + 50, y: lane === "A" ? 20 : 60 }) };
}

const query = (extra: Partial<DropQuery> = {}): DropQuery => ({
  item: { id: 1, lane: "A", iterationPath: "P\\Sprint 1" },
  sprintsOf: () => sprints(),
  cadenceOf: () => "2w",
  releaseStart: 0,
  pxPerWeek: 70,
  ...extra,
});

const pbi = (id: number, sprint: number, category: "Proposed" | "InProgress" = "Proposed") => ({
  id,
  category,
  iterationPath: `P\\Sprint ${String(sprint)}`,
});

describe("drop views on projected sprints", () => {
  it("one item: allowed, says the sprint it creates", () => {
    const { at } = lanes();
    expect(dropViewAt(query(), at("A", 4))).toMatchObject({
      refused: false,
      text: "Drop to create Sprint 4…",
    });
    expect(dropViewAt(query({ sprintsOf: () => sprints(() => "") }), at("A", 4))?.text).toBe(
      "Drop to create the next sprint…",
    );
    // Without the lane's cadence nothing can be created.
    expect(dropViewAt(query({ cadenceOf: () => undefined }), at("A", 4))?.refused).toBe(true);
  });

  it("a Feature names the sprints its items land in, not the one under the pointer", () => {
    const { at } = lanes();
    const view = (shifting: ReturnType<typeof pbi>[], grab: number, over: number) =>
      dropViewAt(query({ grabDay: (grab - 1) * 10, shifting }), at("A", over));
    // Two sprints on: 3 and 4; the started one stays.
    expect(view([pbi(1, 1), pbi(2, 2), pbi(3, 2, "InProgress")], 1, 3)?.text).toBe(
      "Drop to create Sprint 3 and Sprint 4…",
    );
    // The pointer is on a created sprint, an item lands past it.
    expect(view([pbi(1, 2)], 1, 2)?.text).toBe("Drop to create Sprint 3…");
    // The pointer is on a projected sprint, nothing lands in one.
    expect(view([pbi(1, 1)], 3, 4)).toMatchObject({
      refused: false,
      text: "Shift +1 sprint · Sprint 4",
    });
    expect(view([pbi(1, 2)], 1, 5)).toMatchObject({
      refused: true,
      text: "#1 would land past the last sprint of A.",
    });
  });

  it("several cards: one label, or refused across two cadences", () => {
    const { at } = lanes();
    const items: Record<number, DropQuery["item"]> = {
      1: { lane: "A", iterationPath: "P\\Sprint 1" },
      2: { lane: "B", iterationPath: "P\\Sprint 2" },
    };
    const group = { ids: [1, 2], itemOf: (id: number) => items[id] };
    const same = dropViewAt(query({ group }), at("A", 3));
    expect(same).toMatchObject({ refused: false, text: "Drop to create Sprint 3…" });
    expect(same?.lanes).toHaveLength(2);
    const two = dropViewAt(query({ group, cadenceOf: (lane) => lane }), at("A", 3));
    expect(two?.refused).toBe(true);
    expect(two?.text).toContain("more than one cadence");
  });

  it("a Feature card as a new parent still refuses", () => {
    expect(parentView(query(), 5, "B", 30)).toMatchObject({
      refused: false,
    });
    const item = { id: 1, lane: "A", iterationPath: "P\\Sprint 3" };
    expect(parentView(query({ item }), 5, "B", 30)).toMatchObject({
      refused: true,
      text: "#1: Sprint 3 is not created yet.",
    });
  });
});

describe("the label near the right edge", () => {
  it("lines up with the card's right edge only when it would be cut", async () => {
    const panel = box({ position: "relative", width: "700px", height: "100px" });
    root = createRoot(panel);
    const view = {
      lane: "A",
      day: 0,
      headerDay: 0,
      refused: false,
      text: "Drop to create Sprint 4…",
    };
    const draw = (left: number) =>
      act(async () =>
        root!.render(
          <DragGhost ghost={{ left, top: 40, width: 100, title: "Export" }} view={view} />,
        ),
      );
    const label = () =>
      [...panel.querySelectorAll("span")].find((s) => s.textContent === view.text)!;
    const ghost = () => panel.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!;
    await draw(100);
    expect(label().hasAttribute("data-flip")).toBe(false);
    await draw(590);
    // Inside the card's border.
    const gap = ghost().getBoundingClientRect().right - label().getBoundingClientRect().right;
    expect(Math.abs(gap)).toBeLessThanOrEqual(1);
    await draw(100);
    expect(label().hasAttribute("data-flip")).toBe(false);
  });
});

describe("the drop on the page", () => {
  it("opens the dialog with what moves, and cancel leaves nothing pending", async () => {
    const h: Harness = installHarness();
    const host = box({ width: "1200px", height: "700px" });
    root = createRoot(host);
    await act(async () => root!.render(<App today={TODAY} />));
    const send = (m: PlannerHostMessage) => act(async () => h.send(m));
    for (const m of ONE_CADENCE) await send(m);
    await send({ type: "lockState", locked: false, remainingMinutes: 9 });
    await act(async () => host.querySelector<HTMLElement>('[data-tip="epic"]')!.click());
    await act(async () => host.querySelector<HTMLElement>('[data-tip="feature"]')!.click());
    const card = host.querySelector<HTMLElement>('[data-tip="item"][data-id="104"]')!;
    const title = card.textContent;
    const target = host
      .querySelector('button[aria-label="Create Sprint 5…"]')!
      .getBoundingClientRect();
    const from = card.getBoundingClientRect();
    const pointer = (type: string, on: EventTarget, x: number) =>
      act(async () => {
        on.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            button: 0,
            clientX: x,
            clientY: from.top + 6,
          }),
        );
      });
    const to = target.left + target.width / 2;
    await pointer("pointerdown", card, from.left + 10);
    await pointer("pointermove", window, to);
    expect(document.body.textContent).toContain("Drop to create Sprint 5…");
    await pointer("pointerup", window, to);
    expect(h.posted.at(-1)).toMatchObject({ type: "drop", id: 104 });
    // The click that follows a drop is swallowed for a moment.
    await act(() => new Promise((r) => setTimeout(r, 100)));
    await send({ type: "sprintDialog", dialog: FOR_MOVE });
    const dialog = document.querySelector("[role=dialog]")!;
    expect(dialog.textContent).toContain("“Validate the address” needs");
    expect(title).toContain("Validate the address");
    const cancel = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Cancel")!;
    await act(async () => cancel.click());
    expect(h.posted.at(-1)).toEqual({ type: "cancelSprints" });
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(host.querySelector('[data-id="104"][aria-busy]')).toBeNull();
  });
});
