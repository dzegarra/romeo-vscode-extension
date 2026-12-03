import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { gridVars } from "../TimelineAxis/grid.ts";
import { PersonSection } from "./PersonSection.tsx";

// tokens.css reads the VS Code theme at :root; give it a dark one.
document.documentElement.style.setProperty("--vscode-sideBar-background", "#181818");
document.documentElement.style.setProperty("--vscode-foreground", "#cccccc");

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = host = undefined;
});

const person = {
  id: "p1",
  name: "Iris Mendel",
  you: false,
  folded: false,
  summary: "1 open",
  loading: false,
};

async function draw(bandRuns?: readonly (readonly [number, number])[], teams?: string[]) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <div style={gridVars(40, 10)}>
        <PersonSection
          person={teams ? { ...person, teams } : person}
          off={[{ from: 2, to: 3, days: 1, title: "Iris Mendel · off Th 5" }]}
          {...(bandRuns ? { bandRuns } : {})}
        />
      </div>,
    ),
  );
  return host;
}

describe("PersonSection band", () => {
  it("draws the band runs in the header lane, under the stripes and the summary", async () => {
    const h = await draw([
      [5, 7],
      [8, 9],
    ]);
    const lane = h.querySelector<HTMLElement>("[data-day-band]")!.parentElement!;
    const spans = [...lane.querySelectorAll<HTMLElement>("[data-day-band]")];
    expect(spans.map((e) => Math.round(e.getBoundingClientRect().width))).toEqual([80, 40]);
    expect(getComputedStyle(spans[0]!).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    // The band is the first child: the stripes and the summary come after it, so they paint over.
    expect(lane.firstElementChild).toBe(spans[0]);
    expect(lane.children.length).toBeGreaterThan(spans.length);
    expect(h.querySelector("[title='Iris Mendel · off Th 5']")).not.toBeNull();
  });

  it("draws no band without runs, and the header stays opaque", async () => {
    const h = await draw();
    expect(h.querySelector("[data-day-band]")).toBeNull();
    const head = h.querySelector<HTMLElement>("[role=button]")!;
    expect(getComputedStyle(head).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(getComputedStyle(head).position).toBe("sticky");
    expect(getComputedStyle(head).zIndex).toBe("11");
  });
});

describe("PersonSection teams", () => {
  it("shows the team names comma-joined after the summary, with the full list as title", async () => {
    const h = await draw(undefined, ["Platform", "Growth"]);
    const el = h.querySelector<HTMLElement>("[data-teams]")!;
    expect(el.textContent).toBe("Platform, Growth");
    expect(el.title).toBe("Platform, Growth");
    expect(getComputedStyle(el).whiteSpace).toBe("nowrap");
    expect(getComputedStyle(el).textOverflow).toBe("ellipsis");
    const sum = h.querySelector<HTMLElement>("[title='1 open']")!;
    expect(sum.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("draws nothing without teams", async () => {
    const h = await draw();
    expect(h.querySelector("[data-teams]")).toBeNull();
  });
});
