import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { T } from "../../../../design/data.ts";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { PeopleBoard, type PeopleBoardLabels, type PeopleBoardProps } from "./PeopleBoard.tsx";

const labels: PeopleBoardLabels = {
  more: (n, over) => `+${String(n)} more${over ? ` · ${over} over` : ""}`,
  moreTip: "tip",
  showMore: "Show more",
  showLess: "Show less",
  foldAll: "Fold all",
  loading: "Loading",
};
const card = (id: number): PlanItemModel => ({
  level: "requirement",
  id,
  title: `Title ${String(id)}`,
  type: T.Pbi,
  category: "InProgress",
  hue: "var(--team-0)",
  tone: "committed",
  badges: [],
  effort: "3d",
});
const board = (open: boolean, capacity = 8, extra: Partial<PeopleBoardProps> = {}): string =>
  renderToStaticMarkup(
    <PeopleBoard
      columns={[{ key: "a", label: "Sprint 1" }]}
      labels={labels}
      groups={[
        {
          key: "g",
          name: "GROUP",
          lanes: [
            {
              key: "p",
              open,
              label: { name: "User 2" },
              cells: [
                {
                  col: 0,
                  meter: { planned: 9, capacity },
                  items: [card(1), card(2), card(3), card(4)],
                },
              ],
            },
          ],
        },
      ]}
      {...extra}
    />,
  );

describe("PeopleBoard", () => {
  it("shows two cards and +N more with the days over when the row is closed", () => {
    const out = board(false, 8, { onToggleRow: () => undefined });
    expect(out).toContain("Title 1");
    expect(out).toContain("Title 2");
    expect(out).not.toContain("Title 3");
    expect(out).toContain("+2 more · 1d over");
    expect(out).toContain("Show more");
    expect(out).not.toContain("Fold all");
  });

  it("shows every card, Show less and Fold all when the row is open", () => {
    const out = board(true, 8, { onFoldAll: () => undefined, onToggleRow: () => undefined });
    expect(out).toContain("Title 4");
    expect(out).not.toContain("more");
    expect(out).toContain("Show less");
    expect(out).toContain("Fold all");
  });

  it("the corner icon unfolds while a row hides cards, folds when none does and some is open, else is off", () => {
    const some = { onFoldAll: () => undefined, onToggleRow: () => undefined };
    expect(board(false, 8, some)).toContain('aria-label="Unfold all"');
    const open = board(true, 8, some);
    expect(open).toContain('aria-label="Fold all"');
    expect(open).not.toContain("Unfold all");
    const few = renderToStaticMarkup(
      <PeopleBoard
        columns={[{ key: "a", label: "Sprint 1" }]}
        labels={labels}
        groups={[
          {
            key: "g",
            name: "GROUP",
            lanes: [
              {
                key: "p",
                open: false,
                label: { name: "A" },
                cells: [{ col: 0, items: [card(1)] }],
              },
            ],
          },
        ]}
        {...some}
      />,
    );
    expect(few).not.toContain("Fold all");
  });

  it("draws a skeleton while loading and a note for an empty release or no mode", () => {
    expect(board(false, 8, { loading: true })).toContain("Loading");
    const out = board(false, 8, { note: { kind: "noMode", title: "Capacity is off" } });
    expect(out).toContain("Capacity is off");
    expect(out).not.toContain("GROUP");
  });

  it("gives the overlay the size of the board and the box of each card", () => {
    let seen = 0;
    board(false, 8, {
      overlay: ({ boxes, width }) => {
        seen = boxes.size + width;
        return null;
      },
    });
    expect(seen).toBe(2 + 312 + 160);
  });

  it("counts every x from the label width and draws a resizer only when it can be resized", () => {
    let seen = 0;
    const overlay: PeopleBoardProps["overlay"] = ({ width }) => {
      seen = width;
      return null;
    };
    board(false, 8, { overlay, labelWidth: 350 });
    expect(seen).toBe(350 + 160);
    const axisRows = [{ key: "a", teams: [], columns: [{ key: "a", label: "Sprint 1" }] }];
    const fixed = board(false, 8, { axisRows, labelWidth: 350 });
    expect(fixed).toContain("--label-width:350px");
    // Never under the pinned minimum (By team's two columns, 312 px).
    expect(board(false, 8, { axisRows, labelWidth: 250 })).toContain("--label-width:312px");
    expect(fixed).not.toContain('role="separator"');
    const resizable = board(false, 8, {
      axisRows,
      labelWidth: 5000,
      onLabelWidth: () => undefined,
    });
    expect(resizable).toContain('role="separator"');
    // Clamped to 60% of the panel (a 1000 px window when rendered on the server).
    expect(resizable).toContain("--label-width:600px");
  });

  it("keeps the caret of a person's header row at the right of the label", () => {
    const person = {
      key: "p|1",
      section: true,
      name: "A very long name",
      fold: "1",
      lanes: [],
    };
    const out = renderToStaticMarkup(
      <PeopleBoard columns={[{ key: "a", label: "S" }]} labels={labels} groups={[person]} />,
    );
    expect(out.indexOf("A very long name")).toBeLessThan(out.indexOf("▾"));
  });
});
