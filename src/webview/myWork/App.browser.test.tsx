import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { SCRUM } from "../../../design/data.ts";
import { SECTION_ORDER } from "../components/StatusSection/sections.ts";
import type { GroupModel, MyWorkViewModel } from "../protocol.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import { App } from "./App.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";

// The sidebar page in a real browser (004 T016, FR-014): folds, selection, keys, messages.

const groups: GroupModel[] = SCRUM.groups.map(({ cards, closed, ...header }) => ({
  key: `sprint:${header.title}`,
  header,
  sections: SECTION_ORDER.map((category) => ({
    category,
    cards: cards.filter((c) => c.state.category === category),
  })).filter((s) => s.cards.length),
  closed,
}));
const MODEL: MyWorkViewModel = { groups };

let root: Root | undefined;
let host: HTMLDivElement | undefined;

async function mount(h: Harness, model: MyWorkViewModel | undefined = MODEL) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>,
    ),
  );
  if (model) await act(async () => h.send({ type: "state", model }));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const rows = () => document.querySelectorAll('[role="treeitem"]').length;
const label = (el: Element | null) => el?.getAttribute("aria-label");

describe("sidebar page (004 T016)", () => {
  it("says it is ready, then draws the model it is sent", async () => {
    const h = installHarness();
    await mount(h);
    expect(h.posted[0]).toEqual({ type: "ready" });
    expect(document.querySelector('[role="tree"]')).not.toBeNull();
    expect(rows()).toBeGreaterThan(5);
  });

  it("folds a section on click and keeps drawing (VS Code's setState returns the state)", async () => {
    const h = installHarness();
    await mount(h);
    const before = rows();
    const header = document.querySelector<HTMLElement>(
      '[aria-label^="Not started"] [data-toggle]',
    )!;
    await act(async () => header.click());
    expect(rows()).toBeLessThan(before);
    expect(rows()).toBeGreaterThan(0);
    await act(async () => header.click());
    expect(rows()).toBe(before);
    expect(JSON.stringify(h.saved())).toContain("section:");
  });

  it("opens an item on click and marks it selected", async () => {
    const h = installHarness();
    await mount(h);
    const title = [...document.querySelectorAll("[data-id]")].find(
      (el) => el.getAttribute("data-id") === "28",
    )!;
    await act(async () => (title.querySelector("span") as HTMLElement).click());
    expect(h.posted).toContainEqual({ type: "open", id: 28 });
    expect(document.querySelector('[data-id="28"]')?.getAttribute("aria-selected")).toBe("true");
  });

  it("has one tab stop and moves with the arrow keys; Enter opens", async () => {
    const h = installHarness();
    await mount(h);
    expect(document.querySelectorAll('[role="treeitem"][tabindex="0"]')).toHaveLength(1);
    await userEvent.keyboard("{Tab}");
    expect(label(document.activeElement)).toBe("Sprint 2");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(label(document.activeElement)).toBe(
      "Product Backlog Item 24, [scrum] Pay with a saved card, Committed",
    );
    await userEvent.keyboard("{Enter}");
    expect(h.posted).toContainEqual({ type: "open", id: 24 });
    // ← folds the card's tasks first, then goes to its section, then folds the section.
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement?.getAttribute("aria-expanded")).toBe("false");
    await userEvent.keyboard("{ArrowLeft}");
    expect(label(document.activeElement)).toBe("In progress, 2");
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement?.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps folds across a reload of the webview", async () => {
    const h = installHarness();
    await mount(h);
    const before = rows();
    await act(async () =>
      document.querySelector<HTMLElement>('[aria-label="Sprint 2"] [data-toggle]')!.click(),
    );
    const folded = rows();
    expect(folded).toBeLessThan(before);
    await act(async () => root!.unmount());
    host!.remove();
    const again = installHarness("dark", h.saved());
    await mount(again);
    expect(rows()).toBe(folded);
  });

  it("a view state posts its command", async () => {
    const h = installHarness();
    await mount(h, {
      groups: [],
      viewState: {
        kind: "signIn",
        title: "Sign in to Azure DevOps",
        actions: [{ label: "Sign in", variant: "primary", command: "ado.signIn" }],
      },
    });
    await act(async () => document.querySelector<HTMLButtonElement>("section button")!.click());
    expect(h.posted).toContainEqual({ type: "command", command: "ado.signIn" });
  });

  it("a drawing error shows the error state, not an empty sidebar", async () => {
    const h = installHarness();
    await mount(h, { groups: [{ key: "x" } as unknown as GroupModel] });
    expect(document.body.textContent).toContain("The sidebar could not be drawn");
  });

  it("follows the theme: cards are lighter than the sidebar in dark, darker in light", async () => {
    // Any CSS colour (color-mix answers in oklab) through a canvas pixel: the sum of R, G and B.
    const lum = (c: string) => {
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
      return r + g + b;
    };
    for (const theme of ["dark", "light"] as const) {
      const h = installHarness(theme);
      await mount(h);
      const bg = getComputedStyle(document.body).backgroundColor;
      const card = getComputedStyle(document.querySelector("[data-id]")!).backgroundColor;
      if (theme === "dark") expect(lum(card)).toBeGreaterThan(lum(bg));
      else expect(lum(card)).toBeLessThan(lum(bg));
      await act(async () => root!.unmount());
      host!.remove();
      root = undefined;
    }
  });

  it("a #id chip of a listed item selects and flashes it; of an unlisted one opens it", async () => {
    const h = installHarness();
    await mount(h);
    const chip = (id: number) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent === `#${id}`)!;
    await act(async () => chip(28).click()); // #24 waits for #28, which is listed
    expect(document.querySelector('[data-id="28"]')?.hasAttribute("data-flash")).toBe(true);
    expect(document.querySelector('[data-id="28"]')?.getAttribute("aria-selected")).toBe("true");
    expect(h.posted).not.toContainEqual({ type: "open", id: 28 });
    await act(async () => chip(29).click()); // #28 has duplicate #29, not listed
    expect(h.posted).toContainEqual({ type: "open", id: 29 });
  });

  it("gives each work item row its right-click menu context, and the tree none (004 T014)", async () => {
    const h = installHarness();
    await mount(h);
    const ctx = (el: Element | null) =>
      JSON.parse(el?.getAttribute("data-vscode-context") ?? "null") as unknown;
    expect(ctx(document.querySelector('[data-id="24"]'))).toEqual({
      adoKind: "workItem",
      adoId: 24,
      preventDefaultContextMenuItems: true,
    });
    expect(ctx(document.querySelector('[data-id="25"]'))).toEqual({
      adoKind: "workItem",
      adoId: 25,
      preventDefaultContextMenuItems: true,
    });
    expect(ctx(document.querySelector('[role="tree"]')!.parentElement)).toEqual({
      adoKind: "none",
      adoId: 0,
      preventDefaultContextMenuItems: true,
    });
  });
});
