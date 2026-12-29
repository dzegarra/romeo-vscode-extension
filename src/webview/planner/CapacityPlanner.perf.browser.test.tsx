import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterAll, afterEach, describe, expect, it, test, vi } from "vitest";
import "../tokens.css";
import "./page.css";
import { PHOTO_A } from "../testing/avatars.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import { measureRenders, takeRenderCounts } from "../pageStore.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { BASIC, TODAY } from "./fixtures.ts";
import { largeCapacityFixture } from "./largeFixture.ts";
import { capacityUi } from "./capacityUiStore.ts";
import { App } from "./App.tsx";

// 056 FR-003 / plan D1: time and render counts per component kind (Cap.*) of the Capacity planner on the large
// fixture, per view: open, fold and unfold one group, fold all, switch view, 10 wheel steps on one bar, leave the
// bar. Timings are printed (compared with SC-001–SC-003 by hand: `npm run perf:planner`); the render counts are
// asserted. A step's `first` ends when its first change is painted (a `setTimeout(0)` from the frame callback, FR-003). The limits of FR-005 (wheel) and FR-007 (fold, unfold) are asserted; the FR-007 view switch is one draw (D6). Also records the Release planner's counts (FR-014, D8).

const KINDS = [
  "Cap.Group",
  "Cap.Lane",
  "Cap.Cell",
  "Cap.Card",
  "Cap.Person",
  "Cap.Section",
  "Cap.Bar",
  "Cap.Meter",
  "Cap.Avatar",
] as const;
type Kind = (typeof KINDS)[number];
type Counts = Partial<Record<Kind, number>>;
type View = "team" | "person" | "members";
const VIEWS: View[] = ["team", "person", "members"];
const VIEW_TEXT: Record<View, string> = {
  team: "By team",
  person: "By person",
  members: "Members capacity",
};
type Step =
  | "open"
  | "fold"
  | "unfold"
  | "fold all"
  | "show more"
  | "show less"
  | "show unassigned"
  | "hide unassigned"
  | "switch"
  | "wheel x10"
  | "leave bar";
const STEPS: Step[] = [
  "open",
  "fold",
  "unfold",
  "fold all",
  "show more",
  "show less",
  "show unassigned",
  "hide unassigned",
  "switch",
  "wheel x10",
  "leave bar",
];

interface Result {
  /** Time until the step's first change was painted, and until the animation settled (ms). */
  first: number;
  settled: number;
  counts: Counts;
  /** The step could not be run in this view (no such control). */
  na?: string;
  /** DOM elements that carry rows, before and after (to bound an unfold). */
  mounted?: [number, number];
  /** The day columns in the header of the person whose bar was stepped (wheel x10). */
  personDays?: number;
  /** DOM cells (a board cell, a day column), cards and people rows (Members capacity) present after the step. */
  present?: { cells: number; cards: number; people: number };
  /** The lanes, cells and cards in the DOM before the step: an open row that the fold step closes draws again, once. */
  before?: { lanes: number; cells: number; cards: number };
  /** The lanes drawn after the step that were not before (a fold moves the rows below into the window), with their cells and cards. */
  entered?: { lanes: number; cells: number; cards: number; groups: number };
}
const results = new Map<string, Result>();
let releaseCounts: string | undefined;
const keyOf = (view: View, step: Step): string => `${view}|${step}`;

MotionGlobalConfig.skipAnimations = false;
let root: Root | undefined;
let host: HTMLDivElement | undefined;
let harness: Harness | undefined;
afterEach(async () => {
  measureRenders(false);
  await act(async () => root?.unmount());
  host?.remove();
  root = host = undefined;
});

const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
/** Resolves once the next frame has been painted: a `setTimeout(0)` from inside the frame callback runs after that frame's paint. */
const painted = (): Promise<void> =>
  new Promise((r) => requestAnimationFrame(() => setTimeout(() => r(), 0)));
const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await frame();
};

const LARGE = largeCapacityFixture();
const plan = (view: View): PlannerHostMessage =>
  view === "person"
    ? {
        ...LARGE.plan,
        model: {
          ...LARGE.plan.model,
          options: { ...LARGE.plan.model.options, grouping: "person" },
        },
      }
    : LARGE.plan;
const messages = (view: View): PlannerHostMessage[] => [
  { type: "loading", loading: false },
  plan(view),
  LARGE.capacity,
  { type: "lockState", locked: false },
  { type: "sharedData", ...LARGE.shared },
];

const rowNodes = (): number =>
  host!.querySelectorAll("[data-lane], [data-bar], [data-tip='item'], [data-id]").length;

/** The heights of the wrappers Motion animates (PeopleBoard lanes, SharedCapacity person rows). */
function signature(): string {
  const wrappers = host!.querySelectorAll<HTMLElement>(
    "[data-lanes], [style*='overflow: clip'], [style*='overflow:clip']",
  );
  return [...wrappers].map((w) => Math.round(w.getBoundingClientRect().height)).join(",");
}

const laneEls = (): Map<string, HTMLElement> =>
  new Map(
    [...host!.querySelectorAll<HTMLElement>("[data-lane]")].map((el) => [
      el.getAttribute("data-lane") ?? "",
      el,
    ]),
  );

/** Runs `action`, then times it: until its first change is painted (the frame after it, plus a task), and the frame where the wrappers hold their height for two frames. */
async function measure(action: () => Promise<void> | void, settle = true): Promise<Result> {
  await frames(2);
  takeRenderCounts();
  const before = signature();
  const mountedBefore = rowNodes();
  const lanesBefore = laneEls();
  const domBefore = {
    lanes: lanesBefore.size,
    cells: host!.querySelectorAll("[data-cell], [data-day]").length,
    cards: host!.querySelectorAll("[data-id]").length,
  };
  const t0 = performance.now();
  await act(async () => {
    await action();
  });
  await painted();
  const first = performance.now() - t0;
  let settled = first;
  if (settle) {
    let last = signature();
    let still = 0;
    while (still < 2) {
      await frame();
      settled = performance.now() - t0;
      const now = signature();
      // Not settled until the wrappers moved, or the animation (0.2 s) had time to start and end.
      still = now === last && (now !== before || settled > 400) ? still + 1 : 0;
      last = now;
      if (settled > 3000) break;
    }
  } else {
    await frame();
    settled = performance.now() - t0;
  }
  const raw = takeRenderCounts();
  const counts: Counts = {};
  for (const k of KINDS) if (raw[k] !== undefined) counts[k] = raw[k];
  const entered = { lanes: 0, cells: 0, cards: 0, groups: 0 };
  const parents = new Set<Element>();
  for (const [key, el] of laneEls()) {
    if (lanesBefore.has(key)) continue;
    if (el.parentElement) parents.add(el.parentElement);
    entered.lanes++;
    entered.cells += el.querySelectorAll("[data-cell]").length;
    entered.cards += el.querySelectorAll("[data-id]").length;
  }
  entered.groups = parents.size;
  const present = {
    cells: host!.querySelectorAll("[data-cell], [data-day]").length,
    cards: host!.querySelectorAll("[data-id]").length,
    people: headers("members").length,
  };
  return {
    first,
    settled,
    counts,
    mounted: [mountedBefore, rowNodes()],
    entered,
    present,
    before: domBefore,
  };
}

async function mount(view: View): Promise<Result> {
  capacityUi.getState().reset();
  harness = installHarness("dark", view === "members" ? { members: true } : undefined);
  MotionGlobalConfig.skipAnimations = false;
  host = document.createElement("div");
  host.style.width = "700px";
  host.style.height = "760px";
  document.body.append(host);
  root = createRoot(host);
  measureRenders(true);
  const t0 = performance.now();
  await act(async () => root!.render(<App today={TODAY} view="capacity" />));
  for (const m of messages(view)) await act(async () => harness!.send(m));
  await painted();
  const first = performance.now() - t0;
  await frames(1);
  const settled = performance.now() - t0;
  const raw = takeRenderCounts();
  const counts: Counts = {};
  for (const k of KINDS) if (raw[k] !== undefined) counts[k] = raw[k];
  return {
    first,
    settled,
    counts,
    mounted: [0, rowNodes()],
    present: {
      cells: host!.querySelectorAll("[data-cell], [data-day]").length,
      cards: host!.querySelectorAll("[data-id]").length,
      people: headers("members").length,
    },
  };
}

// The fold buttons of the board's headers (a person in Members capacity, a team's group or a person elsewhere).
// By team, a team's own fold is left out: the steps measure one of its activity groups.
const headers = (view: View): HTMLElement[] =>
  [...host!.querySelectorAll<HTMLElement>("button[data-fold][aria-expanded]")].filter(
    (b) => view !== "team" || b.closest("[data-group-header]") !== null,
  );

const click = (el: HTMLElement | undefined): void => {
  el?.click();
};

async function toggle(
  view: View,
): Promise<{ name: "fold" | "unfold"; result: Result } | undefined> {
  const el = headers(view)[0];
  if (!el) return undefined;
  const name = el.getAttribute("aria-expanded") === "true" ? "fold" : "unfold";
  return { name, result: await measure(() => click(el)) };
}

const barPart = (): HTMLElement | null =>
  host!.querySelector<HTMLElement>("[data-bar][data-writable] [data-activity]");

async function runView(view: View): Promise<void> {
  results.set(keyOf(view, "open"), await mount(view));
  const na = (step: Step, why: string): void =>
    void results.set(keyOf(view, step), { first: 0, settled: 0, counts: {}, na: why });

  // Members capacity opens with every person closed: open one, then close it again.
  const a = await toggle(view);
  const b = await toggle(view);
  for (const t of [a, b]) {
    if (!t) continue;
    results.set(keyOf(view, t.name), t.result);
  }
  if (!results.has(keyOf(view, "fold"))) na("fold", "no group header");
  if (!results.has(keyOf(view, "unfold"))) na("unfold", "no group header");

  // Show more / Show less (T024): the first lane (the board's, not a person's header) that has a "+N more" button.
  if (view !== "members") {
    await frames(30);
    const lane = [...host!.querySelectorAll<HTMLElement>("[data-lane]:not([data-open])")].find(
      (l) => [...l.querySelectorAll("button")].some((b) => b.textContent === "Show more"),
    );
    const key = lane?.getAttribute("data-lane");
    const act1 = (label: string): HTMLElement | undefined =>
      [...host!.querySelectorAll<HTMLElement>(`[data-lane="${key}"] button`)].find(
        (b) => b.textContent === label || b.getAttribute("aria-label") === label,
      );
    const more = key ? act1("Show more") : undefined;
    if (more) {
      results.set(keyOf(view, "show more"), await measure(() => click(more)));
      await frames(15);
      const less = act1("Show less");
      if (less) results.set(keyOf(view, "show less"), await measure(() => click(less)));
    }
  }
  if (!results.has(keyOf(view, "show more"))) na("show more", "no lane with more cards");
  if (!results.has(keyOf(view, "show less"))) na("show less", "no lane with more cards");

  // Fold and unfold By person's Unassigned (T025): scroll to the end, where the section is, and click its header's button.
  if (view === "person") {
    const scrollers = [host!, ...host!.querySelectorAll<HTMLElement>("*")].filter(
      (e) =>
        e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY),
    );
    const unassigned = (open: boolean): HTMLElement | undefined =>
      [
        ...host!.querySelectorAll<HTMLElement>(
          `button[data-fold][aria-expanded="${String(open)}"]`,
        ),
      ].find((b) => b.closest("[data-section-header]")?.textContent?.includes("Unassigned"));
    for (const sc of scrollers) sc.scrollTop = sc.scrollHeight;
    await frames(15);
    const hide = unassigned(true);
    if (hide) {
      results.set(keyOf(view, "hide unassigned"), await measure(() => click(hide)));
      await frames(30);
      for (const sc of scrollers) sc.scrollTop = sc.scrollHeight;
      await frames(15);
      const show = unassigned(false);
      if (show) results.set(keyOf(view, "show unassigned"), await measure(() => click(show)));
    }
  }
  if (!results.has(keyOf(view, "show unassigned")))
    na("show unassigned", view === "person" ? "no Unassigned" : "By person only");
  if (!results.has(keyOf(view, "hide unassigned")))
    na("hide unassigned", view === "person" ? "no Unassigned" : "By person only");

  // One level of the corner's buttons: unfold while something is folded or hides cards, else fold.
  const level = ["Unfold one level", "Fold one level"]
    .map((label) =>
      host!.querySelector<HTMLButtonElement>(`button[aria-label='${label}']:not(:disabled)`),
    )
    .find((b) => b !== null);
  if (level) results.set(keyOf(view, "fold all"), await measure(() => click(level)));
  else na("fold all", "no fold button");

  // Wheel and leave: bars of Members capacity only. Open the first person with a writable bar.
  if (view === "members") {
    // A row still closing (the fold step's) holds bars that leave the page when its height reaches 0: wait for it.
    await frames(30);
    let part = barPart();
    for (let i = 0; !part && i < 30; i++) {
      const closed = headers(view).find((h) => h.getAttribute("aria-expanded") === "false");
      if (!closed) break;
      await act(async () => click(closed));
      await frames(15);
      part = barPart();
    }
    if (part) {
      const bar = part.closest<HTMLElement>("[data-bar]")!;
      const personId = bar.dataset["person"];
      const wheeled = await measure(async () => {
        for (let i = 0; i < 10; i++)
          part!.dispatchEvent(
            new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true }),
          );
      }, false);
      wheeled.personDays = host!.querySelectorAll(`i[data-day][data-person="${personId}"]`).length;
      results.set(keyOf(view, "wheel x10"), wheeled);
      results.set(
        keyOf(view, "leave bar"),
        await measure(() => {
          bar.dispatchEvent(
            new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }),
          );
          bar.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
        }, false),
      );
    } else {
      na("wheel x10", "no writable bar");
      na("leave bar", "no writable bar");
    }
  } else {
    na("wheel x10", "bars only in Members capacity");
    na("leave bar", "bars only in Members capacity");
  }

  // Switch to the next view.
  const next = VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]!;
  const radio = [...host!.querySelectorAll<HTMLElement>("[data-slot='toggle-group-item']")].find(
    (r) => r.textContent === VIEW_TEXT[next],
  );
  if (radio) results.set(keyOf(view, "switch"), await measure(() => click(radio)));
  else na("switch", "no view switch");
}

const fmt = (n: number): string => n.toFixed(0).padStart(5);
function table(): string {
  const lines: string[] = [];
  const short = (k: Kind): string => k.replace("Cap.", "");
  lines.push(
    "Capacity planner, large fixture (700 px). Times in ms: first change painted / settled. Counts: renders per kind.",
  );
  for (const view of VIEWS) {
    lines.push("", `View: ${VIEW_TEXT[view]}`);
    lines.push(
      `${"step".padEnd(10)}${"first".padStart(6)}${"settled".padStart(8)}  ${KINDS.map((k) => short(k).padStart(8)).join("")}`,
    );
    for (const step of STEPS) {
      const r = results.get(keyOf(view, step));
      if (!r) continue;
      lines.push(
        r.na
          ? `${step.padEnd(10)}  n/a: ${r.na}`
          : `${step.padEnd(10)}${fmt(r.first)} ${fmt(r.settled)}   ${KINDS.map((k) => String(r.counts[k] ?? 0).padStart(8)).join("")}`,
      );
    }
  }
  return lines.join("\n");
}

describe("Capacity planner performance (056)", () => {
  for (const view of VIEWS) {
    it(`measures ${VIEW_TEXT[view]} on the large fixture`, async () => {
      await runView(view);
      const open = results.get(keyOf(view, "open"))!;
      // The board drew: a view's groups, rows and bars are counted at all (FR-002).
      expect(open.counts["Cap.Person"] ?? 0).toBeGreaterThan(0);
      expect(open.counts[view === "members" ? "Cap.Cell" : "Cap.Meter"] ?? 0).toBeGreaterThan(0);
      // Members capacity opens with every person closed: the bars are drawn once one is opened.
      if (view === "members")
        expect(results.get(keyOf(view, "wheel x10"))?.counts["Cap.Bar"] ?? 0).toBeGreaterThan(0);
    }, 120_000);
  }

  // The limits of FR-005–FR-008. FR-005 is asserted; the others stay `test.fails` until the story that fixes them (see the header).
  const rows = (view: View, step: Step): Result[] => {
    const r = results.get(keyOf(view, step));
    return r && !r.na ? [r] : [];
  };
  const sum = (r: Result, kinds: readonly Kind[]): number =>
    kinds.reduce((n, k) => n + (r.counts[k] ?? 0), 0);
  const others = (except: readonly Kind[]): Kind[] => KINDS.filter((k) => !except.includes(k));

  // T009/T022: FR-005, each wheel step redraws its bar and the day columns of that person's header (the days of its
  // sprint, never other people's): 10 steps are at most 10 bars and 10 times the person's day columns in the DOM; no
  // other component draws.
  test("FR-005 (T009/T022): 10 wheel steps redraw only that bar and that person's day columns", () => {
    const wheel = rows("members", "wheel x10");
    expect(wheel.length).toBe(1);
    for (const r of wheel) {
      expect(r.counts["Cap.Bar"] ?? 0).toBeLessThanOrEqual(10);
      expect(r.counts["Cap.Cell"] ?? 0).toBeLessThanOrEqual(10 * (r.personDays ?? 0));
      expect(sum(r, others(["Cap.Bar", "Cap.Cell"]))).toBe(0);
    }
  });

  // T009/T013: FR-006, leaving the bar writes it: the components of that person (their lanes, the day columns that
  // changed), the bar and the sums redraw, and no other person's (the model keeps their objects, plan D5).
  test("FR-006 (T009/T013): leaving the bar redraws only that person, bar and sums", () => {
    const leave = rows("members", "leave bar");
    expect(leave.length).toBe(1);
    for (const r of leave) {
      expect(sum(r, ["Cap.Group", "Cap.Card"])).toBe(0);
      // One person: their two team lanes and the day columns whose hours changed.
      expect(sum(r, ["Cap.Lane", "Cap.Cell"])).toBeLessThanOrEqual(12);
      expect(sum(r, ["Cap.Bar", "Cap.Person", "Cap.Section", "Cap.Meter"])).toBeLessThanOrEqual(8);
    }
  });

  // T012: FR-007, a fold redraws only its header; an unfold also mounts its rows (never more than it mounted).
  for (const view of VIEWS) {
    test(`FR-007 (T012): folding one group redraws only its header (${VIEW_TEXT[view]})`, () => {
      const fold = rows(view, "fold");
      expect(fold.length).toBe(1);
      for (const r of fold) {
        // The rows below move up and some come into the window (with the header of their group): those mount, nothing else draws.
        const { lanes = 0, cells = 0, cards = 0, groups = 0 } = r.entered ?? {};
        expect(sum(r, ["Cap.Group", "Cap.Person", "Cap.Section"])).toBeLessThanOrEqual(
          2 + 2 * groups,
        );
        expect(r.counts["Cap.Lane"] ?? 0).toBeLessThanOrEqual(lanes);
        expect(r.counts["Cap.Cell"] ?? 0).toBeLessThanOrEqual(cells);
        expect(r.counts["Cap.Card"] ?? 0).toBeLessThanOrEqual(cards);
        // A group that comes into the window draws its header's meters (one per sprint column).
        expect(r.counts["Cap.Meter"] ?? 0).toBeLessThanOrEqual(cells + 8 + 16 * groups);
        expect(r.counts["Cap.Avatar"] ?? 0).toBeLessThanOrEqual(lanes + 2);
        expect(r.counts["Cap.Bar"] ?? 0).toBe(0);
      }
    });
    test(`FR-007 (T012): unfolding mounts only its rows (${VIEW_TEXT[view]})`, () => {
      const unfold = rows(view, "unfold");
      expect(unfold.length).toBe(1);
      for (const r of unfold) {
        const [before, after] = r.mounted ?? [0, 0];
        // The rows that come into the window as the others move down mount too (a windowed board keeps few rows).
        const { lanes = 0, cells = 0, cards = 0, groups = 0 } = r.entered ?? {};
        expect(sum(r, ["Cap.Group", "Cap.Person", "Cap.Section"])).toBeLessThanOrEqual(
          2 + Math.max(0, after - before) + groups,
        );
        expect(sum(r, ["Cap.Lane", "Cap.Card", "Cap.Cell", "Cap.Bar"])).toBeLessThanOrEqual(
          3 * Math.max(1, after - before) + lanes + cells + cards,
        );
      }
    });
  }

  // T024: FR-007, Show more / Show less redraws only that lane (with its cards mounted or unmounted); the lanes below
  // move without drawing again. Lanes that come into the window as the others move mount, as in a fold.
  for (const view of ["team", "person"] as const) {
    test(`FR-007 (T024): Show more and Show less redraw only their lane (${VIEW_TEXT[view]})`, () => {
      const pair = [...rows(view, "show more"), ...rows(view, "show less")];
      expect(pair.length).toBe(2);
      for (const [i, r] of pair.entries()) {
        const { lanes = 0, cells = 0, cards = 0, groups = 0 } = r.entered ?? {};
        // The toggled lane draws once; so does each lane that entered the window.
        expect(r.counts["Cap.Lane"] ?? 0).toBeLessThanOrEqual(1 + lanes);
        // Its cells (up to 6 sprints) and those of the lanes that entered.
        expect(r.counts["Cap.Cell"] ?? 0).toBeLessThanOrEqual(6 + cells);
        // A group that comes into the window draws its header's meters, as in a fold.
        expect(r.counts["Cap.Meter"] ?? 0).toBeLessThanOrEqual(6 + cells + 16 * groups);
        // Each card drawn is mounted: never more than the DOM holds after, and none for a lane that only closes.
        expect(r.counts["Cap.Card"] ?? 0).toBeLessThanOrEqual(
          i === 1 ? cards : (r.present?.cards ?? 0),
        );
        // The group of the lane draws its band once (its height changes); no person, bar, section or other avatar.
        expect(sum(r, ["Cap.Group", "Cap.Person"])).toBeLessThanOrEqual(2 + 2 * groups);
        expect(sum(r, ["Cap.Bar", "Cap.Section"])).toBe(0);
      }
    });
  }

  // T025: FR-007, folding and unfolding Unassigned (By person) draws that section only: its group, and its lanes, cells and
  // cards while they mount; a fold draws no lane. Lanes that enter the window as the others move mount, as in a fold.
  test("FR-007 (T025): folding and unfolding Unassigned draws only that section (By person)", () => {
    const pair = [...rows("person", "show unassigned"), ...rows("person", "hide unassigned")];
    expect(pair.length).toBe(2);
    for (const r of pair) {
      // What enters the window mounts once (the section's lanes on an unfold); a fold and the others draw nothing more.
      const { lanes = 0, cells = 0, cards = 0, groups = 0 } = r.entered ?? {};
      expect(r.counts["Cap.Lane"] ?? 0).toBeLessThanOrEqual(lanes);
      expect(r.counts["Cap.Cell"] ?? 0).toBeLessThanOrEqual(cells);
      expect(r.counts["Cap.Card"] ?? 0).toBeLessThanOrEqual(cards);
      expect(r.counts["Cap.Meter"] ?? 0).toBeLessThanOrEqual(cells + 16 * groups);
      // The section's band, and the groups that enter the window.
      expect(sum(r, ["Cap.Group", "Cap.Person"])).toBeLessThanOrEqual(2 + 2 * groups);
      expect(sum(r, ["Cap.Bar", "Cap.Section"])).toBe(0);
    }
  });

  // T012/T013: FR-007, fold all and a view switch are one step. Fold all draws what it shows once: the groups (headers),
  // and the rows that move up into the window (they mount, as in a single fold); no row that stays is drawn again. A
  // switch mounts the other view: each piece draws once, never more than the DOM holds of it.
  test("FR-007 (T012): fold all redraws each group once", () => {
    const all = [...rows("team", "fold all"), ...rows("person", "fold all")];
    expect(all.length).toBe(2);
    for (const r of all) {
      // A press changes the open rows or a level of folds: a lane whose row changed draws again, once, with the cards its
      // row now shows (they mount); no piece draws twice.
      const { lanes = 0 } = r.before ?? {};
      const entered = r.entered ?? { lanes: 0 };
      expect(r.counts["Cap.Lane"] ?? 0).toBeLessThanOrEqual(lanes + entered.lanes);
      expect(r.counts["Cap.Cell"] ?? 0).toBeLessThanOrEqual(r.present?.cells ?? 0);
      expect(r.counts["Cap.Card"] ?? 0).toBeLessThanOrEqual(r.present?.cards ?? 0);
      expect(r.counts["Cap.Bar"] ?? 0).toBe(0);
      expect(sum(r, ["Cap.Group", "Cap.Person", "Cap.Section"])).toBeLessThanOrEqual(
        (r.mounted?.[0] ?? 0) + 1,
      );
    }
  });
  // One draw per switch (D6): the pick and the new view's folds are derived in the same render, the label width and the
  // panel width of the board are taken in it too.
  test("FR-007 (T012): a view switch draws each mounted piece at most once", () => {
    const all = VIEWS.flatMap((v) => rows(v, "switch"));
    expect(all.length).toBe(3);
    for (const r of all) {
      expect(r.counts["Cap.Cell"] ?? 0).toBeLessThanOrEqual(r.present?.cells ?? 0);
      expect(r.counts["Cap.Card"] ?? 0).toBeLessThanOrEqual(r.present?.cards ?? 0);
      // The pieces of a person's row in Members capacity (a section, the person, avatars, two meters) are not rows
      // of the board: they are bounded by the people rows in the DOM.
      const bound = (r.mounted?.[1] ?? 0) + 2 * (r.present?.people ?? 0);
      for (const k of KINDS.filter((k) => k !== "Cap.Cell" && k !== "Cap.Card"))
        expect(r.counts[k] ?? 0).toBeLessThanOrEqual(bound);
    }
  });

  // T016: FR-008, a host change redraws only its own components. Each test mounts the view, then sends the change.
  const counted = async (send: () => Promise<void>): Promise<Counts> => {
    await frames(3);
    takeRenderCounts();
    await act(send);
    await frames(3);
    const raw = takeRenderCounts();
    const counts: Counts = {};
    for (const k of KINDS) if (raw[k] !== undefined) counts[k] = raw[k];
    return counts;
  };

  test("FR-008 (T016): a new photo redraws only that person's avatar", async () => {
    await mount("members");
    const person = LARGE.capacity.people?.[0]?.photo;
    expect(person).toBeDefined();
    const photo = PHOTO_A;
    const counts = await counted(async () =>
      harness!.send({ type: "avatars", photos: { [person!]: photo } }),
    );
    await vi.waitFor(() => expect(host!.querySelector(`img[src="${photo}"]`)).not.toBeNull());
    // Only the face of that person reads the photo (it is not a counted piece): nothing else, and at most their own avatar.
    expect(counts["Cap.Avatar"] ?? 0).toBeLessThanOrEqual(1);
    expect(sum({ first: 0, settled: 0, counts }, others(["Cap.Avatar"]))).toBe(0);
  }, 120_000);

  test("FR-008 (T016): a changed item redraws only its own card, lane and group", async () => {
    await mount("team");
    const el = host!.querySelector<HTMLElement>("[data-id]");
    const id = Number(el?.getAttribute("data-id"));
    // The lane draws again with its own cells (the lane is one piece); no other lane does.
    const laneCells = el?.closest("[data-lane]")?.querySelectorAll("[data-cell]").length ?? 0;
    expect(Number.isFinite(id)).toBe(true);
    const base = LARGE.plan;
    const model = {
      ...base,
      seq: 1,
      model: {
        ...base.model,
        plan: {
          ...base.model.plan,
          items: base.model.plan.items.map((i) =>
            i.id === id ? { ...i, effort: (i.effort ?? 0) + 1 } : i,
          ),
        },
      },
    };
    const counts = await counted(async () => harness!.send(model));
    // The item's card, its lane and cell, and the group that holds the lane; never a bar or a person's section.
    expect(counts["Cap.Card"] ?? 0).toBeLessThanOrEqual(1);
    expect(counts["Cap.Lane"] ?? 0).toBeLessThanOrEqual(1);
    expect(counts["Cap.Cell"] ?? 0).toBeLessThanOrEqual(laneCells);
    expect(counts["Cap.Meter"] ?? 0).toBeLessThanOrEqual(laneCells);
    expect(sum({ first: 0, settled: 0, counts }, ["Cap.Group", "Cap.Person"])).toBeLessThanOrEqual(
      4,
    );
    expect(sum({ first: 0, settled: 0, counts }, ["Cap.Bar", "Cap.Section", "Cap.Avatar"])).toBe(0);
  }, 120_000);

  // T023: a fold changes the UI store only; the host saves the folds and the plan that follows (an echo) draws nothing.
  const echo = (folds: string[]): PlannerHostMessage => ({
    ...LARGE.plan,
    model: {
      ...LARGE.plan.model,
      options: { ...LARGE.plan.model.options, foldedActivities: folds },
    },
  });
  const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  const kept = (): string[][] =>
    (harness!.posted as { type?: string; options?: { name: string; value: string[] }[] }[])
      .filter((m) => m.type === "setOptions")
      .flatMap((m) => (m.options ?? []).filter((o) => o.name === "foldedActivities"))
      .map((o) => o.value);

  test("T023: the host's echo of a fold draws nothing", async () => {
    await mount("team");
    await frames(3);
    const header = headers("team")[0]!;
    await act(async () => click(header));
    await wait(700);
    const sent = kept();
    expect(sent).toHaveLength(1);
    await frames(3);
    takeRenderCounts();
    await act(async () => harness!.send(echo(sent[0]!)));
    await wait(1000);
    const raw = takeRenderCounts();
    for (const k of KINDS) expect(raw[k] ?? 0).toBe(0);
  }, 120_000);

  test("T023: three quick folds end with the three groups folded, whatever the echo says", async () => {
    await mount("team");
    await frames(3);
    for (let i = 0; i < 3; i++) {
      // Folding moves the groups below up: the next open header is the next group.
      const open = headers("team").find((h) => h.getAttribute("aria-expanded") === "true");
      expect(open).toBeDefined();
      await act(async () => click(open));
      await wait(50);
    }
    await wait(700);
    const sent = kept();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toHaveLength(3);
    // A late echo of the first fold only.
    await act(async () => harness!.send(echo([sent[0]![0]!])));
    await wait(300);
    expect(Object.keys(capacityUi.getState().folds).sort()).toEqual([...sent[0]!].sort());
  }, 120_000);

  test("T023: a fold is kept across a view switch and back (no echo)", async () => {
    await mount("team");
    await frames(3);
    await act(async () => click(headers("team")[0]));
    const folded = Object.keys(capacityUi.getState().folds);
    expect(folded).toHaveLength(1);
    const to = async (view: View): Promise<void> => {
      const radio = [
        ...host!.querySelectorAll<HTMLElement>("[data-slot='toggle-group-item']"),
      ].find((r) => r.textContent === VIEW_TEXT[view]);
      await act(async () => click(radio));
      await frames(5);
    };
    await to("person");
    await to("team");
    expect(Object.keys(capacityUi.getState().folds)).toEqual(folded);
  }, 120_000);

  it("prints the table and the Release planner's counts", async () => {
    // Release planner (FR-014, D8): open the page, then unfold the first epic and feature.
    harness = installHarness("dark");
    MotionGlobalConfig.skipAnimations = false;
    host = document.createElement("div");
    host.style.width = "1200px";
    host.style.height = "700px";
    document.body.append(host);
    root = createRoot(host);
    measureRenders(true);
    await act(async () => root!.render(<App today={TODAY} view="release" />));
    for (const m of BASIC) await act(async () => harness!.send(m));
    await frames(3);
    const release: Record<string, Record<string, number>> = { open: takeRenderCounts() };
    for (const tip of ["epic", "feature"]) {
      const el = host.querySelector<HTMLElement>(`[data-tip="${tip}"]`);
      if (!el) continue;
      await act(async () => el.click());
      await frames(20);
      release[`click ${tip}`] = takeRenderCounts();
    }
    expect(release["open"]?.["PlannerView"] ?? 0).toBeGreaterThan(0);
    releaseCounts = JSON.stringify(release);
  }, 60_000);
});

afterAll(() => {
  console.log(
    `\n${table()}\n\nRelease planner renders (FR-014): ${releaseCounts ?? "not measured"}\n`,
  );
});
