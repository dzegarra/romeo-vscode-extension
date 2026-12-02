import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { SprintGroup } from "../SprintGroup/SprintGroup.tsx";
import { SprintGroupHeader } from "./SprintGroupHeader.tsx";

// The sprint header's bar in a real browser (019 T014, FR-013, FR-014).

let root: Root | undefined;
let host: HTMLDivElement | undefined;
const VARS = { "--vscode-charts-green": "#339933", "--vscode-focusBorder": "#007acc" };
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
  root = createRoot(host);
  await act(async () => root!.render(<div className="bu-theme-dark">{el}</div>));
}

const bar = () => host!.querySelector<HTMLElement>('[role="progressbar"]')!;
const layer = (n: string) => bar().querySelector<HTMLElement>(`[data-layer="${n}"]`)!;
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
    expect(host!.textContent).toContain("12/40");
    expect(host!.textContent).not.toContain("3/5");
    const w = bar().getBoundingClientRect().width;
    const box = (n: string) => layer(n).getBoundingClientRect();
    const left = (n: string) => box(n).left - bar().getBoundingClientRect().left;
    expect(box("scope-done").width).toBeCloseTo((w * 12) / 40, 0);
    expect(left("scope-doing")).toBeCloseTo((w * 12) / 40, 0);
    expect(box("scope-doing").width).toBeCloseTo((w * 8) / 40, 0);
    expect(box("done").width).toBeCloseTo((w * 3) / 40, 0);
    expect(left("doing")).toBeCloseTo((w * 12) / 40, 0);
    expect(box("doing").width).toBeCloseTo((w * 2) / 40, 0);
    // Behind and in front: the solid share is what is hit inside it, the faint layer past it.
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
    expect(bar().querySelector("[data-layer]")).toBeNull();
    const w = bar().getBoundingClientRect().width;
    const fill = [...bar().children].map((c) => c.getBoundingClientRect().width);
    expect(fill[0]).toBeCloseTo((w * 3) / 5, 0);
    expect(fill[1]).toBeCloseTo((w * 2) / 5, 0);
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
    expect(bar().querySelector("[data-layer]")).toBeNull();
  });

  it("the header's edges and the bar's right edge are the cards' edges; the dashed box keeps its 20 px margin", async () => {
    await draw(
      <ul role="tree" style={{ margin: 0, padding: 0 }}>
        <SprintGroup
          title="Sprint 4"
          {...MINE}
          sprint={{ done: 12, inProgress: 8, total: 40 }}
          subtitle="9–20 Nov · Team"
        >
          <li data-card style={{ height: 30 }}>
            card
          </li>
        </SprintGroup>
        <SprintGroup title="Empty" allHidden hiddenByFilters={2} />
      </ul>,
    );
    const card = host!.querySelector<HTMLElement>("[data-card]")!.getBoundingClientRect();
    const head = host!.querySelector<HTMLElement>("[data-toggle]")!.getBoundingClientRect();
    expect(head.left).toBe(card.left);
    expect(head.right).toBe(card.right);
    expect(bar().getBoundingClientRect().right).toBeLessThanOrEqual(card.right);
    const count = bar().nextElementSibling!.getBoundingClientRect();
    expect(count.right).toBeCloseTo(card.right, 0);
    const dashed = [...host!.querySelectorAll<HTMLElement>("div")].find((d) =>
      d.textContent?.startsWith("Every card of this sprint"),
    )!;
    expect(dashed.getBoundingClientRect().left - card.left).toBe(20);
    expect(dashed.getBoundingClientRect().right).toBe(card.right);
  });
});
