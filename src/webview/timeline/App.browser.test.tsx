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
});
