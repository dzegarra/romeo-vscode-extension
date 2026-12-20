import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../tokens.css";
import { FilterPanel, type FilterGroup, type OpenGroupChoice } from "./FilterPanel.tsx";

// FilterPanel in a real browser (019 T011, T029, FR-002, FR-013): one line per group, one open at a
// time, measured layout, labels, colour, keyboard, the pinned footer.

// Reduced motion can be switched on for a test: Motion reads the media query once and listens to it.
let reduced = false;
const changes = new Set<() => void>();
const realMatchMedia = window.matchMedia.bind(window);
window.matchMedia = (query: string) =>
  query.includes("prefers-reduced-motion")
    ? ({
        get matches() {
          return reduced;
        },
        media: query,
        addListener: (cb: () => void) => changes.add(cb),
        removeListener: (cb: () => void) => changes.delete(cb),
        addEventListener: (_: string, cb: () => void) => changes.add(cb),
        removeEventListener: (_: string, cb: () => void) => changes.delete(cb),
      } as unknown as MediaQueryList)
    : realMatchMedia(query);
const setReduced = (on: boolean) => {
  reduced = on;
  for (const cb of changes) cb();
};

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
  setReduced(false);
  await page.viewport(414, 896);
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

/** The page keeps the choice, as App does. */
function Stateful({
  groups,
  initial,
  hiddenInUse = 0,
}: {
  groups: FilterGroup[];
  initial?: OpenGroupChoice;
  hiddenInUse?: number;
}) {
  const [choice, setChoice] = useState<OpenGroupChoice | undefined>(initial);
  return (
    <FilterPanel
      open
      groups={groups}
      hiddenInUse={hiddenInUse}
      {...(choice === undefined ? {} : { openGroup: choice })}
      onOpenGroup={setChoice}
    />
  );
}

async function draw(
  groups: FilterGroup[],
  props: { initial?: OpenGroupChoice; hiddenInUse?: number; width?: number } = {},
) {
  host = document.body.appendChild(document.createElement("div"));
  host.style.width = `${props.width ?? 300}px`;
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <Stateful
        groups={groups}
        {...(props.initial === undefined ? {} : { initial: props.initial })}
        {...(props.hiddenInUse === undefined ? {} : { hiddenInUse: props.hiddenInUse })}
      />,
    ),
  );
  // The panel folds open: wait for its final height.
  await new Promise((r) => setTimeout(r, 400));
}

const panel = () => host!.querySelector<HTMLElement>('[role="group"][aria-label="Filters"]')!;
const inner = () => panel().firstElementChild as HTMLElement;
const lines = () => [...panel().querySelectorAll<HTMLButtonElement>("button[aria-expanded]")];
/** The name, the chevron and the summary of a line: the children of its inner row. */
const parts = (b: HTMLElement) => b.querySelector("[data-line]")!.children;
const nameOf = (b: HTMLElement) => parts(b)[1]!.textContent;
const line = (name: string) => lines().find((b) => nameOf(b) === name)!;
const chipGroups = () => [...panel().querySelectorAll<HTMLElement>('[role="group"][aria-label]')];
const openNames = () =>
  lines()
    .filter((b) => b.ariaExpanded === "true")
    .map(nameOf);
const settle = () => new Promise((r) => setTimeout(r, 400));
const press = async (name: string) => {
  await act(async () => line(name).click());
  await settle();
};

describe("FilterPanel layout (019 T029)", () => {
  it("one line per group, 24 px high and full width, in the board's order, in sentence case", async () => {
    await draw(GROUPS);
    expect(lines().map(nameOf)).toEqual(["Type", "State", "PR", "Priority", "Waiting"]);
    const list = panel().querySelector("ul")!;
    for (const b of lines()) {
      const r = b.getBoundingClientRect();
      expect(r.height).toBe(24);
      expect(r.width).toBeCloseTo(list.clientWidth - 24, 0);
      expect(getComputedStyle(parts(b)[1]!).textTransform).toBe("none");
      expect(nameOf(b)).toMatch(/^[A-Z][a-z]*$|^PR$/);
    }
    expect(
      new Set(lines().map((b) => Math.round(parts(b)[1]!.getBoundingClientRect().left))).size,
    ).toBe(1);
  });

  it("the name takes the width and the summary sits at the end of the line", async () => {
    await draw(GROUPS);
    const b = line("Type");
    const r = b.getBoundingClientRect();
    expect(parts(b)[2]!.getBoundingClientRect().right).toBeCloseTo(r.right, 0);
    expect(parts(b)[1]!.getBoundingClientRect().right).toBeLessThanOrEqual(
      parts(b)[2]!.getBoundingClientRect().left,
    );
  });

  it("the chips of the open group sit 20 px in from its line, under it; no horizontal overflow (300 px)", async () => {
    await draw(GROUPS);
    const [g] = chipGroups();
    expect(g!.getAttribute("aria-label")).toBe("Type");
    expect(g!.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      line("Type").getBoundingClientRect().bottom - 1,
    );
    expect(getComputedStyle(g!).paddingLeft).toBe("20px");
    expect(panel().scrollWidth).toBeLessThanOrEqual(panel().clientWidth);
  });

  it("the Duplicates group is absent without a duplicate and drawn with one", async () => {
    await draw([...GROUPS, { id: "duplicates", values: [] }]);
    expect(lines().map(nameOf)).not.toContain("Duplicates");
    expect(panel().textContent).not.toContain("Duplicates");
    await act(async () =>
      root!.render(
        <Stateful
          groups={[
            ...GROUPS,
            { id: "duplicates", values: [value("duplicates", { label: "Duplicates" })] },
          ]}
        />,
      ),
    );
    expect(lines().map(nameOf)).toContain("Duplicates");
  });

  it("a state chip carries the process colour of the state, in its marker and border", async () => {
    await draw(GROUPS, { initial: "state" });
    const state = chipGroups().find((g) => g.getAttribute("aria-label") === "State")!;
    const [active, done] = [...state.querySelectorAll<HTMLElement>("button")].map((b) =>
      b.closest<HTMLElement>("[data-slot=badge]")!,
    );
    expect(active!.style.getPropertyValue("--tone")).toBe("#007acc");
    expect(done!.style.getPropertyValue("--tone")).toBe("#339933");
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

  it("a state the process no longer lists comes last under its own line", async () => {
    await draw(
      [
        {
          id: "state",
          values: [value("Active"), value("Old", { notInProcess: true, hollow: true })],
        },
      ],
      { hiddenInUse: 0 },
    );
    const g = chipGroups()[0]!;
    expect(g.textContent!.indexOf("Not in the process")).toBeLessThan(
      g.textContent!.indexOf("Old"),
    );
  });
});

describe("FilterPanel groups (019 T029)", () => {
  it("Type is open first, the others closed; only one group is open at a time", async () => {
    await draw(GROUPS);
    expect(openNames()).toEqual(["Type"]);
    expect(chipGroups().map((g) => g.getAttribute("aria-label"))).toEqual(["Type"]);
    await press("PR");
    expect(openNames()).toEqual(["PR"]);
    expect(chipGroups().map((g) => g.getAttribute("aria-label"))).toEqual(["PR"]);
  });

  it("pressing the open line closes it and none is open", async () => {
    await draw(GROUPS);
    await press("Type");
    expect(openNames()).toEqual([]);
    expect(chipGroups()).toHaveLength(0);
    await press("State");
    expect(openNames()).toEqual(["State"]);
  });

  it("the first drawn group opens when Type is not drawn, and when the choice is not drawn", async () => {
    await draw(GROUPS.slice(1));
    expect(openNames()).toEqual(["State"]);
    await act(async () => root!.unmount());
    host!.remove();
    await draw(GROUPS.slice(1), { initial: "type" });
    expect(openNames()).toEqual(["State"]);
  });

  it("each line has aria-expanded and aria-controls naming the chip group it opens", async () => {
    await draw(GROUPS);
    for (const b of lines()) {
      expect(b.type).toBe("button");
      expect(b.hasAttribute("aria-controls")).toBe(true);
    }
    expect(line("Type").getAttribute("aria-expanded")).toBe("true");
    expect(line("State").getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById(line("Type").getAttribute("aria-controls")!)).toBe(
      chipGroups()[0],
    );
  });

  it("the summary reads n shown, or k of n hidden in bold", async () => {
    await draw(
      [
        { id: "type", values: [value("Bug"), value("Task")] },
        { id: "state", values: [value("A"), value("B", { hidden: true }), value("C")] },
      ],
      { hiddenInUse: 1 },
    );
    const summary = (n: string) => parts(line(n))[2] as HTMLElement;
    expect(summary("Type").textContent).toBe("2 shown");
    expect(getComputedStyle(summary("Type")).fontWeight).toBe("500");
    expect(summary("State").textContent).toBe("1 of 3 hidden");
    expect(getComputedStyle(summary("State")).fontWeight).toBe("600");
  });

  it("the chevron is turned when the group is closed", async () => {
    await draw(GROUPS);
    const turn = (n: string) => getComputedStyle(parts(line(n))[0]!).transform;
    expect(turn("Type")).toBe("none");
    expect(turn("State")).not.toBe("none");
  });
});

describe("FilterPanel keyboard (019 T029)", () => {
  it("Tab goes line by line, the open group's chips right after its line, then Reset, then Show all", async () => {
    await draw(GROUPS, { initial: "state" });
    line("Type").focus();
    const seen: string[] = [];
    const here = () => {
      const e = document.activeElement as HTMLElement;
      return e.hasAttribute("aria-expanded")
        ? `line:${nameOf(e)}`
        : (e.getAttribute("aria-label") ?? e.textContent ?? "");
    };
    seen.push(here());
    for (let i = 0; i < 9; i++) {
      await userEvent.tab();
      seen.push(here());
    }
    expect(seen).toEqual([
      "line:Type",
      "line:State",
      "Active, 1 card, shown",
      "Done, 1 card, shown",
      "line:PR",
      "line:Priority",
      "line:Waiting",
      "Reset to default",
      "Show all",
      expect.anything(),
    ]);
  });

  it("Enter and Space toggle a line", async () => {
    await draw(GROUPS);
    line("State").focus();
    await userEvent.keyboard("{Enter}");
    await settle();
    expect(openNames()).toEqual(["State"]);
    await userEvent.keyboard(" ");
    await settle();
    expect(openNames()).toEqual([]);
    await userEvent.keyboard(" ");
    await settle();
    expect(openNames()).toEqual(["State"]);
  });

  it("no chip of a closed group can be focused, not even while its group folds away", async () => {
    await draw(GROUPS);
    const typeChips = chipGroups()[0]!;
    await act(async () => line("State").click());
    // Straight after the press the old group may still be on the page, but it is inert.
    if (typeChips.isConnected) expect(typeChips.hasAttribute("inert")).toBe(true);
    await settle();
    expect(typeChips.isConnected).toBe(false);
    const focusable = [...panel().querySelectorAll<HTMLElement>("button")].filter(
      (b) => !b.closest("[inert]") && b.tabIndex >= 0,
    );
    expect(focusable.map((b) => b.getAttribute("aria-label") ?? b.textContent)).not.toContain(
      "Bug, 1 card, shown",
    );
  });
});

describe("FilterPanel height and footer (019 T029)", () => {
  const MANY: FilterGroup[] = [
    {
      id: "type",
      values: Array.from({ length: 40 }, (_, i) => value(`Type number ${i + 1}`)),
    },
    ...GROUPS.slice(1),
  ];

  it("the panel is at most half the view; the groups scroll; the footer buttons stay inside", async () => {
    await page.viewport(300, 400);
    await draw(MANY);
    const box = inner().getBoundingClientRect();
    expect(box.height).toBeLessThanOrEqual(window.innerHeight * 0.5 + 1);
    const list = panel().querySelector<HTMLElement>("ul")!;
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    expect(getComputedStyle(list).overflowY).toBe("auto");
    list.scrollTop = list.scrollHeight;
    expect(list.scrollTop).toBeGreaterThan(0);
    for (const name of ["Reset to default", "Show all"]) {
      const b = [...panel().querySelectorAll("button")].find((x) => x.textContent === name)!;
      const r = b.getBoundingClientRect();
      expect(r.top, name).toBeGreaterThanOrEqual(box.top);
      expect(r.bottom, name).toBeLessThanOrEqual(box.bottom);
      expect(r.left, name).toBeGreaterThanOrEqual(box.left);
      expect(r.right, name).toBeLessThanOrEqual(box.right);
      // Not under the list: the footer is below the scroll area.
      expect(r.top, name).toBeGreaterThanOrEqual(list.getBoundingClientRect().bottom - 1);
    }
  });

  it("with a view under 360 px high the count is visually hidden but stays for screen readers", async () => {
    await draw(GROUPS, { hiddenInUse: 2 });
    const summary = () =>
      [...panel().querySelectorAll<HTMLElement>("span")].find((e) =>
        /values? hidden$|^Nothing hidden$/.test(e.textContent ?? ""),
      )!;
    expect(summary().textContent).toBe("2 values hidden");
    expect(summary().getBoundingClientRect().width).toBeGreaterThan(50);
    await page.viewport(300, 340);
    await vi.waitFor(() => expect(window.innerHeight).toBeLessThan(360));
    expect(summary().textContent).toBe("2 values hidden");
    expect(summary().getBoundingClientRect().width).toBeLessThanOrEqual(1);
    expect(getComputedStyle(summary().parentElement!).flexWrap).toBe("nowrap");
  });
});

describe("FilterPanel motion (019 T029)", () => {
  it("with reduced motion a group opens and closes at once", async () => {
    setReduced(true);
    await draw(GROUPS);
    await act(async () => line("State").click());
    expect(chipGroups().map((g) => g.getAttribute("aria-label"))).toEqual(["State"]);
    await act(async () => line("State").click());
    expect(chipGroups()).toHaveLength(0);
  });

  it("without reduced motion the closing group is still there for a moment, inert", async () => {
    await draw(GROUPS);
    const g = chipGroups()[0]!;
    await act(async () => line("Type").click());
    expect(g.isConnected).toBe(true);
    expect(g.hasAttribute("inert")).toBe(true);
    await settle();
    expect(g.isConnected).toBe(false);
  });
});

function Toggle() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" data-testid="toggle" onClick={() => setOpen((o) => !o)} />
      <FilterPanel open={open} groups={GROUPS} hiddenInUse={0} />
    </>
  );
}

describe("FilterPanel panel fold (019 T029)", () => {
  const drawToggle = async () => {
    host = document.body.appendChild(document.createElement("div"));
    host.style.width = "300px";
    root = createRoot(host);
    await act(async () => root!.render(<Toggle />));
    const toggle = host.querySelector<HTMLElement>('[data-testid="toggle"]')!;
    // Close it, wait out the fold, then it is drawn closed.
    await act(async () => toggle.click());
    await settle();
    return toggle;
  };

  it("with reduced motion the panel opens and closes at once", async () => {
    setReduced(true);
    const toggle = await drawToggle();
    expect(host!.querySelector('[aria-label="Filters"][role="group"]')).toBeNull();
    await act(async () => toggle.click());
    const el = panel();
    expect(getComputedStyle(el).opacity).toBe("1");
    expect(el.getBoundingClientRect().height).toBeGreaterThan(100);
    await act(async () => toggle.click());
    expect(el.isConnected).toBe(false);
  });

  it("without reduced motion the panel still folds", async () => {
    const toggle = await drawToggle();
    await act(async () => toggle.click());
    await settle();
    const el = panel();
    await act(async () => toggle.click());
    expect(el.isConnected).toBe(true);
    await settle();
    expect(el.isConnected).toBe(false);
  });
});
