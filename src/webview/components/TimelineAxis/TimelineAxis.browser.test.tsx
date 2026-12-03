import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { Axis, AxisDay, OffPerson } from "../../../core/timeline/types.ts";
import { AvatarProvider, createAvatarStore } from "../../avatars.tsx";
import "../../tokens.css";
import { buildAxis, type AxisIteration } from "../../../core/timeline/axis.ts";
import { gridVars } from "./grid.ts";
import { TimelineAxis, TimelineGrid } from "./TimelineAxis.tsx";

// 016 T031: on the axis the avatars overlap by 2 px; a photo must never cover the next avatar's
// initials or the "+N" (a positioned photo paints over a later box that is not positioned).
// A valid 1x1 PNG: the page only takes real images.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==";

// tokens.css reads the VS Code theme at :root; give it a dark one.
document.documentElement.style.setProperty("--vscode-sideBar-background", "#181818");
document.documentElement.style.setProperty("--vscode-foreground", "#cccccc");

let root: Root | undefined;
let host: HTMLDivElement | undefined;
let reset: HTMLStyleElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  reset?.remove();
  root = host = reset = undefined;
});

const day = (off: OffPerson[]): AxisDay => ({
  date: "2026-11-18",
  label: "We 18",
  weekStart: false,
  today: false,
  before: false,
  after: false,
  gap: false,
  startMs: 0,
  endMs: 86_400_000,
  off,
});
const axis: Axis = { days: [day([])], brackets: [], before: 0, after: 0, weekends: false };

async function draw(people: OffPerson[]) {
  const store = createAvatarStore(() => undefined);
  store.receive({
    type: "avatars",
    full: true,
    me: "me-key",
    photos: { k1: PNG, k2: PNG, k3: PNG, "me-key": PNG },
  });
  // The axis lets the pointer through to the cell (its tooltip); the test hits what is drawn.
  reset = document.head.appendChild(document.createElement("style"));
  reset.textContent = "* { pointer-events: auto !important; }";
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const a: Axis = { ...axis, days: [day(people)] };
  await act(async () =>
    root!.render(
      <AvatarProvider store={store}>
        <TimelineAxis axis={a} dayWidth={90} off="team" />
      </AvatarProvider>,
    ),
  );
  return host;
}
const named = (name: string, personKey?: string): OffPerson => ({
  name,
  you: false,
  ...(personKey ? { personKey } : {}),
});
/** What is drawn at 1 px inside the left edge of `el`, which another box overlaps. */
const hitAtLeftEdge = (el: Element): Element | null => {
  const r = el.getBoundingClientRect();
  return document.elementFromPoint(r.left + 1, r.top + r.height / 2);
};

describe("TimelineAxis stacking", () => {
  it("a photo does not cover the initials of the next avatar", async () => {
    const h = await draw([named("Ana Photo", "k1"), named("Bo Initials")]);
    const next = h.querySelector('[data-off-day] [aria-label="Assigned to Bo Initials"]')!;
    expect(next.getBoundingClientRect().width).toBe(20);
    const hit = hitAtLeftEdge(next);
    expect(hit?.closest('[aria-label="Assigned to Bo Initials"]')).not.toBeNull();
  });

  it('a photo does not cover the "+N"', async () => {
    const h = await draw([
      named("Ana Photo", "k1"),
      named("Cy Photo", "k2"),
      named("Di Photo", "k3"),
      named("Ed Initials"),
      named("Flo Initials"),
    ]);
    const more = [...h.querySelectorAll("[data-off-day] span")].find(
      (e) => e.textContent === "+2" && e.children.length === 0,
    )!;
    expect(more).toBeDefined();
    expect(hitAtLeftEdge(more)).toBe(more);
  });

  it("the user's amber ring stays on top of the next avatar", async () => {
    const h = await draw([{ name: "You", you: true }, named("Ana Photo", "k1")]);
    const next = h.querySelector('[data-off-day] [aria-label="Assigned to Ana Photo"]')!;
    const you = h.querySelector("[data-off-day] [role=img]")!.firstElementChild!;
    expect(you.getBoundingClientRect().width).toBe(20);
    expect(you.contains(hitAtLeftEdge(next))).toBe(true);
  });
});

// The band: only weekends and whole-team days off, through sprint, gap and margin days alike.
const iter = (id: string, start: string, finish: string): AxisIteration => ({
  id,
  name: id,
  start,
  finish,
});
function build(iterations: AxisIteration[], showWeekends: boolean, now = new Date(2026, 10, 12)) {
  const a = buildAxis({
    iterations,
    workingDays: [1, 2, 3, 4, 5],
    now,
    showWeekends,
  });
  if (!a) throw new Error("axis");
  return a;
}
async function drawBoth(a: Axis) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <div style={gridVars(40, a.days.length)}>
        <TimelineAxis axis={a} dayWidth={40} />
        <div style={{ position: "relative", height: 40 }}>
          <TimelineGrid axis={a} dayWidth={40} />
        </div>
      </div>,
    ),
  );
  return host;
}
const bands = (h: Element, sel: string) => [...h.querySelectorAll<HTMLElement>(sel)];

describe("TimelineAxis band", () => {
  // Sprint 4 ends Fr 6; sprint 6 starts Mo 16: the gap is Sa 7, Su 8, Mo 9 ... Fr 13, Sa 14, Su 15.
  const gapAxis = () =>
    build([iter("4", "2026-11-02", "2026-11-06"), iter("6", "2026-11-16", "2026-11-20")], true);

  it("shows the labels of gap days", async () => {
    const a = gapAxis();
    const h = await drawBoth(a);
    const gapDays = a.days.filter((d) => d.gap && !d.dayOff);
    expect(gapDays.length).toBeGreaterThan(0);
    const text = [...h.querySelectorAll("[class*=day]")].map((e) => e.textContent);
    for (const d of gapDays) expect(text).toContain(d.label);
  });

  it("gives a weekend in a gap the band, behind the labels and the rows", async () => {
    const a = gapAxis();
    const h = await drawBoth(a);
    const gapWeekend = a.days.findIndex((d) => d.gap && d.dayOff);
    expect(gapWeekend).toBeGreaterThan(0);
    for (const sel of ["[data-day-bands] > span", "[data-grid-band]"]) {
      const spans = bands(h, sel);
      const left = gapWeekend * 40;
      expect(
        spans.some((e) => {
          const r = e.getBoundingClientRect();
          const x = r.left - h.getBoundingClientRect().left;
          return x <= left + 0.5 && left < x + r.width - 0.5;
        }),
      ).toBe(true);
      expect(getComputedStyle(spans[0]!).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    }
  });

  it("draws no band without days off", async () => {
    const h = await drawBoth(build([iter("6", "2026-11-16", "2026-11-20")], false));
    expect(bands(h, "[data-day-bands] > span")).toHaveLength(0);
    expect(bands(h, "[data-grid-band]")).toHaveLength(0);
  });

  it("is one band for a run across sprint, gap and margin days", async () => {
    const a = buildAxis({
      iterations: [iter("1", "2026-11-02", "2026-11-05"), iter("2", "2026-11-09", "2026-11-12")],
      workingDays: [1, 2, 3, 4, 5],
      now: new Date(2026, 10, 10),
      showWeekends: true,
      daysOff: ["2026-11-05", "2026-11-06", "2026-11-12", "2026-11-13"],
    });
    if (!a) throw new Error("axis");
    const flags = (from: number, to: number) => a.days.slice(from, to);
    const first = a.days.findIndex((d) => d.date === "2026-11-05");
    const second = a.days.findIndex((d) => d.date === "2026-11-12");
    // Sprint day, then the gap days (Fr 6, the weekend): one run; sprint day then margin days: another.
    expect(flags(first, first + 4).map((d) => [d.dayOff, d.gap])).toEqual([
      [true, false],
      [true, true],
      [true, true],
      [true, true],
    ]);
    expect(flags(second, second + 4).every((d) => d.dayOff)).toBe(true);
    expect(a.days[second + 3]?.after).toBe(true);
    const h = await drawBoth(a);
    for (const sel of ["[data-day-bands] > span", "[data-grid-band]"]) {
      const widths = bands(h, sel).map((e) => Math.round(e.getBoundingClientRect().width));
      expect(widths).toEqual([160, 160]);
    }
  });

  it("has no hatch: no striped background in the grid", async () => {
    const h = await drawBoth(gapAxis());
    for (const e of h.querySelectorAll<HTMLElement>("[data-grid-band], [class*=grid] > span"))
      expect(getComputedStyle(e).backgroundImage).toBe("none");
  });
});

describe("TimelineAxis merged brackets (022)", () => {
  const synced = (merge: boolean) => {
    const a = buildAxis({
      iterations: [
        { id: "1", name: "Web Sprint 7", start: "2026-11-09", finish: "2026-11-20" },
        { id: "2", name: "API Sprint 7", start: "2026-11-09", finish: "2026-11-20" },
      ],
      workingDays: [1, 2, 3, 4, 5],
      now: new Date(2026, 10, 12),
      mergeSprints: merge,
    });
    if (!a) throw new Error("axis");
    return a;
  };
  const render = async (a: Axis) => {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => root!.render(<TimelineAxis axis={a} dayWidth={58} />));
    return host;
  };

  it("one bracket: shared label, full names in the tooltip, days left", async () => {
    const h = await render(synced(true));
    const brackets = h.querySelectorAll("[data-merged]");
    expect(brackets).toHaveLength(1);
    const b = brackets[0] as HTMLElement;
    expect(b.textContent).toContain("Sprint 7");
    expect(b.title).toContain("Web Sprint 7\nAPI Sprint 7");
    expect(b.title).toContain("days left");
  });

  it("setting off: one bracket per sprint, no tooltip list", async () => {
    const h = await render(synced(false));
    expect(h.querySelectorAll("[data-merged]")).toHaveLength(0);
    expect(h.textContent).toContain("Web Sprint 7");
    expect(h.textContent).toContain("API Sprint 7");
  });
});
