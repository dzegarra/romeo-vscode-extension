import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import { App } from "./App.tsx";
import { ASLEEP, EMPTY, EXPANDED, LOADING, NO_DATES, READY } from "./fixtures.ts";
import { DEFAULT_VIEW } from "../../core/timeline/types.ts";
import type { TimelineModel } from "../timelineProtocol.ts";

// The timeline page in a real browser (014 T021): each state, the badge that posts, the picker.

let root: Root | undefined;
let host: HTMLDivElement | undefined;

async function mount(h: Harness, model?: TimelineModel) {
  host = document.createElement("div");
  host.style.width = "1200px"; // the label column is at most 60% of the panel
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App />));
  if (model) await act(async () => h.send({ type: "model", model }));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const text = () => host?.textContent ?? "";

describe("timeline page (014 T021)", () => {
  it("says it is ready and shows skeletons while it loads", async () => {
    const h = installHarness();
    await mount(h, LOADING);
    expect(h.posted[0]).toEqual({ type: "ready" });
    expect(host?.querySelector('[aria-label="Loading the sprint timeline"]')).not.toBeNull();
    expect(host?.querySelectorAll(".sk-row").length).toBeGreaterThan(0);
  });

  it("draws the axis, the sections and the rows", async () => {
    const h = installHarness();
    await mount(h, READY);
    expect(text()).toContain("In progress");
    expect(text()).toContain("Export the sprint report as CSV");
    expect(text()).toContain("NOW");
    expect(host?.querySelectorAll('[aria-label="Loading the sprint timeline"]').length).toBe(0);
  });

  it("says so when there is nothing or the sprint has no dates", async () => {
    let h = installHarness();
    await mount(h, EMPTY);
    expect(text()).toContain("Nothing in the current sprint");
    await act(async () => root?.unmount());
    host?.remove();
    h = installHarness();
    await mount(h, NO_DATES);
    expect(text()).toContain("This sprint has no dates");
  });

  it("a patch replaces the row with the same id", async () => {
    const h = installHarness();
    await mount(h, READY);
    const row = READY.sections[0]!.rows[0]!;
    await act(async () =>
      h.send({
        type: "patch",
        rows: [{ ...row, label: { ...row.label, title: "Renamed" } }],
      }),
    );
    expect(text()).toContain("Renamed");
  });

  it("a click on a work item's badge posts openItem", async () => {
    const h = installHarness();
    await mount(h, READY);
    const badge = [...(host?.querySelectorAll("button") ?? [])].find(
      (b) => b.textContent?.trim() === "124",
    );
    expect(badge).toBeDefined();
    await userEvent.click(badge!);
    expect(h.posted).toContainEqual({ type: "openItem", id: 124 });
  });

  it("a click on Checkout of a review row posts checkout", async () => {
    const h = installHarness();
    await mount(h, READY);
    const button = [...(host?.querySelectorAll("button") ?? [])].find(
      (b) => b.textContent?.trim() === "Checkout",
    );
    expect(button).toBeDefined();
    await userEvent.click(button!);
    expect(h.posted).toContainEqual({ type: "checkout", key: "repo/52" });
  });

  it("ticking an iteration in the picker posts chooseIterations", async () => {
    const h = installHarness();
    await mount(h, READY);
    await userEvent.click(host!.querySelector('button[aria-expanded="false"][aria-haspopup]')!);
    await userEvent.click(document.querySelector('input[type="checkbox"]:not(:checked)')!);
    expect(h.posted).toContainEqual({
      type: "chooseIterations",
      ids: ["s7", "s6"],
    });
  });

  it("refresh and fold post", async () => {
    const h = installHarness();
    await mount(h, READY);
    await userEvent.click(host!.querySelector('button[aria-label="Refresh"]')!);
    expect(h.posted).toContainEqual({ type: "refresh" });
    await userEvent.click(host!.querySelector("section button[aria-expanded]")!);
    expect(h.posted).toContainEqual({ type: "fold", section: "inProgress" });
  });

  it("expanding sends expand with the full set; Fold one level sends none; Unfold one level opens them again", async () => {
    const h = installHarness();
    await mount(h, READY);
    const label = () => host!.querySelector<HTMLElement>('[role="button"][aria-expanded]')!;
    expect(label().getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(label());
    expect(h.posted).toContainEqual({ type: "expand", ids: ["i124"] });
    expect(label().getAttribute("aria-expanded")).toBe("true");
    // The arrow keys close and open, like a tree.
    label().focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(h.posted.at(-1)).toEqual({ type: "expand", ids: [] });
    await userEvent.keyboard("{Enter}");
    expect(h.posted.at(-1)).toEqual({ type: "expand", ids: ["i124"] });
    const fold = () =>
      host!.querySelector<HTMLButtonElement>('button[aria-label="Fold one level"]')!;
    const unfold = () =>
      host!.querySelector<HTMLButtonElement>('button[aria-label="Unfold one level"]')!;
    expect(unfold().disabled).toBe(true);
    await userEvent.click(fold());
    expect(h.posted.at(-1)).toEqual({ type: "expand", ids: [] });
    expect(label().getAttribute("aria-expanded")).toBe("false");
    // No row is open: the next fold closes the sections, the next unfold opens them first.
    expect(fold().disabled).toBe(false);
    await userEvent.click(unfold());
    expect(h.posted.at(-1)).toEqual({ type: "expand", ids: ["i124"] });
    expect(label().getAttribute("aria-expanded")).toBe("true");
    // With no row open, the sections fold; Unfold one level opens them before any row.
    await userEvent.click(fold());
    await userEvent.click(fold());
    const last = h.posted.at(-1) as { type: string; folded?: boolean };
    expect(last).toMatchObject({ type: "setFolds", folded: true });
    await userEvent.click(unfold());
    expect(h.posted.at(-1)).toMatchObject({ type: "setFolds", folded: false });
  });

  it("hovering a pull request row sends hoverPr once", async () => {
    const h = installHarness();
    await mount(h, EXPANDED);
    const child = host!.querySelector<HTMLElement>('[data-row-id="p41c"]')!;
    await userEvent.hover(child);
    await userEvent.unhover(child);
    await userEvent.hover(child);
    expect(h.posted.filter((m) => (m as { type: string }).type === "hoverPr")).toEqual([
      { type: "hoverPr", key: "41" },
    ]);
  });

  it("child rows are there after expanding and gone once the fold has finished", async () => {
    const h = installHarness();
    await mount(h, READY);
    const row = () => host!.querySelector('[data-row-id="p41c"]');
    expect(row()).toBeNull();
    await act(async () => h.send({ type: "model", model: EXPANDED }));
    await vi.waitFor(() => expect(row()).not.toBeNull());
    await act(async () => h.send({ type: "model", model: READY }));
    // The rows stay while they fade out, then leave.
    await vi.waitFor(() => expect(row()).toBeNull(), { timeout: 2000 });
  });

  it("zZ marks an asleep bar and its footer entry flashes the row (014 T036)", async () => {
    const h = installHarness();
    await mount(h, ASLEEP);
    expect(
      host!.querySelector('[role="img"][aria-label="No update for 4 working days"]'),
    ).not.toBeNull();
    const row = host!.querySelector('[data-row-id="i125"]')!;
    expect(row.className).not.toContain("flashed");
    const entry = [...host!.querySelectorAll("footer button")].find((b) =>
      b.getAttribute("title")?.includes("no update for 4 working days"),
    );
    expect(entry).toBeDefined();
    await userEvent.click(entry!);
    await vi.waitFor(() => expect(row.className).toContain("flashed"));
  });

  it("an asleep entry in a folded section unfolds it, then flashes the row (014 T036)", async () => {
    const h = installHarness();
    const folded: TimelineModel = {
      ...ASLEEP,
      sections: ASLEEP.sections.map((s) => ({
        ...s,
        folded: s.id === "inProgress",
      })),
    };
    await mount(h, folded);
    expect(host!.querySelector('[data-row-id="i125"]')).toBeNull();
    const entry = [...host!.querySelectorAll("footer button")].find((b) =>
      b.getAttribute("title")?.includes("no update for 4 working days"),
    );
    await userEvent.click(entry!);
    expect(h.posted).toContainEqual({ type: "fold", section: "inProgress" });
    await act(async () => h.send({ type: "model", model: ASLEEP }));
    await vi.waitFor(() =>
      expect(host!.querySelector('[data-row-id="i125"]')?.className).toContain("flashed"),
    );
  });

  describe("view options (014 T034)", () => {
    const grid = () => host!.querySelector<HTMLElement>(".tl-grid")!;
    const dayWidth = () => parseFloat(grid().style.getPropertyValue("--day-width"));
    const options = (h: Harness) =>
      h.posted.filter((m) => (m as { type: string }).type === "setOption");

    it("clicking + widens the days at once and posts setOption zoom", async () => {
      const h = installHarness();
      await mount(h, READY);
      const before = dayWidth();
      await userEvent.click(host!.querySelector('button[aria-label^="Zoom in"]')!);
      expect(dayWidth()).toBeGreaterThan(before);
      const sent = options(h) as { option: { name: string; value: number } }[];
      expect(sent).toHaveLength(1);
      expect(sent[0]!.option.name).toBe("zoom");
      expect(sent[0]!.option.value).toBeGreaterThan(100);
      expect(text()).toContain(`${sent[0]!.option.value} %`);
    });

    it("Ctrl + wheel on the scroll area zooms; a plain wheel does not", async () => {
      const h = installHarness();
      await mount(h, READY);
      const scroll = host!.querySelector<HTMLElement>(".tl-scroll")!;
      const before = dayWidth();
      const wheel = (init: WheelEventInit) => {
        const e = new WheelEvent("wheel", {
          bubbles: true,
          cancelable: true,
          deltaY: -100,
          clientX: 600,
          ...init,
        });
        scroll.dispatchEvent(e);
        return e;
      };
      await act(async () => {
        expect(wheel({}).defaultPrevented).toBe(false);
      });
      expect(dayWidth()).toBe(before);
      await act(async () => {
        expect(wheel({ ctrlKey: true }).defaultPrevented).toBe(true);
      });
      expect(dayWidth()).toBeGreaterThan(before);
      expect(options(h).at(-1)).toMatchObject({
        type: "setOption",
        option: { name: "zoom" },
      });
    });

    it("an option toggle posts setOption and nothing else", async () => {
      const h = installHarness();
      await mount(h, READY);
      const count = h.posted.length;
      await userEvent.click(host!.querySelector('button[aria-label="View options"]')!);
      const sw = host!.querySelector<HTMLElement>('[role="switch"][aria-label="Show weekends"]')!;
      expect(sw.getAttribute("aria-checked")).toBe("false");
      await userEvent.click(sw);
      expect(sw.getAttribute("aria-checked")).toBe("true");
      expect(h.posted.slice(count)).toEqual([
        { type: "setOption", option: { name: "showWeekends", value: true } },
      ]);
    });

    it("Escape closes the options and the focus returns to their button", async () => {
      const h = installHarness();
      await mount(h, READY);
      const button = host!.querySelector<HTMLElement>('button[aria-label="View options"]')!;
      await userEvent.click(button);
      expect(host!.querySelector('[role="dialog"][aria-label="View options"]')).not.toBeNull();
      await userEvent.keyboard("{Escape}");
      expect(host!.querySelector('[role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(button);
    });

    it("the legend opens from its button", async () => {
      const h = installHarness();
      await mount(h, READY);
      await userEvent.click(host!.querySelector('button[aria-label="Legend"]')!);
      expect(host!.querySelector('[role="dialog"][aria-label="Legend"]')).not.toBeNull();
    });

    it("fold posts fold, and a model with folded sections draws them folded", async () => {
      const h = installHarness();
      await mount(h, READY);
      const toggle = () => host!.querySelector<HTMLElement>("section button[aria-expanded]")!;
      expect(toggle().getAttribute("aria-expanded")).toBe("true");
      await userEvent.click(toggle());
      expect(h.posted).toContainEqual({ type: "fold", section: "inProgress" });
      const folded: TimelineModel = {
        ...READY,
        sections: READY.sections.map((s) => ({ ...s, folded: true })),
      };
      await act(async () => h.send({ type: "model", model: folded }));
      await vi.waitFor(() => expect(toggle().getAttribute("aria-expanded")).toBe("false"));
    });

    it("the density comes from model.view", async () => {
      const h = installHarness();
      await mount(h, {
        ...READY,
        view: { ...DEFAULT_VIEW, density: "compact" },
      });
      const toggle = host!.querySelector('button[aria-label="Compact cards"]')!;
      expect(toggle.getAttribute("aria-pressed")).toBe("true");
      await userEvent.click(toggle);
      expect(options(h).at(-1)).toEqual({
        type: "setOption",
        option: { name: "density", value: "normal" },
      });
    });
  });

  describe("the label column's resize handle (014 T040)", () => {
    const handle = () => host!.querySelector<HTMLElement>('[role="separator"]')!;
    const width = () =>
      host!.querySelector<HTMLElement>(".tl-screen")!.style.getPropertyValue("--label-width");
    const widths = (h: Harness) =>
      h.posted.filter((m) => (m as { type: string }).type === "setLabelWidth");
    const pointer = (type: string, x: number) =>
      act(async () => {
        handle().dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            clientX: x,
            button: 0,
            pointerId: 99,
          }),
        );
      });

    it("is a separator with the limits, and the first render uses the stored width", async () => {
      const h = installHarness();
      host = document.createElement("div");
      host.style.width = "1200px";
      document.body.append(host);
      root = createRoot(host);
      await act(async () => root!.render(<App initialLabelWidth={420} />));
      expect(width()).toBe("420px");
      expect(handle().getAttribute("aria-valuenow")).toBe("420");
      expect(handle().getAttribute("aria-valuemin")).toBe("200");
      expect(handle().getAttribute("aria-label")).toBe("Resize the label column");
      await act(async () => h.send({ type: "model", model: READY }));
      expect(width()).toBe("420px");
    });

    it("moves 16 px per arrow, saves once after the last key, Enter resets", async () => {
      const h = installHarness();
      await mount(h, READY);
      handle().focus();
      await userEvent.keyboard("{ArrowRight}{ArrowRight}");
      expect(width()).toBe("332px");
      expect(widths(h)).toEqual([]);
      await vi.waitFor(() => expect(widths(h)).toEqual([{ type: "setLabelWidth", width: 332 }]));
      await userEvent.keyboard("{Home}");
      expect(width()).toBe("200px");
      await userEvent.keyboard("{Enter}");
      expect(width()).toBe("300px");
    });

    it("drags, saves at the end, and Esc restores the start width", async () => {
      const h = installHarness();
      await mount(h, READY);
      await pointer("pointerdown", 300);
      await pointer("pointermove", 380);
      expect(width()).toBe("380px");
      expect(document.body.classList.contains("tl-resizing")).toBe(true);
      await pointer("pointerup", 380);
      expect(document.body.classList.contains("tl-resizing")).toBe(false);
      expect(widths(h)).toEqual([{ type: "setLabelWidth", width: 380 }]);

      await pointer("pointerdown", 380);
      await pointer("pointermove", 450);
      expect(width()).toBe("450px");
      await userEvent.keyboard("{Escape}");
      expect(width()).toBe("380px");
      expect(widths(h)).toHaveLength(1);
    });

    it("a double-click resets to 300 px and saves", async () => {
      const h = installHarness();
      await mount(h, READY);
      handle().focus();
      await userEvent.keyboard("{End}");
      await userEvent.dblClick(handle());
      expect(width()).toBe("300px");
      expect(widths(h).at(-1)).toEqual({ type: "setLabelWidth", width: 300 });
    });

    it("stays on the pinned column's edge, axis to bottom, when the view scrolls both ways", async () => {
      const h = installHarness();
      await mount(h, EXPANDED);
      host!.style.width = "700px"; // narrower than the grid, so it scrolls sideways
      host!.style.height = "300px";
      const scroller = host!.querySelector<HTMLElement>(".tl-scroll")!;
      const view = host!.querySelector<HTMLElement>(".tl-view")!;
      const edge = () =>
        host!.querySelector<HTMLElement>(".tl-pinned")!.getBoundingClientRect().right;
      const centre = () => {
        const r = handle().getBoundingClientRect();
        return r.left + r.width / 2;
      };
      expect(Math.abs(centre() - edge())).toBeLessThanOrEqual(1);
      await act(async () => scroller.scrollTo(200, 200));
      expect(scroller.scrollLeft).toBeGreaterThan(0);
      expect(scroller.scrollTop).toBeGreaterThan(0);
      expect(Math.abs(centre() - edge())).toBeLessThanOrEqual(1);
      const r = handle().getBoundingClientRect();
      const v = view.getBoundingClientRect();
      expect(r.top).toBe(v.top);
      expect(r.bottom).toBe(v.bottom);
    });
  });
  describe("drag to pan", () => {
    const setup = async () => {
      const h = installHarness();
      await mount(h, EXPANDED);
      host!.style.width = "700px";
      host!.style.height = "300px";
      const scroller = host!.querySelector<HTMLElement>(".tl-scroll")!;
      await act(async () => scroller.scrollTo(300, 300));
      return { h, scroller };
    };
    const ptr = (el: Element, type: string, x: number, y: number, pointerType = "mouse") =>
      act(async () => {
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            clientX: x,
            clientY: y,
            button: 0,
            pointerId: 7,
            pointerType,
          }),
        );
      });
    const body = () =>
      host!.querySelector<HTMLElement>(".tl-rows") ?? host!.querySelector(".tl-grid")!;

    it("pans both axes after more than 4 px and swallows the click", async () => {
      const { scroller } = await setup();
      const clicked = vi.fn();
      host!.addEventListener("click", clicked);
      await ptr(body(), "pointerdown", 200, 200);
      await ptr(body(), "pointermove", 190, 195);
      expect(scroller.scrollLeft).toBe(310);
      expect(scroller.scrollTop).toBe(305);
      expect(document.body.classList.contains("tl-panning")).toBe(true);
      // A real browser fires the click right after pointerup, in the same task.
      await act(async () => {
        body().dispatchEvent(
          new PointerEvent("pointerup", { bubbles: true, pointerId: 7, pointerType: "mouse" }),
        );
        body().click();
      });
      expect(document.body.classList.contains("tl-panning")).toBe(false);
      expect(clicked).not.toHaveBeenCalled();
      host!.removeEventListener("click", clicked);
    });

    it("a move of 4 px or less does not pan and the click still arrives", async () => {
      const { scroller } = await setup();
      const clicked = vi.fn();
      host!.addEventListener("click", clicked);
      await ptr(body(), "pointerdown", 200, 200);
      await ptr(body(), "pointermove", 203, 202);
      await ptr(body(), "pointerup", 203, 202);
      expect(scroller.scrollLeft).toBe(300);
      expect(scroller.scrollTop).toBe(300);
      await act(async () => body().click());
      expect(clicked).toHaveBeenCalledTimes(1);
      host!.removeEventListener("click", clicked);
    });

    it("does not start from a button, nor with touch", async () => {
      const { scroller } = await setup();
      const btn = host!.querySelector<HTMLElement>(".tl-scroll button")!;
      await ptr(btn, "pointerdown", 200, 200);
      await ptr(btn, "pointermove", 100, 100);
      await ptr(btn, "pointerup", 100, 100);
      expect(scroller.scrollLeft).toBe(300);
      await ptr(body(), "pointerdown", 200, 200, "touch");
      await ptr(body(), "pointermove", 100, 100, "touch");
      await ptr(body(), "pointerup", 100, 100, "touch");
      expect(scroller.scrollLeft).toBe(300);
    });
  });
});
