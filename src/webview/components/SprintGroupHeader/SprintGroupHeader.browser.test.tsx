import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../../tailwind.css";
import { SprintGroup } from "../SprintGroup/SprintGroup.tsx";
import { SprintGroupHeader } from "./SprintGroupHeader.tsx";

// The sprint header's bar in a real browser (019 T014, FR-013, FR-014).

let root: Root | undefined;
let host: HTMLDivElement | undefined;
const VARS = {
  "--vscode-sideBar-background": "#252526",
  "--vscode-foreground": "#cccccc",
  "--vscode-charts-green": "#339933",
  "--vscode-focusBorder": "#007acc",
};
afterEach(async () => {
  for (const k of Object.keys(VARS)) document.documentElement.style.removeProperty(k);
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

async function draw(el: React.ReactElement) {
  for (const [k, v] of Object.entries(VARS)) document.documentElement.style.setProperty(k, v);
  host = document.body.appendChild(document.createElement("div"));
  host.style.width = "300px";
  // Hit-testing skips the host, so the real mouse (left anywhere by an earlier test file in the
  // same browser) cannot hover the header; the tests' dispatched events still reach it.
  host.style.pointerEvents = "none";
  root = createRoot(host);
  await act(async () => root!.render(<div className="bu-theme-dark">{el}</div>));
}

const bar = () => host!.querySelector<HTMLElement>('[role="progressbar"]')!;
const layer = (n: string) => bar().querySelector<HTMLElement>(`[data-layer="${n}"]`)!;
// The count shows one of two stacked faces; the idle one is `aria-hidden` and transparent.
const shownText = (el: Element) =>
  [...el.querySelectorAll<HTMLElement>('[class*="face"]')]
    .filter((f) => f.getAttribute("aria-hidden") !== "true")
    .map((f) => f.textContent)
    .join("");
const count = () => shownText(host!.querySelector<HTMLElement>('[class*="count"]')!);
const slot = () => shownText(host!.querySelector<HTMLElement>('[class*="slot"]')!);
// The bar swaps the counts and the badge swaps the dates, each on its own hover (031 FR-006).
const hoverOn = (sel: string, on: boolean) =>
  act(async () => {
    host!
      .querySelector(sel)!
      .dispatchEvent(new PointerEvent(on ? "pointerover" : "pointerout", { bubbles: true }));
  });
const hover = (on: boolean) => hoverOn('[role="progressbar"]', on);
const hoverBadge = (on: boolean) => hoverOn('[class*="slot"]', on);
const MINE = { done: 3, inProgress: 2, total: 5 };

describe("SprintGroupHeader progress (019 T014)", () => {
  it("with the sprint's counts: 12/40, layers on the sprint's scale, the user's share solid in front", async () => {
    await draw(
      <SprintGroupHeader
        title="Sprint 4"
        {...MINE}
        sprint={{ done: 12, inProgress: 8, total: 40 }}
        tooltipOpen
      />,
    );
    // At rest the user's count; the sprint's on hover (031 FR-005, FR-006).
    await hover(false); // the real pointer may rest over the header from an earlier test
    expect(count()).toBe("3/5");
    await hover(true);
    await vi.waitFor(() => expect(count()).toBe("12/40"));
    const w = bar().getBoundingClientRect().width;
    const box = (n: string) => layer(n).getBoundingClientRect();
    const left = (n: string) => box(n).left - bar().getBoundingClientRect().left;
    // Until the fill's width tween ends (slower when the whole suite loads the machine).
    await vi.waitFor(() => {
      expect(box("scope-done").width).toBeCloseTo((w * 12) / 40, 0);
      expect(left("scope-doing")).toBeCloseTo((w * 12) / 40, 0);
      expect(box("scope-doing").width).toBeCloseTo((w * 8) / 40, 0);
      expect(box("done").width).toBeCloseTo((w * 3) / 40, 0);
      expect(left("doing")).toBeCloseTo((w * 12) / 40, 0);
      expect(box("doing").width).toBeCloseTo((w * 2) / 40, 0);
    });
    // Behind and in front: the solid share is what is hit inside it, the faint layer past it.
    host!.style.pointerEvents = ""; // draw() turns hit-testing off
    const r = bar().getBoundingClientRect();
    const at = (x: number) => document.elementFromPoint(r.left + x, r.top + r.height / 2);
    expect(at(2)).toBe(layer("done"));
    expect(at((w * 6) / 40)).toBe(layer("scope-done"));
    expect(getComputedStyle(layer("done")).backgroundColor).not.toBe(
      getComputedStyle(layer("scope-done")).backgroundColor,
    );
    expect(bar().getAttribute("aria-valuemax")).toBe("40");
    // The tooltip gives both.
    const tip = document.body.textContent!;
    expect(tip).toContain("Yours: 3 done, 2 in progress, 0 not started, 5 cards.");
    expect(tip).toContain("Sprint: 12 done, 8 in progress, 20 not started, 40 cards.");
    expect(tip).toContain("Tasks are not counted.");
  });

  it("without the sprint's counts: the user's bar alone, the tooltip has no Sprint line", async () => {
    await draw(<SprintGroupHeader title="Sprint 4" {...MINE} tooltipOpen />);
    expect(host!.textContent).toContain("3/5");
    const w = bar().getBoundingClientRect().width;
    expect(layer("done").getBoundingClientRect().width).toBeCloseTo((w * 3) / 5, 0);
    expect(layer("doing").getBoundingClientRect().width).toBeCloseTo((w * 2) / 5, 0);
    expect(getComputedStyle(layer("scope-done")).opacity).toBe("0");
    expect(document.body.textContent).toContain("Yours: 3 done, 2 in progress, 0 not started");
    expect(document.body.textContent).not.toContain("Sprint:");
  });

  it("the tooltip's grid: Yours 2/2/1 of 5, Sprint 2/2/3 of 7; not started never goes below 0", async () => {
    await draw(
      <SprintGroupHeader
        title="S"
        done={2}
        inProgress={2}
        total={5}
        sprint={{ done: 2, inProgress: 2, total: 7 }}
        tooltipOpen
      />,
    );
    const grid = document.body.querySelector<HTMLElement>('[aria-hidden="true"] > div')!;
    expect([...grid.children].map((c) => c.textContent)).toEqual([
      "",
      "Yours",
      "Sprint",
      "Done",
      "2",
      "2",
      "In progress",
      "2",
      "2",
      "Not started",
      "1",
      "3",
      "Total cards",
      "5",
      "7",
    ]);
    expect(document.body.textContent).toContain(
      "Yours: 2 done, 2 in progress, 1 not started, 5 cards. Sprint: 2 done, 2 in progress, 3 not started, 7 cards.",
    );
    await act(async () =>
      root!.render(
        <div className="bu-theme-dark">
          <SprintGroupHeader title="S" done={4} inProgress={3} total={5} tooltipOpen />
        </div>,
      ),
    );
    expect(document.body.textContent).toContain("0 not started, 5 cards.");
    expect(document.body.textContent).not.toContain("-");
  });

  it("a sprint of 0 items counts as no sprint counts", async () => {
    await draw(
      <SprintGroupHeader title="S" {...MINE} sprint={{ done: 0, inProgress: 0, total: 0 }} />,
    );
    expect(host!.textContent).toContain("3/5");
    expect(getComputedStyle(layer("scope-done")).opacity).toBe("0");
  });

  it("lane geometry (031): the header spans the lane's content, the cards sit 8 px in, the bar ends 8 px in; the hidden-by-filters button sits 8 px in", async () => {
    await draw(
      <ul role="tree" style={{ margin: 0, padding: 0 }}>
        <SprintGroup title="Sprint 4" {...MINE} sprint={{ done: 12, inProgress: 8, total: 40 }}>
          <li data-card style={{ height: 30 }}>
            card
          </li>
        </SprintGroup>
        <SprintGroup title="Empty" allHidden hiddenByFilters={2} />
      </ul>,
    );
    const card = host!.querySelector<HTMLElement>("[data-card]")!.getBoundingClientRect();
    const head = host!.querySelector<HTMLElement>("[data-toggle]")!.getBoundingClientRect();
    expect(card.left - head.left).toBe(8);
    expect(head.right - card.right).toBe(8);
    expect(bar().getBoundingClientRect().right).toBeLessThanOrEqual(head.right - 8);
    const count = bar().nextElementSibling!.getBoundingClientRect();
    expect(count.right).toBeCloseTo(head.right - 8, 0);
    const hidden = [...host!.querySelectorAll<HTMLElement>("button")].find(
      (d) => d.textContent === "2 hidden by filters",
    )!;
    const lane = hidden.closest("li")!.getBoundingClientRect();
    expect(hidden.getBoundingClientRect().left - lane.left).toBe(1 + 4 + 8);
    expect(lane.right - hidden.getBoundingClientRect().right).toBe(1 + 8);
  });
});

describe("SprintGroupHeader lane header (031 T003)", () => {
  const props = {
    title: "S",
    badge: "4 days left",
    dates: "16–27 Nov",
    datesFull: "Mon 16 Nov – Fri 27 Nov 2026",
    ...MINE,
    sprint: { done: 12, inProgress: 8, total: 40 },
  };
  it("rest: badge and the user's count; each hover swaps only its own element; leave: back", async () => {
    await draw(<SprintGroupHeader {...props} />);
    expect(slot()).toBe("4 days left");
    expect(count()).toBe("3/5");
    await hover(true);
    await vi.waitFor(() => expect(count()).toBe("12/40"));
    expect(slot()).toBe("4 days left");
    await hover(false);
    await vi.waitFor(() => expect(count()).toBe("3/5"));
    await hoverBadge(true);
    await vi.waitFor(() => expect(slot()).toBe("16–27 Nov"));
    expect(count()).toBe("3/5");
    await hoverBadge(false);
    await vi.waitFor(() => expect(slot()).toBe("4 days left"));
  });

  it("no sprint counts: hover keeps the user's count; no dates: the badge stays", async () => {
    await draw(<SprintGroupHeader {...props} sprint={undefined} dates={undefined} />);
    await hover(true);
    await hoverBadge(true);
    await new Promise((r) => setTimeout(r, 300));
    expect(slot()).toBe("4 days left");
    expect(count()).toBe("3/5");
  });

  it("stuck: one line, the count beside the name", async () => {
    await draw(
      <div data-stuck="">
        <SprintGroupHeader {...props} />
      </div>,
    );
    const line2 = host!.querySelector<HTMLElement>('[class*="line2"]')!;
    expect(getComputedStyle(line2).display).toBe("none");
  });

  it("loading: an empty track, no count", async () => {
    await draw(<SprintGroupHeader {...props} loading />);
    expect(bar()).not.toBeNull();
    expect(host!.textContent).not.toContain("/");
  });
});

describe("stuck header keeps the lane's height (031)", () => {
  it("a last lane scrolled to the bottom: data-stuck is stable and nothing below moves", async () => {
    for (const [k, v] of Object.entries(VARS)) document.documentElement.style.setProperty(k, v);
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <div className="bu-theme-dark">
          <div id="sc" style={{ height: 300, overflowY: "auto", width: 300 }}>
            <ul role="tree" style={{ margin: 0, padding: 0 }}>
              <SprintGroup
                title="Last"
                {...MINE}
                sprint={{ done: 12, inProgress: 8, total: 40 }}
                stickyTop={0}
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <li key={i} data-card style={{ height: 40 }}>
                    card
                  </li>
                ))}
              </SprintGroup>
            </ul>
          </div>
        </div>,
      ),
    );
    const sc = host.querySelector<HTMLElement>("#sc")!;
    sc.scrollTop = sc.scrollHeight;
    const head = () => host!.querySelector<HTMLElement>("[data-sticky]")!;
    const last = () => [...host!.querySelectorAll<HTMLElement>("[data-card]")].at(-1)!;
    await vi.waitFor(() => expect(head().hasAttribute("data-stuck")).toBe(true));
    await new Promise((r) => setTimeout(r, 200));
    const top = last().getBoundingClientRect().top;
    const height = sc.scrollHeight;
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      expect(head().hasAttribute("data-stuck")).toBe(true);
      expect(last().getBoundingClientRect().top).toBe(top);
      expect(sc.scrollHeight).toBe(height);
    }
  });
});
