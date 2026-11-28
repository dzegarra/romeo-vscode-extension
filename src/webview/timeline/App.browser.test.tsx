import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import { App } from "./App.tsx";
import { EMPTY, EXPANDED, LOADING, NO_DATES, READY } from "./fixtures.ts";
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
    expect(
      host?.querySelector('[aria-label="Loading the sprint timeline"]'),
    ).not.toBeNull();
    expect(host?.querySelectorAll(".sk-row").length).toBeGreaterThan(0);
  });

  it("draws the axis, the sections and the rows", async () => {
    const h = installHarness();
    await mount(h, READY);
    expect(text()).toContain("In progress");
    expect(text()).toContain("Export the sprint report as CSV");
    expect(text()).toContain("NOW");
    expect(
      host?.querySelectorAll('[aria-label="Loading the sprint timeline"]')
        .length,
    ).toBe(0);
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
    await userEvent.click(
      host!.querySelector('button[aria-expanded="false"][aria-haspopup]')!,
    );
    await userEvent.click(
      document.querySelector('input[type="checkbox"]:not(:checked)')!,
    );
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
    await userEvent.click(
      host!.querySelector("section button[aria-expanded]")!,
    );
    expect(h.posted).toContainEqual({ type: "fold", section: "inProgress" });
  });

  it("expanding sends expand with the full set; Collapse all sends none", async () => {
    const h = installHarness();
    await mount(h, READY);
    const label = () =>
      host!.querySelector<HTMLElement>('[role="button"][aria-expanded]')!;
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
    await userEvent.click(
      host!.querySelector('button[aria-label="Collapse all"]')!,
    );
    expect(h.posted.at(-1)).toEqual({ type: "expand", ids: [] });
    expect(label().getAttribute("aria-expanded")).toBe("false");
  });

  it("hovering a pull request row sends hoverPr once", async () => {
    const h = installHarness();
    await mount(h, EXPANDED);
    const child = host!.querySelector<HTMLElement>('[data-row-id="p41c"]')!;
    await userEvent.hover(child);
    await userEvent.unhover(child);
    await userEvent.hover(child);
    expect(
      h.posted.filter((m) => (m as { type: string }).type === "hoverPr"),
    ).toEqual([{ type: "hoverPr", key: "41" }]);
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

  describe("the label column's resize handle (014 T040)", () => {
    const handle = () =>
      host!.querySelector<HTMLElement>('[role="separator"]')!;
    const width = () =>
      host!
        .querySelector<HTMLElement>(".tl-screen")!
        .style.getPropertyValue("--label-width");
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
      expect(handle().getAttribute("aria-label")).toBe(
        "Resize the label column",
      );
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
      await vi.waitFor(() =>
        expect(widths(h)).toEqual([{ type: "setLabelWidth", width: 332 }]),
      );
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
        host!.querySelector<HTMLElement>(".tl-pinned")!.getBoundingClientRect()
          .right;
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
});
