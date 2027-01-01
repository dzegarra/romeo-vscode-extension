import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import {
  BROKEN,
  PHOTO_A,
  PHOTO_B,
  boxes,
  lettersOf,
  photoDrawn,
  photoGone,
  photoOf,
  rects,
  sendAvatars,
  wantedCount,
  wantedKeys,
} from "../testing/avatars.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import {
  SHARED_FLAGS,
  contextMenuOn,
  contextOf as sharedContextOf,
  sharedContext,
} from "../testing/menuContract.ts";
import { App } from "./App.tsx";
import {
  ASLEEP,
  IRIS_PERSON,
  MAYA_EMPTY,
  MAYA_WAITING,
  TOM_FOLDED,
  axisWithOff,
  EMPTY,
  EXPANDED,
  FILTER_TEAM,
  FIND_TEAM,
  TOM_CLOSED,
  TOM_TASK,
  LOADING,
  MINE_DAYS_OFF,
  MINE_TODAY_OFF,
  NOT_CONNECTED,
  NO_DATES,
  READY,
  WHOLE_TEAM_ASLEEP,
  WHOLE_TEAM_CHOSEN,
  WHOLE_TEAM_DAYS_OFF,
  WHOLE_TEAM_DAY_BAND,
  WHOLE_TEAM_TODAY_OFF,
  WHOLE_TEAM_FAILED,
  WHOLE_TEAM_LOADING,
  WHOLE_TEAM_NOBODY,
  WHOLE_TEAM_PUBLICATION_LOADING,
  WHOLE_TEAM_READY,
  WHOLE_TEAM_WORK_FAILED,
  WHOLE_TEAM_WORK_LOADING,
} from "./fixtures.ts";
import { buildChain } from "../../core/cards/hoverCard.ts";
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
  if (model) await act(async () => h.send({ type: "model", seq: 0, model }));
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

  it("draws the lanes of the watched branches below the work rows", async () => {
    const h = installHarness();
    await mount(h, READY);
    await act(async () =>
      h.send({
        type: "branchLanes",
        lanes: [
          {
            id: "r|main",
            label: "Pipelines on main",
            spans: [{ start: 1, end: 3, red: true, tip: "red" }],
            merges: [],
            culprits: [{ at: 1, text: "PR 14002 → red" }],
          },
        ],
      }),
    );
    expect(text()).toContain("Pipelines on main");
    expect(text()).toContain("PR 14002 → red");
    const rows = host!.querySelector(".tl-rows")!;
    expect(rows.lastElementChild?.textContent).toContain("Pipelines on main");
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

  it("hovering an item row opens its card; a chain line posts openItem (018 US5, FR-010)", async () => {
    const h = installHarness();
    const row = READY.sections[0]!.rows.find(
      (r) => r.kind === "item" && r.label.ref.kind === "item",
    )!;
    const chain = buildChain({
      self: { id: row.label.ref.id, title: row.label.title },
      predecessors: [{ id: 901, title: "Plan the export format" }],
      successors: [{ id: 902 }],
    })!;
    const model: TimelineModel = {
      ...READY,
      sections: READY.sections.map((s, i) =>
        i === 0
          ? {
              ...s,
              rows: s.rows.map((r) =>
                r.id === row.id ? { ...r, label: { ...r.label, hover: { chain } } } : r,
              ),
            }
          : s,
      ),
    };
    await mount(h, model);
    const labelBox = host!.querySelector<HTMLElement>(`[data-row-id="${row.id}"] > div`)!;
    const label = labelBox.querySelector<HTMLElement>("[data-hover-trigger]")!;
    const over = (el: Element) =>
      act(async () => {
        el.dispatchEvent(
          new PointerEvent("pointerover", {
            bubbles: true,
            pointerType: "mouse",
            relatedTarget: document.body,
          }),
        );
      });
    // The rest of the label does not open it.
    await over(labelBox.querySelector<HTMLElement>("span")!);
    await new Promise((r) => setTimeout(r, 900));
    expect(document.querySelector('[role="dialog"][aria-label^="#"]')).toBeNull();
    await act(async () => {
      label.dispatchEvent(
        new PointerEvent("pointerover", {
          bubbles: true,
          pointerType: "mouse",
          relatedTarget: document.body,
        }),
      );
    });
    const card = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label^="#"]');
    await vi.waitFor(() => expect(card()).not.toBeNull(), { timeout: 3000 });
    expect(card()!.textContent).toContain("Plan the export format");
    expect(card()!.textContent).toContain("not in this view");
    await act(async () => card()!.querySelector<HTMLElement>('[data-chain-line="901"]')!.click());
    expect(h.posted).toContainEqual({ type: "openItem", id: 901 });
  });

  it("a team with a configured colour shows it on the hover card's team badge", async () => {
    const h = installHarness();
    const row = READY.sections[0]!.rows.find(
      (r) => r.kind === "item" && r.label.ref.kind === "item",
    )!;
    const model: TimelineModel = {
      ...READY,
      sections: READY.sections.map((s, i) =>
        i === 0
          ? {
              ...s,
              rows: s.rows.map((r) =>
                r.id === row.id
                  ? { ...r, label: { ...r.label, team: "Alpha Team", teamOverride: "#123456" } }
                  : r,
              ),
            }
          : s,
      ),
    };
    await mount(h, model);
    const label = host!.querySelector<HTMLElement>(
      `[data-row-id="${row.id}"] > div [data-hover-trigger]`,
    )!;
    await act(async () => {
      label.dispatchEvent(
        new PointerEvent("pointerover", {
          bubbles: true,
          pointerType: "mouse",
          relatedTarget: document.body,
        }),
      );
    });
    const badge = () =>
      document.querySelector<HTMLElement>(
        '[role="dialog"][aria-label^="#"] [aria-label="Team: Alpha Team"]',
      );
    await vi.waitFor(() => expect(badge()).not.toBeNull(), { timeout: 3000 });
    expect(badge()!.style.getPropertyValue("--tone")).toBe("#123456");
  });

  it("a patch replaces the row with the same id", async () => {
    const h = installHarness();
    await mount(h, READY);
    const row = READY.sections[0]!.rows[0]!;
    await act(async () =>
      h.send({
        type: "rowsPatch",
        rows: [{ ...row, label: { ...row.label, title: "Renamed" } }],
      }),
    );
    expect(text()).toContain("Renamed");
  });

  it("an item row and a task row write their menu context; a pull request row has none (017 T013)", async () => {
    const h = installHarness();
    await mount(h, EXPANDED);
    await act(async () =>
      h.send({
        type: "menuFlags",
        flags: { "workItem:124": { sameProject: true, level: "requirement" } },
      }),
    );
    const ctxOf = (el: Element) =>
      JSON.parse(el.getAttribute("data-vscode-context") ?? "null") as Record<string, unknown>;
    const targets = [...(host?.querySelectorAll<HTMLElement>("[data-id]") ?? [])];
    expect(targets.length).toBeGreaterThan(1);
    for (const el of targets)
      expect(ctxOf(el)).toMatchObject({
        adoKind: "workItem",
        adoId: Number(el.dataset["id"]),
        adoTypeName: el.dataset["typeName"],
      });
    const flagged = host?.querySelector<HTMLElement>('[data-id="124"]');
    expect(flagged && ctxOf(flagged)).toMatchObject({
      adoLevel: "requirement",
      adoSameProject: true,
    });
    // Nothing is drawn as a work item twice, and a pull request row is no work item target.
    expect(host?.querySelectorAll("[data-pr] [data-id], [data-id] [data-id]").length).toBe(0);
  });

  it("the item's context is the shared one; a task row never inherits it; a context menu posts nothing (017 SC-001, SC-004)", async () => {
    const h = installHarness();
    await mount(h, EXPANDED);
    await act(async () => h.send({ type: "menuFlags", flags: { "workItem:124": SHARED_FLAGS } }));
    const item = host!.querySelector<HTMLElement>('[data-id="124"]')!;
    expect(sharedContextOf(item)).toEqual(sharedContext(124, item.dataset["typeName"] ?? ""));
    const other = [...host!.querySelectorAll<HTMLElement>("[data-id]")].find(
      (el) => el.dataset["id"] !== "124",
    )!;
    expect(sharedContextOf(other)).toMatchObject({
      adoSameProject: false,
      adoCanAddTask: false,
      adoOnTimeline: false,
    });
    h.posted.length = 0;
    contextMenuOn(item);
    contextMenuOn(other);
    expect(h.posted).toEqual([]);
  });

  it("reveal scrolls the item's row into view and flashes it (017 US1 scenario 3)", async () => {
    const h = installHarness();
    // The host's item rows are keyed by the item's id (the fixtures prefix it).
    await mount(h, {
      ...EXPANDED,
      sections: EXPANDED.sections.map((sec) => ({
        ...sec,
        rows: sec.rows.map((r) => (r.id === "i124" ? { ...r, id: "124" } : r)),
      })),
    });
    const scrolled = vi.fn();
    const proto = Element.prototype as { scrollIntoView?: () => void };
    const before = proto.scrollIntoView;
    proto.scrollIntoView = scrolled;
    try {
      await act(async () => h.send({ type: "reveal", id: 124 }));
      expect(scrolled).toHaveBeenCalled();
      const row = host!.querySelector<HTMLElement>('[data-row-id="124"]')!;
      expect(row.className).toMatch(/flashed/);
    } finally {
      proto.scrollIntoView = before!;
    }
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

  it("022 FR-019: the label of Reviewed by you posts fold for its section, and the rows show unfolded", async () => {
    const h = installHarness();
    const row = READY.sections[0]!.rows[0]!;
    const reviewed = (folded: boolean): TimelineModel => ({
      ...READY,
      sections: [
        ...READY.sections,
        {
          id: "reviewed",
          title: "REVIEWED BY YOU",
          summary: "1 reviewed",
          folded,
          rows: [{ ...row, id: "vrepo/9", kind: "review", expandable: false }],
        },
      ],
    });
    await mount(h, reviewed(true));
    const head = () =>
      [...host!.querySelectorAll<HTMLButtonElement>("section button[aria-expanded]")].find((b) =>
        b.textContent?.includes("REVIEWED BY YOU"),
      )!;
    expect(head().getAttribute("aria-expanded")).toBe("false");
    expect(host!.querySelector('[data-row-id="vrepo/9"]')).toBeNull();
    await userEvent.click(head());
    expect(h.posted).toContainEqual({ type: "fold", section: "reviewed" });
    await act(async () => h.send({ type: "model", seq: 0, model: reviewed(false) }));
    expect(head().getAttribute("aria-expanded")).toBe("true");
    expect(host!.querySelector('[data-row-id="vrepo/9"]')).not.toBeNull();
  });

  it("ticking an iteration in the picker posts chooseIterations", async () => {
    const h = installHarness();
    await mount(h, READY);
    await userEvent.click(host!.querySelector('button[aria-expanded="false"][aria-haspopup]')!);
    await userEvent.click(document.querySelector('[role="checkbox"][aria-checked="false"]')!);
    await userEvent.click(
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Apply")!,
    );
    expect(h.posted.filter((m) => (m as { type: string }).type === "chooseIterations")).toEqual([
      { type: "chooseIterations", ids: ["s7", "s6"] },
    ]);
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
    const label = () => host!.querySelector<HTMLElement>("[data-row-label] button[aria-expanded]")!;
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

  it("opens scrolled where Today goes: the now line near the right edge", async () => {
    const h = installHarness();
    host = document.createElement("div");
    host.style.width = "700px"; // narrower than the grid, so it scrolls sideways
    host.style.height = "400px";
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App />));
    await act(async () => h.send({ type: "model", seq: 0, model: READY }));
    const scroller = host.querySelector<HTMLElement>(".tl-scroll")!;
    const opened = scroller.scrollLeft;
    expect(opened).toBeGreaterThan(0);
    await act(async () => scroller.scrollTo(0, 0));
    await userEvent.click(host.querySelector('button[aria-label="Scroll to today"]')!);
    await vi.waitFor(() => expect(Math.abs(scroller.scrollLeft - opened)).toBeLessThanOrEqual(1));
    const line = host.querySelector<HTMLElement>("span[style*='--x']")!.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    expect(line.left).toBeLessThanOrEqual(view.right);
    expect(view.right - line.left).toBeGreaterThan(100);
    expect(view.right - line.left).toBeLessThanOrEqual(205);
  });

  it("today's chip goes under the label column when scrolled there, and shows again in the lanes", async () => {
    await page.viewport(1300, 900);
    const h = installHarness();
    host = document.createElement("div");
    host.style.width = "700px"; // room to scroll the chip under the column
    host.style.height = "400px";
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App />));
    await act(async () =>
      h.send({ type: "model", seq: 0, model: { ...READY, view: { ...DEFAULT_VIEW, zoom: 300 } } }),
    );
    const scroller = host.querySelector<HTMLElement>(".tl-scroll")!;
    const chip = host.querySelector<HTMLElement>("[data-today-chip]")!;
    const label = host.querySelector<HTMLElement>('.tl-axis-row [role="toolbar"]')!.parentElement!;
    const edge = () => label.getBoundingClientRect().right;
    const centre = () => chip.getBoundingClientRect().left + chip.offsetWidth / 2;
    const top = () => {
      const r = chip.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    };
    // Opened where Today goes: the chip is in the lanes, on top.
    expect(centre() - chip.offsetWidth / 2).toBeGreaterThan(edge());
    expect(top()).toBe(chip);
    // Scrolled until its centre is left of the column's edge: the column is over it.
    await act(async () => scroller.scrollBy(centre() - edge() + 40, 0));
    await vi.waitFor(() => expect(label.contains(top())).toBe(true));
    // And back in the lanes: on top again.
    await act(async () => scroller.scrollBy(-(centre() - edge() + 100), 0));
    await vi.waitFor(() => expect(top()).toBe(chip));
    await page.viewport(414, 896);
  });

  it("opens at Today's position even when the host's zoom arrives after the first draw", async () => {
    const h = installHarness();
    host = document.createElement("div");
    host.style.width = "700px";
    host.style.height = "400px";
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<App />));
    // The view of the host (zoom 150) differs from the page's default: it is applied one effect later.
    await act(async () =>
      h.send({ type: "model", seq: 0, model: { ...READY, view: { ...DEFAULT_VIEW, zoom: 150 } } }),
    );
    const scroller = host.querySelector<HTMLElement>(".tl-scroll")!;
    const opened = scroller.scrollLeft;
    expect(opened).toBeGreaterThan(0);
    await act(async () => scroller.scrollTo(0, 0));
    await userEvent.click(host.querySelector('button[aria-label="Scroll to today"]')!);
    await vi.waitFor(() => expect(Math.abs(scroller.scrollLeft - opened)).toBeLessThanOrEqual(1));
  });

  it("Whole team: Fold one level folds the rows, then the sections, then the people, and is disabled once all are folded", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const fold = () =>
      host!.querySelector<HTMLButtonElement>('button[aria-label="Fold one level"]')!;
    for (let i = 0; i < 8 && !fold().disabled; i++) await userEvent.click(fold());
    expect(fold().disabled).toBe(true);
    // The sections folded first, then the people themselves.
    expect(
      h.posted.some((m) => (m as { type: string; folded?: boolean }).type === "foldPersonSection"),
    ).toBe(true);
    const heads = [...host!.querySelectorAll("section[data-person]")].map((s) =>
      s.querySelector("[data-section-header] button[aria-expanded]")!,
    );
    expect(heads.length).toBeGreaterThan(1);
    for (const b of heads) expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(host!.querySelectorAll("section[data-person] section").length).toBe(0);
  });

  it("Whole team: Fold one level folds the sections of every person, Unfold opens them", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const fold = host!.querySelector<HTMLButtonElement>('button[aria-label="Fold one level"]')!;
    const unfold = host!.querySelector<HTMLButtonElement>('button[aria-label="Unfold one level"]')!;
    // Close every open row first, then the sections.
    for (let i = 0; i < 6 && !fold.disabled; i++) await userEvent.click(fold);
    const others = h.posted.filter((m) => (m as { type: string }).type === "foldPersonSection");
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((m) => (m as { folded: boolean }).folded)).toBe(true);
    for (let i = 0; i < 6 && !unfold.disabled; i++) await userEvent.click(unfold);
    const opened = h.posted.filter(
      (m) =>
        (m as { type: string; folded?: boolean }).type === "foldPersonSection" &&
        !(m as { folded: boolean }).folded,
    );
    expect(opened.length).toBeGreaterThan(0);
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
    await act(async () => h.send({ type: "model", seq: 0, model: EXPANDED }));
    await vi.waitFor(() => expect(row()).not.toBeNull());
    await act(async () => h.send({ type: "model", seq: 0, model: READY }));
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

  it("the flashed row keeps its class for 10 s, then loses it (022 FR-009)", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const h = installHarness();
      await mount(h, ASLEEP);
      const row = host!.querySelector('[data-row-id="i125"]')!;
      const entry = [...host!.querySelectorAll("footer button")].find((b) =>
        b.getAttribute("title")?.includes("no update for 4 working days"),
      );
      await act(async () => entry!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      expect(row.className).toContain("flashed");
      await act(async () => vi.advanceTimersByTime(9_900));
      expect(row.className).toContain("flashed");
      await act(async () => vi.advanceTimersByTime(200));
      expect(row.className).not.toContain("flashed");
    } finally {
      vi.useRealTimers();
    }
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
    await act(async () => h.send({ type: "model", seq: 0, model: ASLEEP }));
    await vi.waitFor(() =>
      expect(host!.querySelector('[data-row-id="i125"]')?.className).toContain("flashed"),
    );
  });

  it("Whole team: a folded person and folded section unfold one after the other, then the row flashes (022)", async () => {
    const h = installHarness();
    const iris = WHOLE_TEAM_ASLEEP.personSections[1]!;
    const sectionId = iris.sections[0]!.id;
    const target = iris.sections[0]!.rows[1]!;
    const withFolds = (person: boolean, section: boolean): TimelineModel => ({
      ...WHOLE_TEAM_ASLEEP,
      footer: {
        ...WHOLE_TEAM_ASLEEP.footer,
        asleep: [
          {
            id: target.id,
            title: "Sleeping row",
            days: 6,
            ref: WHOLE_TEAM_ASLEEP.footer.asleep[0]!.ref,
          },
        ],
      },
      personSections: WHOLE_TEAM_ASLEEP.personSections.map((p) =>
        p.id === iris.id
          ? {
              ...p,
              folded: person,
              sections: p.sections.map((s) => (s.id === sectionId ? { ...s, folded: section } : s)),
            }
          : p,
      ),
    });
    await mount(h, withFolds(true, true));
    const entry = [...host!.querySelectorAll("footer button")].find((b) =>
      (b.getAttribute("title") ?? "").includes("no update for 6 working days"),
    );
    await userEvent.click(entry!);
    expect(h.posted).toContainEqual({ type: "foldPerson", id: iris.id });
    await act(async () => h.send({ type: "model", seq: 0, model: withFolds(false, true) }));
    expect(h.posted).toContainEqual({
      type: "foldPersonSection",
      id: iris.id,
      section: sectionId,
      folded: false,
    });
    expect(h.posted.filter((m) => (m as { type: string }).type === "foldPerson")).toHaveLength(1);
    await act(async () => h.send({ type: "model", seq: 0, model: withFolds(false, false) }));
    await vi.waitFor(() =>
      expect(host!.querySelector(`[data-row-id="${CSS.escape(target.id)}"]`)?.className).toContain(
        "flashed",
      ),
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
      const sw = [...document.querySelectorAll<HTMLElement>('[role="switch"]')].find(
        (x) =>
          document.getElementById(x.getAttribute("aria-labelledby")!)?.textContent ===
          "Show weekends",
      )!;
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
      expect(document.querySelector('[role="dialog"][aria-label="View options"]')).not.toBeNull();
      await userEvent.keyboard("{Escape}");
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
      expect(document.activeElement).toBe(button);
    });

    it("the legend opens from its button", async () => {
      const h = installHarness();
      await mount(h, READY);
      await userEvent.click(host!.querySelector('button[aria-label="Legend"]')!);
      expect(document.querySelector('[role="dialog"][aria-label="Legend"]')).not.toBeNull();
    });

    it("the buttons toggle the panels, a click outside closes them, and one is open at a time", async () => {
      const h = installHarness();
      await mount(h, READY);
      const legend = host!.querySelector<HTMLElement>('button[aria-label="Legend"]')!;
      const options = host!.querySelector<HTMLElement>('button[aria-label="View options"]')!;
      const open = () =>
        [...document.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute("aria-label"));
      await userEvent.click(legend);
      expect(open()).toEqual(["Legend"]);
      await userEvent.click(legend);
      await vi.waitFor(() => expect(open()).toEqual([]));
      await userEvent.click(legend);
      await userEvent.click(options);
      await vi.waitFor(() => expect(open()).toEqual(["View options"]));
      await userEvent.click(document.body, { position: { x: 3, y: 3 } });
      await vi.waitFor(() => expect(open()).toEqual([]));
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
      await act(async () => h.send({ type: "model", seq: 0, model: folded }));
      await vi.waitFor(() => expect(toggle().getAttribute("aria-expanded")).toBe("false"));
    });

    it("the density comes from model.view", async () => {
      const h = installHarness();
      await mount(h, {
        ...READY,
        view: { ...DEFAULT_VIEW, density: "compact" },
      });
      const toggle = host!.querySelector('button[aria-label="Compact rows"]')!;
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
      await act(async () => h.send({ type: "model", seq: 0, model: READY }));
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
        host!.querySelector<HTMLElement>("[data-row-label]")!.getBoundingClientRect().right;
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
      host!.style.height = "240px";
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
          new PointerEvent("pointerup", {
            bubbles: true,
            pointerId: 7,
            pointerType: "mouse",
          }),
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

    it("shows the hand over the days; the pinned column neither shows it nor pans", async () => {
      const { scroller } = await setup();
      expect(getComputedStyle(scroller).cursor).toBe("grab");
      const cells = [...scroller.querySelectorAll<HTMLElement>("[data-pinned]")];
      expect(cells.length).toBeGreaterThan(0);
      for (const cell of cells) expect(getComputedStyle(cell).cursor).not.toBe("grab");
      await ptr(cells[0]!, "pointerdown", 200, 200);
      await ptr(cells[0]!, "pointermove", 100, 100);
      await ptr(cells[0]!, "pointerup", 100, 100);
      expect(scroller.scrollLeft).toBe(300);
      expect(scroller.scrollTop).toBe(300);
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

describe("Whole team: scope and people (015 US1)", () => {
  const radio = (name: string) =>
    [
      ...(host?.querySelectorAll<HTMLButtonElement>(
        '[role="group"][aria-label="Whose work"] button',
      ) ?? []),
    ].find((b) => b.textContent === name)!;
  const peopleButton = () =>
    host!.querySelector<HTMLButtonElement>('.tl-head button[aria-label^="People"]');
  const panel = () => host!.querySelector<HTMLElement>('[role="dialog"][aria-label="People"]');
  const open = async () => {
    await userEvent.click(peopleButton()!);
  };
  const rowOf = (name: string) =>
    [...(panel()?.querySelectorAll("label") ?? [])].find((l) => l.textContent?.includes(name))!;
  const tick = (name: string) => rowOf(name).querySelector<HTMLInputElement>("input")!;

  const box = (name: string) =>
    [...panel()!.querySelectorAll<HTMLElement>('[role="checkbox"]')].find((c) =>
      document.getElementById(c.getAttribute("aria-labelledby") ?? "")?.textContent?.includes(name),
    )!;

  it("Mine: the scope toggle is there, People is not; choosing Whole team posts setScope", async () => {
    const h = installHarness();
    await mount(h, READY);
    expect(host?.querySelector('[role="group"][aria-label="Whose work"]')).not.toBeNull();
    expect(radio("Mine").getAttribute("aria-pressed")).toBe("true");
    expect(peopleButton()).toBeNull();
    await userEvent.click(radio("Whole team"));
    expect(h.posted).toContainEqual({ type: "setScope", scope: "team" });
  });

  it("the arrow keys move the choice and post it", async () => {
    const h = installHarness();
    await mount(h, READY);
    radio("Mine").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(h.posted).toContainEqual({ type: "setScope", scope: "team" });
    expect(document.activeElement).toBe(radio("Whole team"));
  });

  it("is disabled while not connected", async () => {
    const h = installHarness();
    await mount(h, NOT_CONNECTED);
    expect(radio("Mine").disabled).toBe(true);
    expect(radio("Whole team").disabled).toBe(true);
    await userEvent.click(radio("Whole team"), { force: true }).catch(() => undefined);
    expect(h.posted.some((m) => (m as { type: string }).type === "setScope")).toBe(false);
  });

  it("Whole team, nobody chosen: People 0 beside the toggle, only your section, nothing else in the header", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_NOBODY);
    expect(radio("Whole team").getAttribute("aria-pressed")).toBe("true");
    expect(peopleButton()?.getAttribute("aria-label")).toBe("People, nobody chosen");
    expect(peopleButton()?.textContent).toContain("0");
    expect(text()).toContain("In progress");
    const head = host!.querySelector(".tl-head")!;
    // The search's own count (042) is the one status of the header.
    const said = [...head.querySelectorAll("p, [role='status'], [role='alert']")];
    expect(said.filter((el) => !el.closest('[role="search"]'))).toHaveLength(0);
    expect(panel()).toBeNull();
  });

  it("opening the picker posts openPeople, puts the focus in the filter, lists teams and people", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_CHOSEN);
    expect(peopleButton()?.getAttribute("aria-label")).toBe("People, 4 chosen");
    await open();
    expect(h.posted).toContainEqual({ type: "openPeople" });
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(panel()!.querySelector('input[type="search"]'));
    expect(panel()!.textContent).toContain("Teams");
    expect(panel()!.textContent).toContain("Web team");
    expect(panel()!.textContent).toContain("4 members");
    // A person that comes through a ticked team is ticked and locked "via <team>".
    expect(tick("Tom Reyes").checked).toBe(true);
    expect(tick("Tom Reyes").disabled).toBe(true);
    expect(rowOf("Tom Reyes").textContent).toContain("via Web team");
    expect(tick("Iris Mendel").disabled).toBe(false);
  });

  it("ticking saves at once: a team and a person post toggleTeam and togglePerson", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_NOBODY);
    await open();
    await userEvent.click(box("API team"));
    expect(h.posted).toContainEqual({
      type: "toggleTeam",
      team: { id: "t2", name: "API team", projectId: "p1" },
    });
    await userEvent.click(box("Hugo Lambert"));
    expect(h.posted).toContainEqual({
      type: "togglePerson",
      person: {
        id: "a",
        name: "Hugo Lambert",
        uniqueName: "hugo.lambert@example.org",
      },
    });
    // No confirm button: nothing else to press.
    expect(
      [...panel()!.querySelectorAll("button")].map((b) => b.textContent?.trim()).filter(Boolean),
    ).toEqual(["Clear"]);
  });

  it("a locked person cannot be unticked: no message", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_CHOSEN);
    await open();
    // A disabled box takes no click, whoever clicks its row.
    await act(async () => rowOf("Tom Reyes").click());
    expect(h.posted.some((m) => (m as { type: string }).type === "togglePerson")).toBe(false);
    expect(tick("Tom Reyes").checked).toBe(true);
  });

  it("the filter needs every typed word, marks them, and says when nothing matches", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_CHOSEN);
    await open();
    await userEvent.fill(panel()!.querySelector('input[type="search"]')!, "mend ir");
    expect(
      [...panel()!.querySelectorAll('input[type="checkbox"]')].map(
        (i) => i.closest("label")?.textContent,
      ),
    ).toEqual([expect.stringContaining("Iris Mendel")]);
    expect(panel()!.querySelectorAll("mark").length).toBeGreaterThan(0);
    expect(panel()!.textContent).toContain("Teams: none match.");
    await userEvent.fill(panel()!.querySelector('input[type="search"]')!, "zed");
    expect(panel()!.textContent).toContain("No team or person matches “zed”.");
    await userEvent.click(panel()!.querySelector('button[aria-label="Clear the search (Esc)"]')!);
    expect(panel()!.textContent).toContain("Web team");
  });

  it("Clear posts clearPeople and is disabled while nobody is chosen", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_CHOSEN);
    await open();
    const clear = () =>
      [...panel()!.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Clear")!;
    await userEvent.click(clear());
    expect(h.posted).toContainEqual({ type: "clearPeople" });
    await act(async () => root?.unmount());
    host?.remove();
    const h2 = installHarness();
    await mount(h2, WHOLE_TEAM_NOBODY);
    await open();
    expect(clear().disabled).toBe(true);
  });

  it("Escape closes it and the focus goes back to People; a click outside closes it too", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_CHOSEN);
    await open();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(panel()).toBeNull());
    expect(document.activeElement).toBe(peopleButton());
    await open();
    await userEvent.click(host!.querySelector(".tl-axis-row, .tl-view")!);
    await vi.waitFor(() => expect(panel()).toBeNull());
  });

  it("shows skeleton rows while the members are read, and Retry when the teams failed", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_LOADING);
    await open();
    expect(panel()!.getAttribute("aria-busy")).toBe("true");
    expect(panel()!.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0);
    expect(tick("Iris Mendel").checked).toBe(true);
    await act(async () => h.send({ type: "model", seq: 0, model: WHOLE_TEAM_FAILED }));
    expect(panel()!.textContent).toContain("Your teams could not be read.");
    const retry = [...panel()!.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Retry",
    )!;
    await userEvent.click(retry);
    expect(h.posted).toContainEqual({ type: "retryTeam" });
    expect(tick("Iris Mendel").checked).toBe(true);
  });

  describe("in a narrow tab", () => {
    afterEach(async () => {
      await page.viewport(414, 896);
    });
    const inside = (el: Element) => {
      const r = el.getBoundingClientRect();
      const w = document.documentElement.clientWidth;
      return { left: r.left, right: r.right, w };
    };

    for (const width of [260, 340, 560, 1200]) {
      it(`keeps the picker inside the tab at ${String(width)} px`, async () => {
        await page.viewport(width, 800);
        const h = installHarness();
        await mount(h, WHOLE_TEAM_CHOSEN);
        host!.style.width = "100%";
        await open();
        const r = inside(panel()!);
        expect(r.left).toBeGreaterThanOrEqual(0);
        expect(r.right).toBeLessThanOrEqual(r.w);
        // Clear and the sub-labels are not cut.
        const clear = [...panel()!.querySelectorAll("button")].find(
          (b) => b.textContent?.trim() === "Clear",
        )!;
        expect(inside(clear).right).toBeLessThanOrEqual(r.w);
        const via = rowOf("Tom Reyes").querySelector("span:last-child")!;
        expect(inside(via).right).toBeLessThanOrEqual(r.w);
      });
    }

    it("shifts left when the button is near the right edge", async () => {
      await page.viewport(560, 800);
      const h = installHarness();
      await mount(h, WHOLE_TEAM_CHOSEN);
      host!.style.width = "100%";
      const button = peopleButton()!;
      // Push the toggle and People to the far right of the header.
      const left = button.parentElement!.parentElement!;
      left.style.justifyContent = "flex-end";
      left.style.width = "100%";
      // The search (042) would take the room left over.
      left.querySelector<HTMLElement>('[role="search"]')!.parentElement!.style.display = "none";
      await open();
      expect(button.getBoundingClientRect().right).toBeGreaterThan(520);
      const r = inside(panel()!);
      expect(r.left).toBeGreaterThanOrEqual(0);
      expect(r.right).toBeLessThanOrEqual(r.w);
    });

    it("opening it does not scroll the timeline or the page sideways", async () => {
      await page.viewport(340, 800);
      const h = installHarness();
      await mount(h, WHOLE_TEAM_CHOSEN);
      host!.style.width = "100%";
      const scroller = host!.querySelector<HTMLElement>(".tl-scroll")!;
      await act(async () => scroller.scrollTo(120, 0));
      const before = [scroller.scrollLeft, document.scrollingElement!.scrollLeft];
      expect(before[0]).toBeGreaterThan(0);
      await open();
      const head = host!.querySelector<HTMLElement>(".tl-head")!;
      expect([scroller.scrollLeft, document.scrollingElement!.scrollLeft, head.scrollLeft]).toEqual(
        [...before, 0],
      );
    });
  });

  it("draws names from the settings as text, never as markup", async () => {
    const h = installHarness();
    const evil = '<img src=x onerror="window.__pwned=1"><b>Eve</b>';
    await mount(h, {
      ...WHOLE_TEAM_NOBODY,
      people: {
        count: 1,
        teams: [
          {
            id: "t",
            name: evil,
            projectId: "p",
            ticked: false,
            state: "ready",
          },
        ],
        people: [{ id: "e", name: evil, uniqueName: evil, chosen: true }],
      },
    });
    await open();
    expect(panel()!.querySelector("img, b")).toBeNull();
    expect(panel()!.textContent).toContain(evil);
    expect((window as { __pwned?: number }).__pwned).toBeUndefined();
  });
});

describe("Whole team: one section per person (015 US2)", () => {
  /** The person's section header (its cell and its first row). */
  const band = (name: string) =>
    [
      ...(host?.querySelectorAll<HTMLElement>("section[data-person] > [data-section-header]") ??
        []),
    ].find((h) => h.children[0]?.textContent?.includes(name))!;
  /** Its fold button. */
  const head = (name: string) => band(name).querySelector<HTMLElement>("button[aria-expanded]")!;
  const sectionOf = (id: string) =>
    host!.querySelector<HTMLElement>(`section[data-person="${id}"]`)!;
  const footer = () => host!.querySelector("footer")!;
  const posted = (h: Harness, type: string) =>
    h.posted.filter((m) => (m as { type: string }).type === type);

  it("nobody chosen: only your section, the hint is in the footer and nowhere else", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_NOBODY);
    expect(host!.querySelectorAll("section[data-person]")).toHaveLength(1);
    expect(footer().textContent).toContain(
      "Only your work is shown. Choose teammates or a whole team with People to see their work under yours.",
    );
    expect(host!.querySelector(".tl-head")!.textContent).not.toContain("Only your work");
    expect(host!.querySelector(".tl-rows")!.textContent).not.toContain("Only your work");
  });

  it("ready: You first, then the others with a header each; one folded, one without work", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const ids = [...host!.querySelectorAll<HTMLElement>("section[data-person]")].map(
      (s) => s.dataset["person"],
    );
    expect(ids).toEqual(["me", "iris", "tom", "maya"]);
    expect(band("You").textContent).toContain("3 open");
    expect(head("Iris Mendel").getAttribute("aria-expanded")).toBe("true");
    expect(band("Iris Mendel").textContent).toContain("your #124 waits on Iris");
    expect(band("Iris Mendel").textContent).toContain("3 open · 1 done");
    // Folded: the header only.
    expect(head("Tom Reyes").getAttribute("aria-expanded")).toBe("false");
    expect(sectionOf("tom").querySelector("[data-row-id]")).toBeNull();
    // Chosen without work items: still a section, and it says so.
    expect(sectionOf("maya").textContent).toContain("No work item in these iterations");
    expect(sectionOf("iris").textContent).not.toContain("No work item");
    expect(sectionOf("me").textContent).not.toContain("No work item");
  });

  it("the summary is the user's move in amber, the rest muted; names are text, never markup", async () => {
    const h = installHarness();
    const evil = '<img src=x onerror="window.__pwned=1"><b>Eve</b>';
    await mount(h, {
      ...WHOLE_TEAM_READY,
      personSections: WHOLE_TEAM_READY.personSections.map((p) =>
        p.id === "maya" ? { ...p, name: evil, summary: evil } : p,
      ),
    });
    expect(sectionOf("maya").querySelector("img, b")).toBeNull();
    expect(sectionOf("maya").textContent).toContain(evil);
    expect((window as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it("others' rows are read-only: no Create pull request, no Checkout, no button of a row", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const iris = sectionOf("iris");
    expect(iris.querySelector("[data-row-id='iris/p145']")).not.toBeNull();
    expect(iris.textContent).not.toContain("Create pull request");
    expect(iris.textContent).not.toContain("Checkout");
    // Only the header, the section toggles, the badges (links) and the row labels are controls.
    const controls = [...iris.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(controls.every((c) => !/create|checkout/i.test(c ?? ""))).toBe(true);
    // Yours keeps its buttons.
    expect(sectionOf("me").textContent).toContain("Checkout");
  });

  it("a row of someone else carrying an action still draws no button", async () => {
    const h = installHarness();
    const model: TimelineModel = {
      ...WHOLE_TEAM_READY,
      personSections: WHOLE_TEAM_READY.personSections.map((p) =>
        p.id !== "iris"
          ? p
          : {
              ...p,
              sections: p.sections.map((s) => ({
                ...s,
                rows: s.rows.map((r) => ({
                  ...r,
                  action: {
                    kind: "createPr" as const,
                    label: "Create pull request",
                    key: "148",
                  },
                  children: r.children?.map((c) => ({
                    ...c,
                    action: {
                      kind: "createPr" as const,
                      label: "Create pull request",
                      key: "148",
                    },
                  })),
                })),
              })),
            },
      ),
    };
    await mount(h, model);
    expect(sectionOf("iris").textContent).not.toContain("Create pull request");
  });

  it("says after the bar what links a row to you; CI failed has no details", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const iris = sectionOf("iris");
    expect(iris.textContent).toContain("your review 5 h");
    expect(iris.textContent).toContain("Iris waits");
    expect(iris.textContent).toContain("your #124 waits on it");
    const pr = iris.querySelector("[data-row-id='iris/p145']")!;
    expect(pr.textContent).toContain("CI failed");
    // The approximate start is marked.
    expect(pr.querySelector("[class*='approx']")).not.toBeNull();
  });

  it("the header folds the section: foldPerson, by click and by Enter", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    await userEvent.click(head("Iris Mendel"));
    expect(h.posted).toContainEqual({ type: "foldPerson", id: "iris" });
    head("Tom Reyes").focus();
    await userEvent.keyboard("{Enter}");
    expect(h.posted).toContainEqual({ type: "foldPerson", id: "tom" });
    await userEvent.click(head("You"));
    expect(h.posted).toContainEqual({ type: "foldPerson", id: "me" });
  });

  it("another person's own sections fold by foldPersonSection; yours by fold", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const done = [...sectionOf("iris").querySelectorAll("button[aria-expanded]")].find((b) =>
      b.textContent?.includes("DONE"),
    )!;
    await userEvent.click(done);
    expect(h.posted).toContainEqual({
      type: "foldPersonSection",
      id: "iris",
      section: "done",
      folded: false,
    });
    const mine = [...sectionOf("me").querySelectorAll("button[aria-expanded]")].find((b) =>
      b.textContent?.includes("Finished"),
    )!;
    await userEvent.click(mine);
    expect(posted(h, "fold")).toContainEqual({ type: "fold", section: "done" });
  });

  it("WAITING FOR REVIEW of a person: read-only rows with their label, open at first (015 US3)", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const iris = sectionOf("iris");
    const waiting = [...iris.querySelectorAll("section")].find(
      (x) => x.getAttribute("aria-label") === "WAITING FOR REVIEW",
    )!;
    expect(waiting.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded")).toBe(
      "true",
    );
    const rows = [...waiting.querySelectorAll("[data-row-id]")];
    expect(rows.map((r) => r.getAttribute("data-row-id"))).toEqual([
      "iris/r45",
      "iris/r160",
      "iris/r162",
    ]);
    expect(rows[0]!.textContent).toContain("your PR");
    expect(rows[1]!.textContent).toContain("Tom Reyes · required");
    for (const r of rows) {
      expect(r.getAttribute("data-read-only")).toBe("true");
      // The badge (opens the PR) is the only control of the row.
      // 057: the RefBadge is a kit button now, no module class; its name is its tooltip.
      expect(
        [...r.querySelectorAll("button")].every((b) =>
          b.getAttribute("aria-label")?.startsWith("Pull request"),
        ),
      ).toBe(true);
      expect(r.textContent).not.toContain("Checkout");
    }
    // The PR badge opens it in the browser, like another person's other PR rows.
    await userEvent.click(rows[1]!.querySelector("button")!);
    expect(posted(h, "openPr")).toContainEqual({ type: "openPr", key: "160" });
    // Folding it is remembered per person.
    await userEvent.click(waiting.querySelector("button[aria-expanded]")!);
    expect(h.posted).toContainEqual({
      type: "foldPersonSection",
      id: "iris",
      section: "waiting",
      folded: true,
    });
  });

  it("a person without work shows 'No work item' and their folded WAITING FOR REVIEW", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const maya = sectionOf("maya");
    expect(maya.textContent).toContain("No work item in these iterations");
    const waiting = [...maya.querySelectorAll("section")].find(
      (x) => x.getAttribute("aria-label") === "WAITING FOR REVIEW",
    )!;
    expect(waiting.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded")).toBe(
      "false",
    );
    expect(waiting.querySelector("[data-row-id]")).toBeNull();
  });

  it("a waiting row whose publication is read says so, and the footer says what is read", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_PUBLICATION_LOADING);
    const row = sectionOf("iris").querySelector("[data-row-id='iris/r162']")!;
    expect(row.getAttribute("aria-busy")).toBe("true");
    expect(row.textContent).toContain("reading…");
    expect(row.querySelector("[class*='approx']")).not.toBeNull();
    expect(
      sectionOf("iris").querySelector("[data-row-id='iris/r45']")?.getAttribute("aria-busy"),
    ).toBeNull();
    expect(footer().textContent).toContain("Reading when 1 pull request was published");
  });

  it("closing another person's row sends the full set of open ids, theirs prefixed", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const label = sectionOf("iris").querySelector<HTMLElement>(
      "[data-row-id='iris/141'] [data-row-label] button[aria-expanded]",
    )!;
    await userEvent.click(label);
    expect(posted(h, "expand").at(-1)).toEqual({ type: "expand", ids: [] });
  });

  it("hovering another person's PR reads nothing: no hoverPr", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const pr = sectionOf("iris").querySelector<HTMLElement>("[data-row-id='iris/p145']")!;
    await userEvent.hover(pr);
    expect(posted(h, "hoverPr")).toHaveLength(0);
  });

  it("a patch updates a row of another person", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const row = WHOLE_TEAM_READY.personSections[1]!.sections[0]!.rows[1]!;
    await act(async () =>
      h.send({
        type: "rowsPatch",
        rows: [{ ...row, label: { ...row.label, title: "Patched title" } }],
      }),
    );
    expect(sectionOf("iris").textContent).toContain("Patched title");
  });

  it("loading: skeleton rows for those whose work is being read, never 'No work item'; the text is in the footer", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_WORK_LOADING);
    expect(host!.textContent).not.toContain("No work item");
    expect(sectionOf("sam").querySelectorAll("[aria-hidden='true']").length).toBeGreaterThan(0);
    expect(sectionOf("iris").querySelectorAll("[data-row-id]")).toHaveLength(0);
    expect(footer().textContent).toContain("Loading the team's work: the work items of 2 people");
    // Nothing is said anywhere else.
    expect(host!.querySelector(".tl-head")!.textContent).not.toContain("Loading the work");
    expect(host!.querySelector(".tl-rows")!.textContent).not.toContain("Loading the work");
    // The user's section is drawn at once.
    expect(sectionOf("me").textContent).toContain("Export the sprint report as CSV");
  });

  it("failed: only your section, the error and Retry in the footer; no skeleton, no 'No work item'", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_WORK_FAILED);
    expect(host!.querySelectorAll("section[data-person]")).toHaveLength(1);
    expect(host!.textContent).not.toContain("No work item");
    const alert = footer().querySelector("[role='alert']")!;
    expect(alert.textContent).toContain("The team's work could not be read");
    expect(alert.textContent).toContain("Azure DevOps did not answer.");
    await userEvent.click(
      [...alert.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Retry")!,
    );
    expect(h.posted).toContainEqual({ type: "retryTeam" });
  });

  it("the footer names the owners of the asleep items", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_ASLEEP);
    expect(footer().textContent).toContain("(you)");
    expect(footer().textContent).toContain("(Iris)");
  });

  it("Mine draws what it drew: no person header, no owner in the footer", async () => {
    const h = installHarness();
    await mount(h, ASLEEP);
    expect(host!.querySelectorAll("section[data-person]")).toHaveLength(0);
    expect(footer().textContent).not.toContain("(you)");
  });

  it("the header and the rail line up with the axis' label column", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    const axisLabelEl = host!.querySelector('.tl-axis-row [role="toolbar"]')!.parentElement!;
    const axisLane = axisLabelEl.nextElementSibling!.getBoundingClientRect().left;
    const axisLabel = axisLabelEl.getBoundingClientRect();
    // The person's cell and the first row's label share the axis' label column.
    const bar = band("Iris Mendel");
    const first = bar.children[1]!.children[0]!;
    expect(first.children[1]!.getBoundingClientRect().left).toBeCloseTo(axisLane, 0);
    expect(
      bar.children[0]!.getBoundingClientRect().width +
        first.children[0]!.getBoundingClientRect().width,
    ).toBeCloseTo(axisLabel.width, 0);
    const row = sectionOf("iris").querySelector("[data-row-id='iris/143']")!;
    expect(row.children[1]!.getBoundingClientRect().left).toBeCloseTo(axisLane, 0);
  });

  it("the link text never sits under a marker of its row, in both densities", async () => {
    const h = installHarness();
    const model: TimelineModel = {
      ...WHOLE_TEAM_READY,
      personSections: WHOLE_TEAM_READY.personSections.map((p) =>
        p.id !== "iris"
          ? p
          : {
              ...p,
              sections: p.sections.map((s) => ({
                ...s,
                rows: s.rows.map((r) =>
                  r.id !== "iris/143"
                    ? r
                    : {
                        ...r,
                        linkText: "your review 5 h",
                        linkTone: "need" as const,
                        marks: [
                          {
                            at: (r.spans.at(-1)?.to ?? 0) + 0.5,
                            kind: "conflict" as const,
                            tone: "warn" as const,
                            count: 1,
                            tooltip: ["Merge conflicts"],
                          },
                        ],
                      },
                ),
              })),
            },
      ),
    };
    await mount(h, model);
    for (const density of ["comfortable", "compact"]) {
      if (density === "compact")
        await userEvent.click(host!.querySelector('button[aria-label="Compact rows"]')!);
      const row = sectionOf("iris").querySelector("[data-row-id='iris/143']")!;
      const link = [...row.querySelectorAll("span")].find(
        (s) => s.children.length === 0 && s.textContent === "your review 5 h",
      )!;
      const a = link.getBoundingClientRect();
      const marks = [...row.querySelectorAll("[role='img']")];
      expect(marks.length, density).toBeGreaterThan(0);
      for (const m of marks) {
        const b = m.getBoundingClientRect();
        const apart =
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart, `${density}: ${m.getAttribute("aria-label")}`).toBe(true);
      }
    }
  });

  describe("the team error in a narrow tab", () => {
    afterEach(async () => {
      await page.viewport(414, 896);
    });
    it("wraps instead of being cut, and Retry stays visible at 340 px", async () => {
      await page.viewport(340, 800);
      const h = installHarness();
      await mount(h, WHOLE_TEAM_WORK_FAILED);
      host!.style.width = "100%";
      await act(async () => undefined);
      const alert = footer().querySelector<HTMLElement>("[role='alert']")!;
      const text = alert.querySelector<HTMLElement>("span")!;
      expect(text.textContent).toContain("Azure DevOps did not answer.");
      // Not cut: no hidden width, no hidden line.
      expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
      expect(text.scrollHeight).toBeLessThanOrEqual(text.clientHeight + 1);
      const retry = [...alert.querySelectorAll("button")].find((b) => b.textContent === "Retry")!;
      const r = retry.getBoundingClientRect();
      expect(r.right).toBeLessThanOrEqual(document.documentElement.clientWidth);
      expect(r.width).toBeGreaterThan(0);
    });
  });

  describe("in a narrow and in a wide tab", () => {
    afterEach(async () => {
      await page.viewport(414, 896);
    });
    for (const width of [340, 1200]) {
      for (const [name, model] of [
        ["ready", WHOLE_TEAM_READY],
        ["days off", WHOLE_TEAM_DAYS_OFF],
        ["Mine with days off", MINE_DAYS_OFF],
        ["publication loading", WHOLE_TEAM_PUBLICATION_LOADING],
        ["loading", WHOLE_TEAM_WORK_LOADING],
        ["failed", WHOLE_TEAM_WORK_FAILED],
        ["nobody", WHOLE_TEAM_NOBODY],
      ] as const) {
        it(`${name} at ${String(width)} px: the page does not overflow`, async () => {
          await page.viewport(width, 800);
          const h = installHarness();
          await mount(h, model);
          host!.style.width = "100%";
          await act(async () => undefined);
          const doc = document.documentElement;
          expect(doc.scrollWidth).toBeLessThanOrEqual(doc.clientWidth);
          expect(document.body.scrollWidth).toBeLessThanOrEqual(doc.clientWidth);
          // The footer stays inside the tab, whatever it says.
          expect(footer().getBoundingClientRect().right).toBeLessThanOrEqual(doc.clientWidth);
          for (const b of footer().querySelectorAll("button"))
            expect(b.getBoundingClientRect().right).toBeLessThanOrEqual(doc.clientWidth);
        });
      }
    }
  });
});

describe("days off (015 US4; TIMELINE-60..62)", () => {
  const hatches = () => [...(host?.querySelectorAll<HTMLElement>("[data-days-off]") ?? [])];
  const strip = () => host!.querySelector<HTMLElement>("[data-off-strip]")!;
  const sectionOf = (id: string) =>
    host!.querySelector<HTMLElement>(`section[data-person="${id}"]`)!;

  afterEach(async () => {
    await page.viewport(414, 896);
  });

  it("the hatch does not catch the pointer: what is under it answers", async () => {
    await page.viewport(1300, 900);
    const h = installHarness();
    await mount(h, MINE_DAYS_OFF);
    expect(hatches()).toHaveLength(1);
    const layer = hatches()[0]!.parentElement!;
    expect(getComputedStyle(layer).pointerEvents).toBe("none");
    expect(getComputedStyle(hatches()[0]!).pointerEvents).toBe("none");
    const r = hatches()[0]!.getBoundingClientRect();
    // Over a row's lane, the point is not answered by the hatch: a row (or the grid) is under it.
    const row = host!.querySelector<HTMLElement>("[data-row-id]")!.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, row.top + row.height / 2);
    expect(hit).not.toBeNull();
    expect(hit!.closest(".tl-lines")).toBeNull();
    expect(hit!.closest("[data-row-id]")).not.toBeNull();
  });

  it("the stripes of a day off are hatched", async () => {
    const h = installHarness();
    await mount(h, MINE_DAYS_OFF);
    const image = getComputedStyle(hatches()[0]!).backgroundImage;
    expect(image).toContain("repeating-linear-gradient(135deg");
  });

  it("the band of a team day off goes on from the axis through the headers to the last row", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_DAY_BAND);
    const rect = (sel: string) => host!.querySelector<HTMLElement>(sel)!.getBoundingClientRect();
    const axis = rect("[data-axis-band]");
    const grid = rect("[data-grid-band]");
    // Only the axis' 1 px bottom line between the two.
    expect(grid.top - axis.bottom).toBeLessThanOrEqual(1.5);
    expect(Math.round(grid.bottom)).toBe(Math.round(rect(".tl-body").bottom));
    const heads = [...host!.querySelectorAll<HTMLElement>("[data-day-band]")];
    expect(heads).toHaveLength(WHOLE_TEAM_DAY_BAND.personSections.length);
    for (const r of [axis, ...heads.map((e) => e.getBoundingClientRect())]) {
      expect(r.left).toBeCloseTo(grid.left, 0);
      expect(r.right).toBeCloseTo(grid.right, 0);
    }
  });

  it("Mine: the user's own days off over all rows; the date row keeps the day's date, with the tooltip", async () => {
    const h = installHarness();
    await mount(h, MINE_DAYS_OFF);
    expect(host!.querySelector("[data-off-strip]")).toBeNull();
    const mark = host!.querySelector<HTMLElement>('[data-mark="OFF"]')!;
    expect(mark.textContent).toBe("");
    expect(mark.getAttribute("title")).toBe("Off on Fr 27");
    const label = [...host!.querySelectorAll<HTMLElement>("[data-label]")].find(
      (l) => l.getAttribute("title") === "Off on Fr 27",
    );
    expect(label?.textContent).toBe("Fr 27");
    const body = host!.querySelector<HTMLElement>(".tl-body")!.getBoundingClientRect();
    const layer = hatches()[0]!.getBoundingClientRect();
    expect(Math.round(layer.top)).toBe(Math.round(body.top));
    expect(Math.round(layer.bottom)).toBe(Math.round(body.bottom));
  });

  it("Mine keeps 014's layout: the axis is as tall with and without days off, no strip", async () => {
    const h = installHarness();
    await mount(h, READY);
    const axis = () => host!.querySelector<HTMLElement>(".tl-axis-row")!.getBoundingClientRect();
    const before = {
      height: axis().height,
      rows: host!.querySelector(".tl-rows")!.getBoundingClientRect().top,
    };
    await act(async () => h.send({ type: "model", seq: 0, model: MINE_DAYS_OFF }));
    expect(axis().height).toBe(before.height);
    expect(host!.querySelector(".tl-rows")!.getBoundingClientRect().top).toBe(before.rows);
    expect(host!.querySelector("[data-off-strip]")).toBeNull();
  });

  it("Whole team reserves the strip before any day off arrives, so nothing jumps", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_READY);
    expect(strip().getBoundingClientRect().height).toBe(28);
    const before = host!.querySelector<HTMLElement>(".tl-rows")!.getBoundingClientRect().top;
    await act(async () => h.send({ type: "model", seq: 0, model: WHOLE_TEAM_DAYS_OFF }));
    expect(host!.querySelector<HTMLElement>(".tl-rows")!.getBoundingClientRect().top).toBe(before);
  });

  it("Whole team: OFF in the person's header with its tooltip, the hatch over their rows only", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_DAYS_OFF);
    const iris = sectionOf("iris");
    const marks = [
      ...iris.querySelectorAll<HTMLElement>("[title$='off We 18 – Th 19'], [title$='off Fr 27']"),
    ].filter((m) => m.textContent === "OFF");
    expect(marks.map((m) => m.getAttribute("title"))).toEqual([
      "Iris Mendel · off We 18 – Th 19",
      "Iris Mendel · off Fr 27",
    ]);
    expect(marks.every((m) => m.textContent === "OFF")).toBe(true);
    expect(iris.querySelectorAll("[data-days-off-layer] [data-days-off]")).toHaveLength(2);
    // Folded: the header's mark stays, the rows' hatch goes with the rows.
    expect(sectionOf("tom").querySelector("[data-days-off-layer]")).toBeNull();
    expect(sectionOf("tom").textContent).toContain("OFF");
    expect(iris.textContent).toContain("3 days off");
    expect(sectionOf("tom").textContent).toContain("1 day off");
  });

  it("Whole team: the avatars of who is off above each day; three at most then +N, the user amber", async () => {
    const h = installHarness();
    await mount(h, WHOLE_TEAM_DAYS_OFF);
    expect(strip().dataset["offStrip"]).toBe("team");
    const cells = [...strip().querySelectorAll<HTMLElement>("[data-off-day]")];
    expect(cells.map((c) => c.dataset["offDay"])).toEqual([
      "2026-11-18",
      "2026-11-19",
      "2026-11-27",
    ]);
    const friday = cells[2]!;
    expect(friday.querySelector("[role='img']")!.getAttribute("title")).toBe(
      "Off on Fr 27: Iris Mendel, Maya Okafor, Tom Reyes, You",
    );
    // The user's amber ring first, then what fits at this zoom (20 px avatars), "+N" for the rest.
    expect(friday.textContent).toContain("Y");
    expect(friday.textContent).toContain("+2");
    expect(friday.querySelectorAll("[role='img'] [role='img']")).toHaveLength(1);
    const ring = [...friday.querySelectorAll<HTMLElement>("span")].find(
      (e) => e.textContent === "Y",
    )!;
    expect(getComputedStyle(ring).borderTopColor).not.toBe(getComputedStyle(friday).borderTopColor);
    expect(cells[0]!.querySelector("[role='img']")!.getAttribute("title")).toBe(
      "Off on We 18: Iris Mendel",
    );
  });

  const hit = (a: DOMRect, b: DOMRect): boolean =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  it("today on a day off (Mine): today's chip shows no OFF", async () => {
    await page.viewport(1300, 900);
    const h = installHarness();
    await mount(h, MINE_TODAY_OFF);
    // No OFF on today's day: neither in the chip nor beside it.
    expect(host!.querySelector('[data-mark="OFF"]')).toBeNull();
    expect(host!.querySelector("[data-today-chip]")?.textContent).not.toContain("OFF");
  });

  it("today on a day off: the avatars of the strip are in their own row, not under today's chip (Whole team)", async () => {
    await page.viewport(1300, 900);
    const h = installHarness();
    await mount(h, WHOLE_TEAM_TODAY_OFF);
    const cell = strip().querySelector<HTMLElement>("[data-off-day]")!.getBoundingClientRect();
    expect(
      hit(cell, host!.querySelector<HTMLElement>("[data-today-chip]")!.getBoundingClientRect()),
    ).toBe(false);
  });

  it("the hatch is under the bars and labels: they keep full contrast", async () => {
    const h = installHarness();
    await mount(h, MINE_DAYS_OFF);
    const layer = host!.querySelector<HTMLElement>(".tl-lines")!;
    expect(layer.compareDocumentPosition(host!.querySelector(".tl-rows")!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(getComputedStyle(layer).zIndex).toBe("auto");
  });
});

// ---- 016 US1: photos on the timeline page (T022) ----------------------------------------------

describe("avatars on the timeline page (016 T022)", () => {
  const IRIS1 = "aad.iris-1";
  const IRIS2 = "aad.iris-2";
  const FAY = "aad.fay";
  const TOM = "aad.tom";
  const REV = "aad.reviewer";
  const ME = "aad.me";
  const DAY = "2026-11-27";

  const childPr = EXPANDED.sections[0]!.rows[0]!.children![0]!;
  const expanded = {
    ...EXPANDED.sections[0]!.rows[0]!,
    children: [
      {
        ...childPr,
        marks: [
          {
            at: 2,
            kind: "reviewer" as const,
            count: 1,
            tooltip: ["Rita Reviewer added"],
            person: "Rita Reviewer",
            personKey: REV,
          },
          {
            at: 3,
            kind: "vote" as const,
            tone: "ok" as const,
            count: 1,
            tooltip: ["Nora Nokey approved"],
            person: "Nora Nokey",
          },
        ],
      },
    ],
  };
  const you = WHOLE_TEAM_DAYS_OFF.personSections[0]!;
  const MODEL: TimelineModel = {
    ...WHOLE_TEAM_DAYS_OFF,
    view: { ...WHOLE_TEAM_DAYS_OFF.view, eventsAlwaysVisible: true },
    axis: axisWithOff({
      [DAY]: [
        { name: "You", you: true },
        { name: "Iris Mendel", you: false, personKey: IRIS1 },
        { name: "Iris Mendel", you: false, personKey: IRIS2 },
      ],
      "2026-11-26": [
        { name: "Fay Broken", you: false, personKey: FAY },
        { name: "Maya Okafor", you: false },
      ],
    }),
    personSections: [
      {
        ...you,
        sections: you.sections.map((sec, i) =>
          i === 0 ? { ...sec, rows: [expanded, ...sec.rows.slice(1)] } : sec,
        ),
      },
      { ...IRIS_PERSON, personKey: IRIS1 },
      { ...TOM_FOLDED, id: "iris-b", name: "Iris Mendel", personKey: IRIS2 },
      { ...MAYA_EMPTY, id: "fay", name: "Fay Broken", personKey: FAY },
      MAYA_WAITING,
      { ...TOM_FOLDED, personKey: TOM },
    ],
    people: {
      ...WHOLE_TEAM_DAYS_OFF.people,
      people: [
        { id: "i1", name: "Iris Mendel", chosen: true, personKey: IRIS1 },
        { id: "i2", name: "Iris Mendel", chosen: true, personKey: IRIS2 },
        { id: "t", name: "Tom Reyes", chosen: true, personKey: TOM },
        { id: "f", name: "Fay Broken", chosen: true, personKey: FAY },
        { id: "m", name: "Maya Okafor", chosen: true },
      ],
    },
  };

  const section = (id: string) => host!.querySelector<HTMLElement>(`[data-person="${id}"]`)!;
  const head = (id: string) => boxes(section(id))[0]!;
  const strip = (day: string) => host!.querySelector<HTMLElement>(`[data-off-day="${day}"]`)!;
  const mark = (label: string) => host!.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;
  const markBox = (label: string) => mark(label).querySelector<HTMLElement>('[role="img"]')!;
  const panel = () => host!.querySelector<HTMLElement>('[role="dialog"][aria-label="People"]')!;
  const openPicker = async () =>
    userEvent.click(
      host!.querySelector<HTMLButtonElement>('.tl-head button[aria-label^="People"]')!,
    );

  it("asks for the keys drawn, once each", async () => {
    const h = installHarness();
    await mount(h, MODEL);
    await vi.waitFor(() =>
      expect(wantedKeys(h).sort()).toEqual([FAY, IRIS1, IRIS2, REV, TOM].sort()),
    );
    const asked = wantedCount(h);
    await act(async () => sendAvatars(h, { [IRIS1]: PHOTO_A }));
    expect(wantedCount(h)).toBe(asked);
  });

  it("a photo reaches the person's section, the day off, the reviewer mark and the picker", async () => {
    const h = installHarness();
    await mount(h, MODEL);
    await act(async () =>
      sendAvatars(h, { [IRIS1]: PHOTO_A, [TOM]: PHOTO_B, [REV]: PHOTO_B, [FAY]: PHOTO_A }),
    );
    // PersonSection
    await photoDrawn(head("iris"));
    expect(photoOf(head("iris"))).toBe(PHOTO_A);
    expect(photoOf(head("tom"))).toBe(PHOTO_B);
    // TimelineChildRows: the reviewer's mark, and a vote of someone known by name
    const rev = markBox("Rita Reviewer added");
    await photoDrawn(rev);
    expect(photoOf(rev)).toBe(PHOTO_B);
    expect(lettersOf(markBox("Nora Nokey approved"))).toBe("NN");
    expect(photoOf(markBox("Nora Nokey approved"))).toBeNull();
    // The who-is-off strip of the axis
    const off = boxes(strip(DAY), "Iris Mendel");
    await photoDrawn(off[0]!);
    expect(photoOf(off[0]!)).toBe(PHOTO_A);
    // PeoplePicker
    await openPicker();
    const picker = boxes(panel(), "Tom Reyes")[0]!;
    await photoDrawn(picker);
    expect(photoOf(picker)).toBe(PHOTO_B);
  });

  it("a photo moves nothing and keeps scroll, focus and the folds", async () => {
    const h = installHarness();
    await mount(h, MODEL);
    const scroll = host!.querySelector<HTMLElement>(".tl-scroll")!;
    scroll.scrollTop = 30;
    scroll.scrollLeft = 20;
    const [top, left] = [scroll.scrollTop, scroll.scrollLeft];
    const focus = host!.querySelector<HTMLElement>('button[aria-label="Refresh"]')!;
    focus.focus();
    // Without the avatars: a drawn photo takes the place of its initials.
    const textOf = (el: Element) => {
      const copy = el.cloneNode(true) as Element;
      copy.querySelectorAll('[data-slot="avatar"]').forEach((a) => a.remove());
      return copy.textContent;
    };
    const folded = textOf(section("tom"));
    const all = () => [
      ...rects(boxes(host!)),
      ...rects(
        host!.querySelectorAll("[data-person], [data-off-day], .tl-head button, [role='img']"),
      ),
    ];
    const before = all();
    await act(async () =>
      sendAvatars(
        h,
        { [IRIS1]: PHOTO_A, [IRIS2]: PHOTO_B, [TOM]: PHOTO_B, [REV]: PHOTO_A },
        { me: ME },
      ),
    );
    await photoDrawn(head("iris"));
    await photoDrawn(markBox("Rita Reviewer added"));
    expect(all()).toEqual(before);
    expect([scroll.scrollTop, scroll.scrollLeft]).toEqual([top, left]);
    expect(document.activeElement).toBe(focus);
    expect(textOf(section("tom"))).toBe(folded);
  });

  it("shows initials with no photo, a photo that cannot be drawn and a person known by name", async () => {
    const h = installHarness();
    await mount(h, MODEL);
    await act(async () => sendAvatars(h, { [IRIS1]: PHOTO_A, [FAY]: BROKEN, [TOM]: null }));
    await photoDrawn(head("iris"));
    await photoGone(head("fay"));
    expect(lettersOf(head("fay"))).toBe("FB");
    expect(lettersOf(head("tom"))).toBe("TR");
    expect(photoOf(head("tom"))).toBeNull();
    expect(lettersOf(head("maya"))).toBe("MO");
    expect(photoOf(head("maya"))).toBeNull();
    // The day off of Fay (broken) and Maya (no key) keep their initials.
    const day = strip("2026-11-26");
    await photoGone(boxes(day, "Fay Broken")[0]!);
    expect(lettersOf(boxes(day, "Fay Broken")[0]!)).toBe("FB");
    expect(lettersOf(boxes(day, "Maya Okafor")[0]!)).toBe("MO");
  });

  it("two people of one name show their own photos, in the sections, the axis and the picker", async () => {
    const h = installHarness();
    await mount(h, MODEL);
    await act(async () => sendAvatars(h, { [IRIS1]: PHOTO_A, [IRIS2]: PHOTO_B }));
    await photoDrawn(head("iris"));
    await photoDrawn(head("iris-b"));
    expect(photoOf(head("iris"))).toBe(PHOTO_A);
    expect(photoOf(head("iris-b"))).toBe(PHOTO_B);
    const off = boxes(strip(DAY), "Iris Mendel");
    expect(off).toHaveLength(2);
    await photoDrawn(off[0]!);
    await photoDrawn(off[1]!);
    expect(off.map(photoOf)).toEqual([PHOTO_A, PHOTO_B]);
    await openPicker();
    const rows = boxes(panel(), "Iris Mendel");
    expect(rows).toHaveLength(2);
    await photoDrawn(rows[0]!);
    await photoDrawn(rows[1]!);
    expect(rows.map(photoOf)).toEqual([PHOTO_A, PHOTO_B]);
  });

  it("a full message empties the map and the page asks again", async () => {
    const h = installHarness();
    await mount(h, MODEL);
    await act(async () => sendAvatars(h, { [IRIS1]: PHOTO_A, [TOM]: PHOTO_B }));
    await photoDrawn(head("iris"));
    const asked = wantedKeys(h).length;
    await act(async () => sendAvatars(h, { [TOM]: PHOTO_B }, { full: true }));
    await photoGone(head("iris"));
    expect(lettersOf(head("iris"))).toBe("IM");
    await photoDrawn(head("tom"));
    await vi.waitFor(() =>
      expect(wantedKeys(h).slice(asked).sort()).toEqual([FAY, IRIS1, IRIS2, REV, TOM].sort()),
    );
  });

  it('"You" shows the user\'s photo in the section and on the day off', async () => {
    const h = installHarness();
    await mount(h, MODEL);
    const mine = () => section("me").querySelector<HTMLElement>('[aria-label="Assigned to you"]')!;
    expect(lettersOf(mine())).toBe("Y");
    await act(async () => sendAvatars(h, { [ME]: PHOTO_A }, { me: ME }));
    await photoDrawn(mine());
    expect(photoOf(mine())).toBe(PHOTO_A);
    await vi.waitFor(() =>
      expect(strip(DAY).querySelector("img")?.getAttribute("src")).toBe(PHOTO_A),
    );
  });

  it('photos off: initials within a second, the axis and "You" too, nothing moves, no reload; on: photos return (SC-005)', async () => {
    const h = installHarness();
    await mount(h, MODEL);
    const mine = () => section("me").querySelector<HTMLElement>('[aria-label="Assigned to you"]')!;
    await act(async () =>
      sendAvatars(
        h,
        { [IRIS1]: PHOTO_A, [TOM]: PHOTO_B, [REV]: PHOTO_B, [ME]: PHOTO_A },
        { me: ME },
      ),
    );
    await photoDrawn(head("iris"));
    await photoDrawn(mine());
    await vi.waitFor(() => expect(strip(DAY).querySelector("img")).not.toBeNull());
    const all = () => [
      ...rects(boxes(host!)),
      ...rects(
        host!.querySelectorAll("[data-person], [data-off-day], .tl-head button, [role='img']"),
      ),
    ];
    const before = all();
    const asked = wantedCount(h);
    const readies = () => h.posted.filter((m) => (m as { type?: string }).type === "ready").length;
    const ready = readies();
    const t0 = performance.now();
    await act(async () => sendAvatars(h, {}, { enabled: false, full: true }));
    await photoGone(head("iris"));
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(lettersOf(head("iris"))).toBe("IM");
    expect(lettersOf(mine())).toBe("Y");
    expect(strip(DAY).querySelector("img")).toBeNull();
    expect(lettersOf(markBox("Rita Reviewer added"))).toBe("RR");
    expect(host!.querySelectorAll("img[src^='data:image']")).toHaveLength(0);
    expect(all()).toEqual(before);
    expect(wantedCount(h)).toBe(asked);
    expect(readies()).toBe(ready);
    await act(async () =>
      sendAvatars(h, { [IRIS1]: PHOTO_A, [ME]: PHOTO_A }, { me: ME, enabled: true, full: true }),
    );
    await photoDrawn(head("iris"));
    await photoDrawn(mine());
    await vi.waitFor(() => expect(strip(DAY).querySelector("img")).not.toBeNull());
    expect(all()).toEqual(before);
    await vi.waitFor(() => expect(wantedCount(h)).toBeGreaterThan(asked));
  });
});

describe("the footer's loading note (022 FR-014)", () => {
  it("a ready timeline whose footer says it loads shows the note, without the skeleton", async () => {
    const h = installHarness();
    await mount(h, { ...READY, footer: { ...READY.footer, loading: "Refreshing the timeline" } });
    expect(host!.querySelector("footer")!.textContent).toContain("Refreshing the timeline");
    expect(host!.querySelector("[aria-busy='true']")).toBeNull();
  });
});

describe("render counts of the rows (037 T006)", () => {
  it("changing one of 50 rows redraws only that row", async () => {
    const h = installHarness();
    const base = READY.sections[0]!.rows[2]!;
    const rows = Array.from({ length: 50 }, (_, i) => ({
      ...base,
      id: `i${String(2000 + i)}`,
      label: { ...base.label, title: `Row ${String(i)}` },
    }));
    const model = (list: typeof rows): TimelineModel => ({
      ...READY,
      sections: [{ ...READY.sections[0]!, rows: list }],
    });
    // The count is held in the module while the host says `measure on`; fake timers post it.
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      await mount(h, model(rows));
      await act(async () => h.send({ type: "measure", on: true }));
      await act(async () => new Promise((r) => setTimeout(r, 300))); // late layout effects settle
      await act(async () => vi.advanceTimersByTime(10_000));
      h.posted.length = 0;
      const changed = rows.map((r, i) =>
        i === 7 ? { ...r, label: { ...r.label, title: "Changed" } } : r,
      );
      await act(async () => h.send({ type: "model", seq: 1, model: model(changed) }));
      await act(async () => vi.advanceTimersByTime(10_000));
      expect(text()).toContain("Changed");
      expect(h.posted.at(-1)).toMatchObject({ type: "renders", counts: { TimelineRow: 1 } });
    } finally {
      h.send({ type: "measure", on: false });
      vi.useRealTimers();
    }
  });
});

describe("find on the timeline (042/FR-018)", () => {
  const box = () => host!.querySelector<HTMLInputElement>('[role="search"] input')!;
  const row = (id: string) => host!.querySelector<HTMLElement>(`[data-row-id="${id}"]`);
  const opened = (h: Harness) =>
    h.posted.filter((m) =>
      /^(expand|fold|foldPerson|foldPersonSection)$/.test((m as { type: string }).type),
    );
  const search = async (query: string) => {
    await act(async () => userEvent.fill(box(), query));
    await act(async () => new Promise((done) => setTimeout(done, 300)));
  };

  it("typing lights the matches and fades the rest, and opens nothing", async () => {
    const h = installHarness();
    await mount(h, FIND_TEAM);
    await search("holiday");
    expect(host!.querySelector("[data-finding]")).not.toBeNull();
    // Tom is folded: his match counts, and nothing was asked of the host.
    expect(text()).toContain("2 matches");
    expect(opened(h)).toEqual([]);
    const label = row("i124")!.querySelector("[data-row-label]")!.firstElementChild!;
    await expect.poll(() => getComputedStyle(label).opacity).toBe("0.3");
    expect(h.saved()).toMatchObject({ find: { text: "holiday" } });
  });

  it("no match: everything fades", async () => {
    const h = installHarness();
    await mount(h, FIND_TEAM);
    await search("zzgrbl");
    expect(text()).toContain("no match");
    expect(host!.querySelector("[data-finding]")).not.toBeNull();
    expect(host!.querySelector("[data-lit]")).toBeNull();
    const label = row("i124")!.querySelector("[data-row-label]")!.firstElementChild!;
    await expect.poll(() => getComputedStyle(label).opacity).toBe("0.3");
  });

  it("a typo finds similar words, and the bar says so", async () => {
    const h = installHarness();
    await mount(h, FIND_TEAM);
    await search("exprot");
    expect(text()).toContain("6 similar");
    expect(host!.querySelector("[data-lit]")).not.toBeNull();
    expect(opened(h)).toEqual([]);
  });

  it("the walk opens the person, then the item, and flashes the Task's row", async () => {
    const h = installHarness();
    await mount(h, FIND_TEAM);
    await search("export the holiday");
    await act(async () => userEvent.keyboard("{Enter}"));
    expect(opened(h)).toEqual([{ type: "foldPerson", id: "tom" }]);
    const unfolded: TimelineModel = {
      ...FIND_TEAM,
      personSections: FIND_TEAM.personSections.map((p) =>
        p.id === "tom" ? { ...p, folded: false } : p,
      ),
    };
    await act(async () => h.send({ type: "model", seq: 1, model: unfolded }));
    const expand = opened(h).at(-1) as { type: string; ids: string[] };
    expect(expand.type).toBe("expand");
    expect(expand.ids).toContain(TOM_CLOSED.id);
    const children: TimelineModel = {
      ...unfolded,
      personSections: unfolded.personSections.map((p) =>
        p.id === "tom"
          ? {
              ...p,
              sections: p.sections.map((s) => ({
                ...s,
                rows: [{ ...TOM_CLOSED, expanded: true, children: [TOM_TASK] }],
              })),
            }
          : p,
      ),
    };
    await act(async () => h.send({ type: "model", seq: 2, model: children }));
    await expect.poll(() => row(TOM_TASK.id)?.className ?? "").toContain("flashed");
    expect(row(TOM_TASK.id)!.hasAttribute("data-current")).toBe(true);
    expect(row(TOM_TASK.id)!.hasAttribute("data-lit")).toBe(true);
    expect(text()).toContain("1 of 1");
  });
});

describe("filters on the timeline (062 US3)", () => {
  const row = (id: string) => host!.querySelector<HTMLElement>(`[data-row-id="${id}"]`);
  const opened = (h: Harness) =>
    h.posted.filter((m) =>
      /^(expand|fold|foldPerson|foldPersonSection)$/.test((m as { type: string }).type),
    );
  const filterButton = () =>
    host!.querySelector<HTMLButtonElement>('button[aria-label="Choose filters"]')!;
  /** What the bar says is filtered; undefined with nothing. */
  const name = () =>
    host!.querySelector('button[aria-label^="Filtered by"]')?.getAttribute("aria-label");
  const inDocument = (selector: string, start: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].find((el) =>
      el.textContent?.startsWith(start),
    )!;
  async function tickTag(tag: string): Promise<void> {
    await act(async () => userEvent.click(filterButton()));
    await expect.poll(() => inDocument("[data-property]", "Tags")).toBeDefined();
    await act(async () => userEvent.click(inDocument("[data-property]", "Tags")));
    await expect.poll(() => inDocument('[role="checkbox"], label', tag)).toBeDefined();
    await act(async () => userEvent.click(inDocument('[role="checkbox"], label', tag)));
    await act(async () => userEvent.keyboard("{Escape}"));
    // The focus comes back a moment later: what is clicked next must not lose it.
    await expect.poll(() => document.activeElement).toBe(filterButton());
  }

  it("lights a folded person who holds a tagged Task, opens only by the walk", async () => {
    const h = installHarness();
    await mount(h, FILTER_TEAM);
    await tickTag("urgent");
    await expect.poll(() => text()).toContain("1 match");
    expect(name()).toBe("Filtered by Tags");
    expect(opened(h)).toEqual([]);
    // A review fades.
    expect(row("iris/r160")!.hasAttribute("data-lit")).toBe(false);
    expect(h.saved()).toMatchObject({
      find: { filters: [{ property: "tags", values: ["urgent"] }] },
    });

    await act(async () =>
      userEvent.click(host!.querySelector<HTMLInputElement>('[role="search"] input')!),
    );
    await act(async () => userEvent.keyboard("{Enter}"));
    expect(opened(h)).toEqual([{ type: "foldPerson", id: "tom" }]);
    const unfolded: TimelineModel = {
      ...FILTER_TEAM,
      personSections: FILTER_TEAM.personSections.map((p) =>
        p.id === "tom" ? { ...p, folded: false } : p,
      ),
    };
    await act(async () => h.send({ type: "model", seq: 1, model: unfolded }));
    expect((opened(h).at(-1) as { ids: string[] }).ids).toContain(TOM_CLOSED.id);
    const task = { ...TOM_TASK, values: { tags: ["urgent"] } };
    await act(async () =>
      h.send({
        type: "model",
        seq: 2,
        model: {
          ...unfolded,
          personSections: unfolded.personSections.map((p) =>
            p.id === "tom"
              ? {
                  ...p,
                  sections: p.sections.map((s) => ({
                    ...s,
                    rows: s.rows.map((r) => ({ ...r, expanded: true, children: [task] })),
                  })),
                }
              : p,
          ),
        },
      }),
    );
    await expect.poll(() => row(TOM_TASK.id)?.className ?? "").toContain("flashed");
    expect(row(TOM_TASK.id)!.hasAttribute("data-current")).toBe(true);

    // Mine keeps the filters; the × leaves nothing filtered and nothing faded.
    await act(async () => h.send({ type: "model", seq: 3, model: READY }));
    expect(name()).toBe("Filtered by Tags");
    await act(async () =>
      userEvent.click(
        host!.querySelector<HTMLElement>(
          '[aria-label="Clear the text, the filters and the chain"]',
        )!,
      ),
    );
    expect(name()).toBeUndefined();
    expect(host!.querySelector("[data-finding]")).toBeNull();
  });

  it("disables the bar with no work item", async () => {
    const h = installHarness();
    await mount(h, EMPTY);
    expect(filterButton().disabled).toBe(true);
  });
});
