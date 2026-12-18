import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterAll, afterEach, describe, expect, it, test } from "vitest";
import "../tokens.css";
import "./page.css";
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
// asserted. The limits of FR-005 (wheel) and FR-007 (fold, unfold) are asserted; those of FR-006 (leave), FR-007's fold
// all and view switch, and FR-008 stay `test.fails` until the fixes land (T013 per-person and per-team model slices,
// T016 photo and item change): when one starts to pass, the test says so and its `.fails` goes. Also records the Release planner's counts (FR-014, D8).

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
type Step = "open" | "fold" | "unfold" | "fold all" | "switch" | "wheel x10" | "leave bar";
const STEPS: Step[] = ["open", "fold", "unfold", "fold all", "switch", "wheel x10", "leave bar"];

interface Result {
  /** Time until the next frame was painted, and until the animation settled (ms). */
  first: number;
  settled: number;
  counts: Counts;
  /** The step could not be run in this view (no such control). */
  na?: string;
  /** DOM elements that carry rows, before and after (to bound an unfold). */
  mounted?: [number, number];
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
    "[style*='overflow: clip'], [style*='overflow:clip']",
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

/** Runs `action`, then times it: the first painted frame, and the frame where the wrappers hold their height for two frames. */
async function measure(action: () => Promise<void> | void, settle = true): Promise<Result> {
  await frames(2);
  takeRenderCounts();
  const before = signature();
  const mountedBefore = rowNodes();
  const lanesBefore = laneEls();
  const t0 = performance.now();
  await act(async () => {
    await action();
  });
  await frame();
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
  return { first, settled, counts, mounted: [mountedBefore, rowNodes()], entered };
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
  await frame();
  const first = performance.now() - t0;
  await frames(1);
  const settled = performance.now() - t0;
  const raw = takeRenderCounts();
  const counts: Counts = {};
  for (const k of KINDS) if (raw[k] !== undefined) counts[k] = raw[k];
  return { first, settled, counts, mounted: [0, rowNodes()] };
}

const headers = (view: View): HTMLElement[] =>
  view === "members"
    ? [...host!.querySelectorAll<HTMLElement>("button[aria-expanded]")].filter((b) =>
        /: (hide|show) teams$/.test(b.getAttribute("aria-label") ?? ""),
      )
    : [...host!.querySelectorAll<HTMLElement>("button[data-fold][aria-expanded]")];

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

  const foldAll = host!.querySelector<HTMLElement>(
    "button[aria-label='Fold all'], button[aria-label='Unfold all']",
  );
  if (foldAll) results.set(keyOf(view, "fold all"), await measure(() => click(foldAll)));
  else na("fold all", "no Fold all button");

  // Wheel and leave: bars of Members capacity only. Open the first person with a writable bar.
  if (view === "members") {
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
      results.set(
        keyOf(view, "wheel x10"),
        await measure(async () => {
          for (let i = 0; i < 10; i++)
            part!.dispatchEvent(
              new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true }),
            );
        }, false),
      );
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
  const radio = [...host!.querySelectorAll<HTMLElement>("[role='radio']")].find(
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
    "Capacity planner, large fixture (700 px). Times in ms: first frame / settled. Counts: renders per kind.",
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

  // T009: FR-005, each wheel step redraws only its bar (10 steps: at most 10 bars, nothing else).
  test("FR-005 (T009): 10 wheel steps redraw only that bar", () => {
    const wheel = rows("members", "wheel x10");
    expect(wheel.length).toBe(1);
    for (const r of wheel) {
      expect(r.counts["Cap.Bar"] ?? 0).toBeLessThanOrEqual(10);
      expect(sum(r, others(["Cap.Bar"]))).toBe(0);
    }
  });

  // T009: FR-006, leaving the bar writes it: only the components of that person, activity and sums redraw. The leave
  // hands the hours to the board and the model rebuilds with new person objects: the 30 sections are memo'd but their
  // person changed (1657 cells redraw). It passes once the model keeps the person objects that did not change (plan D5, T013).
  test.fails("FR-006 (T009/T013): leaving the bar redraws only that person, bar and sums", () => {
    const leave = rows("members", "leave bar");
    expect(leave.length).toBe(1);
    for (const r of leave) {
      expect(sum(r, ["Cap.Group", "Cap.Lane", "Cap.Card", "Cap.Cell"])).toBeLessThanOrEqual(1);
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
        expect(r.counts["Cap.Meter"] ?? 0).toBeLessThanOrEqual(cells + 8);
        expect(r.counts["Cap.Avatar"] ?? 0).toBeLessThanOrEqual(lanes + 2);
        expect(r.counts["Cap.Bar"] ?? 0).toBe(0);
      }
    });
    test(`FR-007 (T012): unfolding mounts only its rows (${VIEW_TEXT[view]})`, () => {
      const unfold = rows(view, "unfold");
      expect(unfold.length).toBe(1);
      for (const r of unfold) {
        const [before, after] = r.mounted ?? [0, 0];
        expect(sum(r, ["Cap.Group", "Cap.Person", "Cap.Section"])).toBeLessThanOrEqual(
          2 + Math.max(0, after - before),
        );
        expect(sum(r, ["Cap.Lane", "Cap.Card", "Cap.Cell", "Cap.Bar"])).toBeLessThanOrEqual(
          3 * Math.max(1, after - before),
        );
      }
    });
  }

  // T012: FR-007, fold all and a view switch are one step: each component draws at most once. Both still fail: "Fold all"
  // changes the open rows, so every lane model is rebuilt (new cards at each draw), and a switch mounts the other view
  // while the model objects are new: they pass with the per-team and per-person builders memo'd (T013).
  test.fails("FR-007 (T012): fold all redraws each group once", () => {
    const all = [...rows("team", "fold all"), ...rows("person", "fold all")];
    expect(all.length).toBe(2);
    for (const r of all) {
      expect(sum(r, ["Cap.Lane", "Cap.Card", "Cap.Cell", "Cap.Bar"])).toBe(0);
      expect(sum(r, ["Cap.Group", "Cap.Person", "Cap.Section"])).toBeLessThanOrEqual(
        (r.mounted?.[0] ?? 0) + 1,
      );
    }
  });
  test.fails("FR-007 (T012): a view switch draws each mounted piece at most once", () => {
    const all = VIEWS.flatMap((v) => rows(v, "switch"));
    expect(all.length).toBe(3);
    for (const r of all)
      for (const k of KINDS) expect(r.counts[k] ?? 0).toBeLessThanOrEqual(r.mounted?.[1] ?? 0);
  });

  // T016: FR-008, an item or a photo change from the host redraws only its own components. Needs a host change
  // sent through the page store; the baseline of that is not taken by this test yet (see T016).
  test.skip("FR-008 (T016): a new photo or item redraws only its own components", () => {});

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
