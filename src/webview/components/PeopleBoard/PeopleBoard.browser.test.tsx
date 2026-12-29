import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { measureRenders, takeRenderCounts } from "../../pageStore.ts";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { PeopleBoard, type PeopleBoardLabels, type PeopleGroupModel } from "./PeopleBoard.tsx";

document.documentElement.style.setProperty("--vscode-sideBar-background", "#181818");
document.documentElement.style.setProperty("--vscode-foreground", "#cccccc");

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = host = undefined;
});

const labels: PeopleBoardLabels = {
  more: (n) => `+${String(n)} more`,
  moreTip: "Show all",
  showMore: "Show more",
  showLess: "Show less",
  loading: "Loading",
};

const team = (name: string, extra: Partial<PeopleGroupModel> = {}): PeopleGroupModel => ({
  key: name,
  section: true,
  name,
  sub: "2 people",
  fold: name,
  lanes: [],
  ...extra,
});

describe("PeopleBoard sections", () => {
  it("are as tall as the layout: a folded one is its first row, an open one at least its cell, and a 4 px groove", async () => {
    let layout = 0;
    let asked = "";
    host = document.body.appendChild(document.createElement("div"));
    host.style.width = "700px";
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <PeopleBoard
          columns={[{ key: "s1", label: "Sprint 1" }]}
          teamColumn
          labels={labels}
          folds={{ Folded: true, "With action": true }}
          onToggleFold={(key) => (asked = key)}
          groups={[
            team("Folded"),
            team("With action", { action: { text: "Set activities…", onClick: () => undefined } }),
            // No fold: an open section, with its button.
            team("Unfoldable", { fold: null, action: { text: "Show", onClick: () => undefined } }),
            team("A team with a name long enough to take two lines in its cell"),
          ]}
          overlay={({ height }) => {
            layout = height;
            return null;
          }}
        />,
      ),
    );
    const sections = [...host.querySelectorAll<HTMLElement>('[data-section-header="column"]')];
    const heights = sections.map((el) => el.getBoundingClientRect().height);
    expect(heights).toEqual([32, 32, 100, 100]);
    expect(heights.reduce((a, b) => a + b, 0)).toBe(layout);
    // The buttons are in the cell of a folded section and in the label of an open one.
    const texts = sections.map((el) => el.textContent);
    expect(texts[1]).toContain("Set activities…");
    expect(texts[2]).toContain("Show");
    // The days start at the same x, folded or open; the fold button stays through a click on the cell.
    const lefts = sections.map(
      (el) => el.querySelector("[data-section-lane] > :last-child")!.getBoundingClientRect().left,
    );
    expect(new Set(lefts).size).toBe(1);
    await act(async () => sections[0]!.querySelector<HTMLElement>("[data-section-cell]")!.click());
    expect(asked).toBe("Folded");
  });
});

describe("PeopleBoard group info", () => {
  it("opens its card on a click without folding, and stays inside a narrow label", async () => {
    let folds = 0;
    host = document.body.appendChild(document.createElement("div"));
    host.style.width = "700px";
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <PeopleBoard
          columns={[{ key: "s1", label: "Sprint 1" }]}
          labels={labels}
          labelWidth={160}
          onToggleFold={() => folds++}
          groups={[
            {
              key: "none",
              name: "No activity",
              sub: "12 people · 3 unassigned",
              fold: "none",
              rest: true,
              info: { title: "What is No activity?", parts: [{ why: "No hours", fix: "Add" }] },
              lanes: [{ key: "p1", label: { name: "User 2" }, open: true, cells: [] }],
            },
          ]}
        />,
      ),
    );
    const button = host.querySelector<HTMLElement>('[aria-label="What is No activity?"]')!;
    const cell = button.closest("[data-pinned]")!.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    expect(box.width).toBeGreaterThan(0);
    expect(box.right).toBeLessThanOrEqual(cell.right);
    await act(async () => button.click());
    await expect.poll(() => document.body.textContent).toContain("No hours");
    expect(folds).toBe(0);
  });
});

describe("PeopleBoard row labels", () => {
  it("keep their content at the top of a tall lane, and in view under the sticky headers", async () => {
    const items = Array.from({ length: 12 }, (_, i): PlanItemModel => ({
      level: "requirement",
      id: i + 1,
      title: `Card ${String(i + 1)}`,
      type: { name: "Item", color: "#888", icon: "" },
      category: "InProgress",
      hue: "var(--team-0)",
      tone: "committed",
      badges: [],
      effort: "3d",
    }));
    host = document.body.appendChild(document.createElement("div"));
    host.style.cssText = "width:700px;height:300px;overflow:auto";
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <PeopleBoard
          columns={[{ key: "s1", label: "Sprint 1" }]}
          teamColumn
          labels={labels}
          onToggleRow={() => undefined}
          groups={[
            team("Team A"),
            {
              key: "Team A|dev",
              name: "Development",
              fold: "dev",
              lanes: [
                { key: "p1", label: { name: "User 2" }, open: true, cells: [{ col: 0, items }] },
              ],
            },
          ]}
        />,
      ),
    );
    const label = host.querySelector<HTMLElement>("[data-row-label]")!;
    const content = label.firstElementChild!;
    const top = (el: Element) => el.getBoundingClientRect().top;
    expect(label.getBoundingClientRect().height).toBeGreaterThan(500);
    expect(top(content) - top(label)).toBeLessThanOrEqual(1);
    const lane = top(label);
    host.scrollTop = 250;
    await act(async () => new Promise((r) => requestAnimationFrame(() => r(undefined))));
    expect(top(label)).toBe(lane - 250);
    const header = [...host.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Development"),
    )!;
    // Right under the group's header row (32 px), which sticks too.
    const row =
      header.closest<HTMLElement>("[data-group-header]") ?? header.parentElement!.parentElement!;
    expect(Math.abs(top(content) - row.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1);
  });
});

describe("PeopleBoard cost of a frame", () => {
  const item = (id: number): PlanItemModel => ({
    level: "requirement",
    id,
    title: `Card ${String(id)}`,
    type: { name: "Item", color: "#888", icon: "" },
    category: "InProgress",
    hue: "var(--team-0)",
    tone: "committed",
    badges: [],
    effort: "3d",
  });
  const columns = [{ key: "s1", label: "Sprint 1" }];
  const groups = [1, 2, 3, 4].map((n) =>
    team(`Person ${String(n)}`, {
      lanes: [
        {
          key: `p${String(n)}`,
          label: { name: "Team A" },
          open: false,
          cells: [{ col: 0, items: [item(n)] }],
        },
      ],
    }),
  );
  const onToggleFold = (): void => undefined;
  const draw = (extra: Partial<Parameters<typeof PeopleBoard>[0]> = {}): Promise<void> =>
    act(async () =>
      root!.render(
        <PeopleBoard
          columns={columns}
          labels={labels}
          groups={groups}
          onToggleFold={onToggleFold}
          {...extra}
        />,
      ),
    );
  const mountBoard = async (): Promise<void> => {
    host = document.body.appendChild(document.createElement("div"));
    host.style.width = "700px";
    root = createRoot(host);
    await draw();
  };

  it("no group clips its lanes at rest, before or after a fold", async () => {
    await mountBoard();
    const clips = (): string[] =>
      [...host!.querySelectorAll<HTMLElement>("[data-lanes]")].map(
        (el) => getComputedStyle(el).overflowY,
      );
    expect(clips()).toEqual(["visible", "visible", "visible", "visible"]);
    await draw({ folds: { "Person 1": true } });
    await expect.poll(() => clips().length).toBe(3);
    await draw();
    expect(clips()[0]).toBe("clip");
    await expect.poll(clips).toEqual(["visible", "visible", "visible", "visible"]);
  });

  it("a dragged card draws only the group it comes from and the one under it", async () => {
    await mountBoard();
    measureRenders(true);
    try {
      takeRenderCounts();
      await draw({
        dragging: { id: 1, drop: { lane: "p2", col: 0, refused: false, label: "Assign" } },
      });
      expect(takeRenderCounts()["Cap.Group"]).toBe(2);
    } finally {
      measureRenders(false);
    }
  });
});

describe("PeopleBoard compact", () => {
  const card = (id: number): PlanItemModel => ({
    level: "requirement",
    id,
    title: `A long title that does not fit in the column of card ${String(id)}`,
    type: { name: "Item", color: "#888", icon: "" },
    category: "InProgress",
    hue: "var(--team-0)",
    tone: "committed",
    badges: [],
    effort: "3d",
  });
  const lane = (key: string, items: number, meter: boolean, teams: string[] = []) => ({
    key,
    open: false,
    label: { name: "A person with a long name", sub: "Development, Testing", teams },
    cells: [
      {
        col: 0,
        ...(meter ? { meter: { planned: 3, capacity: 8 } } : {}),
        items: Array.from({ length: items }, (_, i) => card(Number(key) * 10 + i)),
      },
    ],
  });
  const lanes = [
    lane("1", 1, false, ["Team A", "Team B", "Team C"]),
    lane("2", 1, true),
    lane("3", 4, true),
    lane("4", 0, false),
    lane("5", 2, false),
  ];

  it("is one card high per row at least; cards are 24 px, inside their rows, with no overlap", async () => {
    let boxes: number[] = [];
    let opened: number | undefined;
    host = document.body.appendChild(document.createElement("div"));
    host.style.width = "700px";
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <PeopleBoard
          columns={[{ key: "s1", label: "Sprint 1" }]}
          density="compact"
          labels={labels}
          onToggleRow={() => undefined}
          onOpen={(id) => (opened = id)}
          groups={[{ key: "g", name: "GROUP", lanes }]}
          overlay={(frame) => {
            boxes = [...frame.boxes.values()].map((b) => b.h);
            return null;
          }}
        />,
      ),
    );
    const rows = [...host.querySelectorAll<HTMLElement>("[data-lane]")];
    expect(rows.map((r) => r.getBoundingClientRect().height)).toEqual([28, 48, 100, 28, 54]);
    expect(new Set(boxes)).toEqual(new Set([24]));
    for (const row of rows) {
      const box = row.getBoundingClientRect();
      const parts = [
        ...row.querySelectorAll<HTMLElement>(
          "[data-card-id], [data-row-label] button, [data-cell] ~ div",
        ),
      ].map((el) => el.getBoundingClientRect());
      for (const part of parts) {
        expect(part.top).toBeGreaterThanOrEqual(box.top);
        expect(part.bottom).toBeLessThanOrEqual(box.bottom);
      }
      const cards = [...row.querySelectorAll<HTMLElement>("[data-card-id]")].map((el) =>
        el.getBoundingClientRect(),
      );
      for (const el of row.querySelectorAll<HTMLElement>("[data-card-id]"))
        expect(el.getBoundingClientRect().height).toBe(24);
      for (let i = 1; i < cards.length; i++)
        expect(cards[i]!.top).toBeGreaterThanOrEqual(cards[i - 1]!.bottom);
      // The label is one line.
      const label = row.querySelector<HTMLElement>("[data-row-label]")!;
      expect(label.scrollHeight).toBeLessThanOrEqual(Math.ceil(box.height) + 1);
    }
    // The title alone, cut inside the card; a click on it opens the item.
    const card10 = host.querySelector<HTMLElement>('[data-card-id="10"]')!;
    expect(card10.textContent).toBe(card(10).title);
    const text = card10.querySelector<HTMLElement>("button span:not(:has(span))")!;
    expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
    expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(
      card10.getBoundingClientRect().right,
    );
    await act(async () => card10.querySelector("button")!.click());
    expect(opened).toBe(10);
  });
});

describe("PeopleBoard resize", () => {
  it("moves the days with the label column and draws no lane, cell or card again", async () => {
    const items = Array.from({ length: 4 }, (_, i): PlanItemModel => ({
      level: "requirement",
      id: i + 1,
      title: `Card ${String(i + 1)}`,
      type: { name: "Item", color: "#888", icon: "" },
      category: "InProgress",
      hue: "var(--team-0)",
      tone: "committed",
      badges: [],
      effort: "3d",
    }));
    const meter = { planned: 3, capacity: 8 };
    let boxes = new Map<number, { x: number; w: number }>();
    let committed = 0;
    host = document.body.appendChild(document.createElement("div"));
    host.style.width = "900px";
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <PeopleBoard
          columns={[{ key: "s1", label: "Sprint 1" }]}
          teamColumn
          labels={labels}
          scroller={host}
          labelWidth={320}
          onLabelWidth={(w) => (committed = w)}
          onToggleRow={() => undefined}
          groups={[
            team("Team A"),
            {
              key: "Team A|dev",
              name: "Development",
              lanes: [
                {
                  key: "p1",
                  label: { name: "User 2" },
                  open: false,
                  cells: [{ col: 0, meter, items }],
                },
              ],
            },
          ]}
          overlay={(frame) => {
            boxes = new Map(frame.boxes);
            return null;
          }}
        />,
      ),
    );
    const left = (el: Element) => el.getBoundingClientRect().left;
    const card = host.querySelector("[data-flip='item|1']")!;
    const more = [...host.querySelectorAll("button")].find((b) => b.textContent === "+2 more")!;
    const board = host.firstElementChild!;
    const label = host.querySelector("[data-row-label]")!;
    const at = [left(card), left(more)];
    expect(left(card) - left(board)).toBe(boxes.get(1)!.x);
    // The words of "+N more" stay on one line.
    expect(more.getBoundingClientRect().height).toBeLessThan(30);

    const handle = host.querySelector<HTMLElement>('[role="separator"]')!;
    const send = (type: string, clientX: number) =>
      act(async () => {
        handle.dispatchEvent(
          new PointerEvent(type, { clientX, button: 0, pointerId: 1, bubbles: true }),
        );
      });
    // Inherited by every element: a change of it during the drag would restyle the whole board.
    const rootW = () =>
      host!
        .querySelector<HTMLElement>("[data-label-board]")!
        .style.getPropertyValue("--label-width");
    const settled = rootW();
    measureRenders(true);
    try {
      await send("pointerdown", 320);
      for (const x of [330, 345, 360]) await send("pointermove", x);
      expect(takeRenderCounts()).toEqual({});
      expect(rootW()).toBe(settled);
    } finally {
      measureRenders(false);
    }
    expect([left(card), left(more)]).toEqual(at.map((x) => x + 40));
    expect(left(card) - left(board)).toBe(boxes.get(1)!.x);
    expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(left(card));
    const during = left(card);
    await send("pointerup", 360);
    expect(parseFloat(rootW())).toBe(parseFloat(settled) + 40);
    expect(left(card)).toBe(during);
    expect(committed).toBe(360);
  });
});
