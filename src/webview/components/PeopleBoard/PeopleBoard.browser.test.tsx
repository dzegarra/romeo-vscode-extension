import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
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
  foldAll: "Fold all",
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
