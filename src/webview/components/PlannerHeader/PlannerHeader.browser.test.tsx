import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../fonts.ts";
import "../../tailwind.css";
import "../../tokens.css";
import { BoardZoom } from "../BoardZoom/BoardZoom.tsx";
import { Button } from "../Button/Button.tsx";
import { CapacityHeader } from "../CapacityHeader/CapacityHeader.tsx";
import { SyncDates } from "../SyncDates/SyncDates.tsx";
import { LONG_ROWS } from "../SyncDialog/syncFixtures.stories.ts";
import { PlannerHeader } from "./PlannerHeader.tsx";

// 059 FR-001, FR-003, FR-006: the headers do not move between locked and editing, in a real browser.
let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  el?.remove();
  el = root = undefined;
});

/** `panel` is the panel's width: the header gets it less the two 20 px gutters. */
const draw = async (panel: number, node: React.ReactNode) => {
  if (!root) {
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
  }
  el!.style.width = `${String(panel - 40)}px`;
  await act(async () => root!.render(node));
  // The bundled fonts load when first used: measure with them, as the webview does.
  await document.fonts.ready;
};

const LONG = "Release 2027.3 · Checkout, payments and notifications for every market";

const planner = (more: Partial<ComponentProps<typeof PlannerHeader>>) => (
  <PlannerHeader
    release={LONG}
    releases={[]}
    onChooseRelease={() => undefined}
    upToDate
    lock={{ locked: true }}
    onCapacityPlanner={() => undefined}
    density="compact"
    zoom={<BoardZoom percent={200} atMin={false} atMax={false} />}
    legend={<Button variant="icon" compact icon="info" label="Legend" />}
    options={<Button variant="icon" compact icon="sliders" label="View options" />}
    {...more}
  />
);
const dates = (
  <SyncDates items={Array.from({ length: 180 }, (_, i) => ({ ...LONG_ROWS[0]!, id: i + 1 }))} />
);

/** Every button and title by name, with its box; the ones that come and go are left out. */
const boxes = () =>
  Object.fromEntries(
    [...el!.querySelectorAll<HTMLElement>("button, h1")]
      .map((b) => {
        const name = b.getAttribute("data-testid") ?? b.getAttribute("aria-label") ?? b.textContent;
        const r = b.getBoundingClientRect();
        return [name?.replace("Refreshing…", "Refresh"), [r.x, r.y, r.width, r.height]] as const;
      })
      .filter(([name]) => !/Changes|to sync/.test(name ?? "")),
  );
const height = () => el!.getBoundingClientRect().height;
/** How many rows the header's controls are on. */
const rows = () =>
  new Set(
    [...el!.querySelectorAll("button, h1")].map((b) => {
      const r = b.getBoundingClientRect();
      return Math.round((r.y + r.height / 2) / 8);
    }),
  ).size;

describe("PlannerHeader (059 FR-006)", () => {
  it.each([
    [700, 2],
    [1400, 1],
  ])("keeps its height and its tools' places at %i px", async (width, expected) => {
    await draw(width, planner({}));
    const [h, at] = [height(), boxes()];
    expect(rows()).toBe(expected);
    for (const more of [
      { lock: { locked: false } },
      { lock: { locked: false }, changes: 120 },
      { lock: { locked: false }, changes: 120, dates },
      { lock: { locked: false }, dates },
      { changes: 2 },
      { upToDate: false },
      { loading: true },
    ]) {
      await draw(width, planner(more));
      expect(height()).toBe(h);
      expect(boxes()).toEqual(at);
      expect(rows()).toBe(expected);
    }
    // The lock is the last control, at the right edge; nothing overflows.
    await draw(width, planner({ changes: 120, dates }));
    const last = [...el!.querySelectorAll("button")].at(-1)!;
    expect(last.dataset["testid"]).toBe("edit-lock");
    expect(last.getBoundingClientRect().right).toBeCloseTo(el!.getBoundingClientRect().right, 0);
    expect(el!.querySelector("header")!.scrollWidth).toBeLessThanOrEqual(el!.clientWidth);
  });

  it("shortens a long release name and keeps all of it in the title", async () => {
    await draw(700, planner({}));
    const name = el!.querySelector<HTMLElement>(`span[title="${LONG}"]`)!;
    expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
    expect(getComputedStyle(name).textOverflow).toBe("ellipsis");
  });

  it("is one row from a 1180 px panel, with everything shown, and two below", async () => {
    const all = planner({ changes: 120, dates, lock: { locked: false } });
    await draw(1179, all);
    expect(rows()).toBe(2);
    await draw(1180, all);
    expect(rows()).toBe(1);
    // Nothing overflows, and the name still has room.
    expect(el!.querySelector("header")!.scrollWidth).toBeLessThanOrEqual(el!.clientWidth);
    expect(el!.querySelector("span[title]")!.clientWidth).toBeGreaterThanOrEqual(200);
    expect(el!.textContent).toContain("180 dates to sync");
  });
});

describe("CapacityHeader (059 FR-001)", () => {
  it.each([700, 1400])("keeps its height and tool places at %i px", async (width) => {
    const header = (locked: boolean, changes: number) => (
      <CapacityHeader
        grouping="members"
        lock={{ locked }}
        changes={changes}
        density="compact"
        zoom={<BoardZoom percent={200} atMin={false} atMax={false} />}
        onLegend={() => undefined}
        onRefresh={() => undefined}
      />
    );
    await draw(width, header(true, 0));
    const [h, at] = [height(), boxes()];
    for (const [locked, changes] of [
      [false, 0],
      [false, 120],
      [true, 2],
    ] as const) {
      await draw(width, header(locked, changes));
      expect(height()).toBe(h);
      expect(boxes()).toEqual(at);
    }
  });
});
