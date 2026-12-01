import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { FilterPanel, type FilterGroup } from "./FilterPanel.tsx";

// FilterPanel in a real browser (019 T011, FR-002, FR-013): measured layout, labels, groups, colour.

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

const value = (v: string, extra: Partial<FilterGroup["values"][number]> = {}) => ({
  value: v,
  label: v,
  hidden: false,
  count: 1,
  ...extra,
});
const GROUPS: FilterGroup[] = [
  { id: "type", values: [value("Bug", { color: "#CC293D" })] },
  {
    id: "state",
    values: [value("Active", { color: "#007acc" }), value("Done", { color: "#339933" })],
  },
  { id: "prStatus", values: [value("CI failed"), value("No PR", { hollow: true })] },
  { id: "priority", values: [value("1")] },
  { id: "waiting", values: [value("Waiting")] },
];

async function draw(groups: FilterGroup[]) {
  host = document.body.appendChild(document.createElement("div"));
  host.style.width = "300px";
  root = createRoot(host);
  await act(async () => root!.render(<FilterPanel open groups={groups} hiddenInUse={0} />));
  // The panel folds open: wait for its final height.
  await new Promise((r) => setTimeout(r, 400));
}

const panel = () => host!.querySelector<HTMLElement>('[role="group"][aria-label="Filters"]')!;
const groupEls = () => [...panel().querySelectorAll<HTMLElement>('[role="group"][aria-label]')];
const titleOf = (g: HTMLElement) => g.previousElementSibling as HTMLElement;

describe("FilterPanel layout (019 T011)", () => {
  it("rows are 12 px apart, measured", async () => {
    await draw(GROUPS);
    const gs = groupEls();
    expect(gs).toHaveLength(5);
    for (let i = 1; i < gs.length; i++) {
      const prev = Math.max(
        gs[i - 1]!.getBoundingClientRect().bottom,
        titleOf(gs[i - 1]!).getBoundingClientRect().bottom,
      );
      expect(gs[i]!.getBoundingClientRect().top - prev, `row ${i}`).toBeCloseTo(12, 0);
    }
  });

  it("labels share one left column; every chip group starts at one x to its right (300 px)", async () => {
    await draw(GROUPS);
    const gs = groupEls();
    const titles = gs.map(titleOf);
    const lefts = new Set(titles.map((t) => Math.round(t.getBoundingClientRect().left)));
    expect(lefts.size).toBe(1);
    const xs = new Set(gs.map((g) => Math.round(g.getBoundingClientRect().left)));
    expect(xs.size).toBe(1);
    const widest = Math.max(...titles.map((t) => t.getBoundingClientRect().right));
    expect([...xs][0]!).toBeGreaterThan(widest);
    for (const [i, t] of titles.entries())
      expect(
        Math.abs(t.getBoundingClientRect().top - gs[i]!.getBoundingClientRect().top),
      ).toBeLessThan(6);
    expect(panel().scrollWidth).toBeLessThanOrEqual(panel().clientWidth);
  });

  it("labels are in sentence case, in the board's order", async () => {
    await draw(GROUPS);
    expect(groupEls().map((g) => titleOf(g).textContent)).toEqual([
      "Type",
      "State",
      "PR",
      "Priority",
      "Waiting",
    ]);
    for (const g of groupEls()) {
      const t = titleOf(g);
      expect(getComputedStyle(t).textTransform).toBe("none");
      expect(t.textContent).toMatch(/^[A-Z][a-z]*$|^PR$/);
    }
  });

  it("the Duplicates group is absent without a duplicate and drawn with one", async () => {
    await draw([...GROUPS, { id: "duplicates", values: [] }]);
    expect(groupEls().map((g) => g.getAttribute("aria-label"))).not.toContain("Duplicates");
    expect(panel().textContent).not.toContain("Duplicates");
    await act(async () =>
      root!.render(
        <FilterPanel
          open
          hiddenInUse={0}
          groups={[
            ...GROUPS,
            { id: "duplicates", values: [value("duplicates", { label: "Duplicates" })] },
          ]}
        />,
      ),
    );
    await new Promise((r) => setTimeout(r, 100));
    expect(groupEls().map((g) => g.getAttribute("aria-label"))).toContain("Duplicates");
  });

  it("a state chip carries the process colour of the state, in its marker and border", async () => {
    await draw(GROUPS);
    const state = groupEls().find((g) => g.getAttribute("aria-label") === "State")!;
    const [active, done] = [...state.querySelectorAll<HTMLElement>("button")];
    expect(active!.style.getPropertyValue("--m")).toBe("#007acc");
    expect(done!.style.getPropertyValue("--m")).toBe("#339933");
    const dot = (b: HTMLElement) =>
      [...b.querySelectorAll<HTMLElement>("span")].find(
        (e) =>
          getComputedStyle(e).backgroundColor === "rgb(0, 122, 204)" ||
          getComputedStyle(e).backgroundColor === "rgb(51, 153, 51)",
      );
    expect(getComputedStyle(dot(active!)!).backgroundColor).toBe("rgb(0, 122, 204)");
    expect(getComputedStyle(dot(done!)!).backgroundColor).toBe("rgb(51, 153, 51)");
    expect(getComputedStyle(active!).borderTopColor).not.toBe(
      getComputedStyle(done!).borderTopColor,
    );
  });
});
