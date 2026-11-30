import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import { blankMenuContext } from "../../core/menu/target.ts";
import "./page.css";
import { SCRUM, SCRUM_PRS, TRACKS, withTrack } from "../../../design/data.ts";
import { SECTION_ORDER } from "../components/StatusSection/sections.ts";
import type {
  CardModel,
  GroupModel,
  NeedsYouEntryModel,
  PullRequestCardModel,
  SidebarViewModel,
} from "../protocol.ts";
import {
  BROKEN,
  PHOTO_A,
  PHOTO_B,
  boxes,
  lettersOf,
  photoDrawn,
  photoGone,
  photoOf,
  rects,
  scroller,
  sendAvatars,
  wantedCount,
  wantedKeys,
} from "../testing/avatars.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import {
  SHARED_FLAGS,
  contextMenuOn,
  contextOf as sharedContextOf,
  sharedContext,
} from "../testing/menuContract.ts";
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
const sidebar = (
  groups: GroupModel[],
  extra: Partial<SidebarViewModel> = {},
): SidebarViewModel => ({
  tabs: { work: { highlight: false, label: "Work" } },
  work: { groups, hiddenByFilters: 0 },
  ...extra,
});
const MODEL: SidebarViewModel = sidebar(groups);

let root: Root | undefined;
let host: HTMLDivElement | undefined;

async function mount(h: Harness, model: SidebarViewModel | undefined = MODEL) {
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

  it("selects an item on click and does not open it", async () => {
    const h = installHarness();
    await mount(h);
    const title = [...document.querySelectorAll("[data-id]")].find(
      (el) => el.getAttribute("data-id") === "28",
    )!;
    await act(async () => (title.querySelector("span") as HTMLElement).click());
    expect(h.posted).not.toContainEqual({ type: "open", id: 28 });
    expect(document.querySelector('[data-id="28"]')?.getAttribute("aria-selected")).toBe("true");
  });

  it("has one tab stop and moves with the arrow keys; Enter opens", async () => {
    const h = installHarness();
    await mount(h);
    expect(document.querySelectorAll('[role="treeitem"][tabindex="0"]')).toHaveLength(1);
    expect(document.querySelectorAll('[role="tab"][tabindex="0"]')).toHaveLength(1);
    // The tab bar, then the toolbar (search, density), then the tree (010).
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement?.getAttribute("role")).toBe("tab");
    await userEvent.keyboard("{Tab}");
    expect(label(document.activeElement)).toBe("Search work items by id, title or branch");
    await userEvent.keyboard("{Tab}");
    expect(label(document.activeElement)).toBe("Compact cards");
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
    await mount(
      h,
      sidebar([], {
        viewState: {
          kind: "signIn",
          title: "Sign in to Azure DevOps",
          actions: [{ label: "Sign in", variant: "primary", command: "romeo-azdo.signIn" }],
        },
      }),
    );
    await act(async () => document.querySelector<HTMLButtonElement>("section button")!.click());
    expect(h.posted).toContainEqual({ type: "command", command: "romeo-azdo.signIn" });
  });

  it("a drawing error shows the error state, not an empty sidebar", async () => {
    const h = installHarness();
    await mount(h, sidebar([{ key: "x" } as unknown as GroupModel]));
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
    // Every key is always written (017 FR-001): a row never inherits what its card says.
    const same = Object.keys(blankMenuContext()).sort();
    for (const id of [24, 25]) {
      const c = ctx(document.querySelector(`[data-id="${id}"]`)) as Record<string, unknown>;
      expect(Object.keys(c).sort()).toEqual(same);
      expect(c).toMatchObject({
        adoKind: "workItem",
        adoId: id,
        adoKey: "",
        adoPrOpen: false,
        adoSameProject: false,
        preventDefaultContextMenuItems: true,
      });
    }
    expect(ctx(document.querySelector('[role="tree"]')!.parentElement)).toEqual(blankMenuContext());
  });

  it("the item's context is the shared one; a context menu posts nothing (017 SC-001, SC-004)", async () => {
    const h = installHarness();
    await mount(h);
    await act(async () => h.send({ type: "menuFlags", flags: { "workItem:24": SHARED_FLAGS } }));
    const card = document.querySelector<HTMLElement>('[data-id="24"]')!;
    expect(sharedContextOf(card)).toEqual(sharedContext(24, card.dataset["typeName"] ?? ""));
    const task = document.querySelector<HTMLElement>('[data-id="25"]')!;
    expect(sharedContextOf(task)).toMatchObject({ adoSameProject: false, adoCanAddTask: false });
    h.posted.length = 0;
    contextMenuOn(card);
    contextMenuOn(task);
    expect(h.posted).toEqual([]);
  });

  it("writes the level, the type and the host's flags on a card, and a task row keeps its own (017 T011)", async () => {
    const h = installHarness();
    const withLevels = (c: CardModel): CardModel =>
      c.id === 24
        ? {
            ...c,
            menuLevel: "requirement",
            tasks: c.tasks?.map((t) => ({ ...t, menuLevel: "task" as const })),
          }
        : c;
    await mount(
      h,
      sidebar(
        groups.map((g) => ({
          ...g,
          sections: g.sections.map((sec) => ({ ...sec, cards: sec.cards.map(withLevels) })),
          closed: g.closed.map(withLevels),
        })),
      ),
    );
    await act(async () =>
      h.send({
        type: "menuFlags",
        flags: { "workItem:24": { sameProject: true, canAddTask: true } },
      }),
    );
    const ctx = (id: number) =>
      JSON.parse(
        document.querySelector(`[data-id="${id}"]`)?.getAttribute("data-vscode-context") ?? "null",
      ) as Record<string, unknown>;
    const card = ctx(24);
    expect(card).toMatchObject({
      adoKind: "workItem",
      adoId: 24,
      adoLevel: "requirement",
      adoTypeName: expect.any(String),
      adoSameProject: true,
      adoCanAddTask: true,
    });
    expect(card["adoTypeName"]).not.toBe("");
    // The task row inside the card is its own target: nothing of the card leaks into it.
    const task = ctx(25);
    expect(task).toMatchObject({
      adoKind: "workItem",
      adoId: 25,
      adoLevel: "task",
      adoSameProject: false,
      adoCanAddTask: false,
    });
    expect(Object.keys(task).sort()).toEqual(Object.keys(card).sort());
  });
});

// ---- 010 story 1: the strip and the tabs (T022) --------------------------------------------

const STRIP = {
  name: "Sprint 2",
  days: ["past", "past", "today", "left", "left"] as ("past" | "today" | "left")[],
  daysLeft: 3,
  lastDay: false,
  urgent: false,
  teams: ["My Scrum project Team"],
  otherDates: 0,
  tooltip: ["My Scrum project Team · Sprint 2 · 2–13 Nov"],
};
/** The three tabs as slice B will send them; their contents are not drawn yet. */
const THREE_TABS = sidebar(groups, {
  strip: STRIP,
  tabs: {
    now: { count: 3, highlight: true, label: "Now, 3 need you" },
    work: { count: 9, highlight: false, label: "Work, 9 items" },
    prs: {
      count: 3,
      reviews: 2,
      mine: 1,
      highlight: true,
      label: "PRs, 2 to review, 1 of yours",
    },
  },
});
const tabNames = () =>
  [...document.querySelectorAll('[role="tab"]')].map((t) => t.getAttribute("aria-label"));
const selectedTab = () =>
  document.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute("aria-label");

describe("sidebar tabs and strip (010 T022, story 1)", () => {
  it("slice A: the Work tab alone, named in words, with its panel", async () => {
    const h = installHarness();
    await mount(
      h,
      sidebar(groups, {
        strip: STRIP,
        tabs: { work: { count: 9, highlight: false, label: "Work, 9 items" } },
      }),
    );
    expect(document.querySelector('[role="tablist"]')).not.toBeNull();
    expect(tabNames()).toEqual(["Work, 9 items"]);
    const panel = document.querySelector('[role="tabpanel"]')!;
    const tab = document.querySelector('[role="tab"]')!;
    expect(panel.getAttribute("aria-labelledby")).toBe(tab.id);
    expect(tab.getAttribute("aria-controls")).toBe(panel.id);
    expect(
      document.querySelector('[role="group"][aria-label="Sprint 2, 3 days left"]'),
    ).not.toBeNull();
  });

  it("three tabs: Now first on first open (FR-001); ←/→ wrap, Home/End, automatic activation", async () => {
    const h = installHarness();
    await mount(h, THREE_TABS);
    expect(tabNames()).toEqual([
      "Now, 3 need you",
      "Work, 9 items",
      "PRs, 2 to review, 1 of yours",
    ]);
    expect(selectedTab()).toBe("Now, 3 need you");
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Now, 3 need you");
    await userEvent.keyboard("{ArrowRight}");
    expect(selectedTab()).toBe("Work, 9 items");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Work, 9 items");
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(selectedTab()).toBe("Now, 3 need you");
    await userEvent.keyboard("{ArrowLeft}");
    expect(selectedTab()).toBe("PRs, 2 to review, 1 of yours");
    await userEvent.keyboard("{Home}");
    expect(selectedTab()).toBe("Now, 3 need you");
    await userEvent.keyboard("{End}");
    expect(selectedTab()).toBe("PRs, 2 to review, 1 of yours");
    expect(document.querySelectorAll('[role="tab"][tabindex="0"]')).toHaveLength(1);
  });

  it("draws only the selected tab: the Work list is not on the page under Now", async () => {
    const h = installHarness();
    await mount(h, THREE_TABS);
    expect(document.querySelector('[role="tree"]')).toBeNull();
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.click());
    expect(document.querySelector('[role="tree"]')).not.toBeNull();
  });

  it("the selected tab survives a re-mount from the saved state", async () => {
    const h = installHarness();
    await mount(h, THREE_TABS);
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[2]!.click());
    await act(async () => root!.unmount());
    host!.remove();
    const again = installHarness("dark", h.saved());
    await mount(again, THREE_TABS);
    expect(selectedTab()).toBe("PRs, 2 to review, 1 of yours");
  });

  it("slice A: a saved Now or PRs falls back to Work", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    await mount(h);
    expect(selectedTab()).toBe("Work");
    expect(document.querySelector('[role="tree"]')).not.toBeNull();
  });

  it("reveal switches to Work, unfolds the way to the card, selects and flashes it (research R8)", async () => {
    const h = installHarness();
    await mount(h, THREE_TABS);
    // Fold Sprint 2 while on Work, then go back to Now.
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.click());
    await act(async () =>
      document.querySelector<HTMLElement>('[aria-label="Sprint 2"] [data-toggle]')!.click(),
    );
    expect(document.querySelector('[data-id="28"]')).toBeNull();
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[0]!.click());
    await act(async () => h.send({ type: "reveal", id: 28 }));
    expect(selectedTab()).toBe("Work, 9 items");
    const card = document.querySelector('[data-id="28"]');
    expect(card?.hasAttribute("data-flash")).toBe(true);
    expect(card?.getAttribute("aria-selected")).toBe("true");
  });

  it("a reveal of a task row unfolds its card", async () => {
    const h = installHarness();
    await mount(h, sidebar(groups, { strip: STRIP }));
    await act(async () => h.send({ type: "reveal", id: 25 }));
    expect(document.querySelector('[data-id="25"]')?.hasAttribute("data-flash")).toBe(true);
  });

  it("a re-posted identical model does not redraw the panel (no animation)", async () => {
    const h = installHarness();
    await mount(h, THREE_TABS);
    const panel = document.querySelector('[role="tabpanel"]');
    await act(async () => h.send({ type: "state", model: structuredClone(THREE_TABS) }));
    expect(document.querySelector('[role="tabpanel"]')).toBe(panel);
  });

  it("with motion skipped (as with reduced motion), a tab switch lands within a few frames", async () => {
    const h = installHarness();
    await mount(h, THREE_TABS);
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.click());
    // AnimatePresence "wait" lets the old panel leave first: one frame when motion is skipped.
    await vi.waitFor(
      () => {
        const panels = document.querySelectorAll<HTMLElement>('[role="tabpanel"]');
        expect(panels).toHaveLength(1);
        expect(getComputedStyle(panels[0]!).opacity).toBe("1");
        expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(
          getComputedStyle(panels[0]!).transform,
        );
      },
      { timeout: 200, interval: 10 },
    );
  });

  it.each([260, 340])("no horizontal scroll at %i px", async (px) => {
    const h = installHarness();
    await mount(h, {
      ...THREE_TABS,
      strip: {
        ...STRIP,
        teams: ["My Scrum project Team", "Team B", "Platform and Tooling"],
      },
    });
    host!.style.width = `${px}px`;
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.click());
    const view = host!.firstElementChild as HTMLElement;
    expect(view.scrollWidth).toBeLessThanOrEqual(view.clientWidth);
    for (const el of [
      document.querySelector('[role="tablist"]')!,
      document.querySelector('[role="group"]')!,
    ])
      expect(el.scrollWidth, el.getAttribute("role") ?? "").toBeLessThanOrEqual(el.clientWidth);
  });

  it.each(["dark", "light", "hc-dark", "hc-light"] as const)(
    "%s: the selected tab is marked by more than its colour, and its mark is visible",
    async (theme) => {
      const h = installHarness(theme);
      await mount(h, THREE_TABS);
      const selected = document.querySelector('[role="tab"][aria-selected="true"]')!;
      const other = document.querySelector('[role="tab"][aria-selected="false"]')!;
      const mark = getComputedStyle(selected, "::after");
      expect(mark.content).not.toBe("none");
      expect(mark.backgroundColor).not.toBe(getComputedStyle(document.body).backgroundColor);
      expect(getComputedStyle(other, "::after").content).toBe("none");
      expect(getComputedStyle(selected).fontWeight).not.toBe(getComputedStyle(other).fontWeight);
    },
  );
});

// ---- 010 story 4: search, filters, density (T032) ------------------------------------------

const FILTERS = {
  filters: {
    hiddenTypes: [],
    hiddenCategories: ["Proposed" as const],
    hiddenPrStatuses: [],
  },
  groups: {
    type: [
      {
        value: "Product Backlog Item",
        label: "Product Backlog Item",
        hidden: false,
        color: "#0098C7",
      },
      { value: "Bug", label: "Bug", hidden: false, color: "#CC293D" },
    ],
    category: [
      { value: "InProgress", label: "In progress", hidden: false },
      { value: "Proposed", label: "Not started", hidden: true },
      { value: "Completed", label: "Completed", hidden: false },
    ],
  },
  hiddenInUse: 1,
};
const FILTERED = sidebar(groups, {
  work: {
    groups,
    filters: FILTERS,
    hiddenByFilters: 3,
    searchHints: ["#24", "[scrum] Pay with a saved card"],
  },
});
const funnel = () => document.querySelector<HTMLButtonElement>('button[aria-label^="Filters"]')!;
const chip = (name: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label^="${name},"]`)!;
const search = () =>
  document.querySelector<HTMLInputElement>(
    'input[aria-label="Search work items by id, title or branch"]',
  )!;
const posted = (h: Harness, type: string) =>
  h.posted.filter((m) => (m as { type: string }).type === type);

describe("Work tab toolbar (010 T032, story 4)", () => {
  it("the search posts its text once typing pauses (150 ms), and shows the hints while empty", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    expect(document.querySelector('[aria-hidden="true"] > span')?.textContent).toBe("#24");
    await userEvent.click(search());
    await userEvent.keyboard("store");
    expect(posted(h, "setSearch")).toEqual([]);
    await vi.waitFor(
      () => expect(posted(h, "setSearch")).toEqual([{ type: "setSearch", text: "store" }]),
      {
        timeout: 500,
      },
    );
    expect(search().parentElement?.textContent).not.toContain("#24");
  });

  it("the host's narrower list is drawn; a search that leaves nothing says so", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    await userEvent.click(search());
    await userEvent.keyboard("zzz");
    await act(async () =>
      h.send({
        type: "state",
        model: sidebar([], { work: { ...FILTERED.work, groups: [] } }),
      }),
    );
    expect(rows()).toBe(0);
    expect(document.querySelector('[role="status"]')?.textContent).toBe("No card matches “zzz”.");
  });

  it("the funnel names how many values are hidden, and opens the panel", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    expect(funnel().getAttribute("aria-label")).toBe("Filters, 1 value hidden");
    expect(funnel().getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(funnel());
    expect(funnel().getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(funnel().getAttribute("aria-controls")!)).not.toBeNull();
  });

  it("chips are keyboard operable and announce shown or hidden; a toggle posts the new filters", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    await userEvent.click(funnel());
    expect(chip("Not started").getAttribute("aria-label")).toBe("Not started, hidden");
    expect(chip("Not started").getAttribute("aria-pressed")).toBe("false");
    expect(chip("Bug").getAttribute("aria-label")).toBe("Bug, shown");
    chip("Bug").focus();
    await userEvent.keyboard("{Enter}");
    expect(posted(h, "setFilters").at(-1)).toEqual({
      type: "setFilters",
      filters: {
        hiddenTypes: ["Bug"],
        hiddenCategories: ["Proposed"],
        hiddenPrStatuses: [],
      },
    });
    chip("Not started").focus();
    await userEvent.keyboard(" ");
    expect(posted(h, "setFilters").at(-1)).toEqual({
      type: "setFilters",
      filters: { hiddenTypes: [], hiddenCategories: [], hiddenPrStatuses: [] },
    });
  });

  it("Reset to default keeps the search; Show all clears it", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    await userEvent.click(search());
    await userEvent.keyboard("store");
    await userEvent.click(funnel());
    const button = (text: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
    await userEvent.click(button("Reset to default"));
    expect(posted(h, "resetFilters").at(-1)).toEqual({
      type: "resetFilters",
      clearSearch: false,
    });
    expect(search().value).toBe("store");
    await userEvent.click(button("Show all"));
    expect(posted(h, "resetFilters").at(-1)).toEqual({
      type: "resetFilters",
      clearSearch: true,
    });
    expect(search().value).toBe("");
  });

  it('"N hidden by filters" matches the model and opens the panel', async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    const note = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "3 hidden by filters",
    )!;
    expect(note).toBeDefined();
    await userEvent.click(note);
    expect(funnel().getAttribute("aria-expanded")).toBe("true");
  });

  it("Compact: cards draw compact; a click unfolds one; a click on its title line folds it back", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    await userEvent.click(
      document.querySelector<HTMLButtonElement>('button[aria-label="Compact cards"]')!,
    );
    const card24 = () => document.querySelector<HTMLElement>('[data-id="24"]')!;
    expect(card24().dataset["density"]).toBe("compact");
    expect(h.posted).not.toContainEqual({ type: "open", id: 24 });
    await act(async () =>
      card24().querySelector<HTMLElement>("[data-card-head] span:last-child")!.click(),
    );
    expect(card24().dataset["density"]).toBe("normal");
    expect(h.posted).not.toContainEqual({ type: "open", id: 24 });
    await act(async () => card24().querySelector<HTMLElement>("[data-card-head]")!.click());
    expect(card24().dataset["density"]).toBe("compact");
  });

  it("Compact: Enter or Space unfolds a card, Space folds it back, Enter on an unfolded card opens it", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    await userEvent.click(
      document.querySelector<HTMLButtonElement>('button[aria-label="Compact cards"]')!,
    );
    const card24 = () => document.querySelector<HTMLElement>('[data-id="24"]')!;
    card24().focus();
    await userEvent.keyboard("{Enter}");
    expect(card24().dataset["density"]).toBe("normal");
    expect(h.posted).not.toContainEqual({ type: "open", id: 24 });
    await userEvent.keyboard(" ");
    expect(card24().dataset["density"]).toBe("compact");
    await userEvent.keyboard(" ");
    expect(card24().dataset["density"]).toBe("normal");
    await userEvent.keyboard("{Enter}");
    expect(h.posted).toContainEqual({ type: "open", id: 24 });
  });

  it("density, unfolded cards, the open panel and the search survive a re-mount", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    await userEvent.click(
      document.querySelector<HTMLButtonElement>('button[aria-label="Compact cards"]')!,
    );
    await act(async () =>
      document.querySelector<HTMLElement>('[data-id="24"] [data-card-head]')!.click(),
    );
    await userEvent.click(funnel());
    await userEvent.click(search());
    await userEvent.keyboard("pay");
    await act(async () => root!.unmount());
    host!.remove();
    const again = installHarness("dark", h.saved());
    await mount(again, FILTERED);
    expect(document.querySelector<HTMLElement>('[data-id="24"]')!.dataset["density"]).toBe(
      "normal",
    );
    expect(document.querySelector<HTMLElement>('[data-id="28"]')!.dataset["density"]).toBe(
      "compact",
    );
    expect(funnel().getAttribute("aria-expanded")).toBe("true");
    expect(search().value).toBe("pay");
    // The host lost the search with the reload: the page gives it back.
    expect(posted(again, "setSearch")).toContainEqual({
      type: "setSearch",
      text: "pay",
    });
  });

  it("switching the density forgets the unfolded cards", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    const toggleDensity = () =>
      userEvent.click(
        document.querySelector<HTMLButtonElement>('button[aria-label="Compact cards"]')!,
      );
    await toggleDensity();
    await act(async () =>
      document.querySelector<HTMLElement>('[data-id="24"] [data-card-head]')!.click(),
    );
    await toggleDensity();
    await toggleDensity();
    expect(document.querySelector<HTMLElement>('[data-id="24"]')!.dataset["density"]).toBe(
      "compact",
    );
  });

  it.each([260, 340])("the toolbar and the open panel fit at %i px", async (px) => {
    const h = installHarness();
    await mount(h, FILTERED);
    host!.style.width = `${px}px`;
    await userEvent.click(funnel());
    const toolbar = document.querySelector<HTMLElement>(".work-toolbar")!;
    const edge = toolbar.getBoundingClientRect().right;
    const out = [...toolbar.querySelectorAll<HTMLElement>("*")]
      .filter((el) => el.getBoundingClientRect().right > edge + 0.5)
      .map((el) => `${el.tagName}.${el.className} ${el.getBoundingClientRect().right - edge}`);
    expect(out).toEqual([]);
    expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
    const view = host!.firstElementChild as HTMLElement;
    expect(view.scrollWidth).toBeLessThanOrEqual(view.clientWidth);
  });
});

// ---- 010 story 2: the Now and PRs tabs (T051) ------------------------------------------------

const prModel = (c: (typeof SCRUM_PRS.mine)[number]): PullRequestCardModel => ({
  ...c,
  statusId: c.tone,
  workItemIds: c.workItemIds ?? [],
});
const [REQ, OPT] = SCRUM_PRS.reviews.map(prModel) as [PullRequestCardModel, PullRequestCardModel];
const [CHANGES, CI_FAILED, , , READY] = SCRUM_PRS.mine.map(prModel) as PullRequestCardModel[];
const entry = (
  verb: NeedsYouEntryModel["verb"],
  card: PullRequestCardModel,
): NeedsYouEntryModel => ({
  verb,
  key: `pr:${card.key}`,
  reason: card.statusLabel,
  subject: { kind: "pr", card },
});
const QUEUE: NeedsYouEntryModel[] = [
  entry("review", REQ),
  entry("review", OPT),
  entry("unblock", CHANGES!),
  entry("unblock", CI_FAILED!),
  entry("ship", READY!),
  {
    verb: "clean",
    key: "branches",
    reason: "",
    subject: { kind: "branches", count: 2 },
  },
];
const SLICE_B = (now: Partial<NonNullable<SidebarViewModel["now"]>> = {}): SidebarViewModel =>
  sidebar(groups, {
    tabs: {
      now: { count: 5, highlight: true, label: "Now, 5 need you" },
      work: { count: 9, highlight: false, label: "Work, 9 items" },
      prs: {
        count: 9,
        reviews: 2,
        mine: 7,
        highlight: true,
        label: "PRs, 2 to review, 7 of yours",
      },
    },
    now: { queue: QUEUE, missing: [], workingOn: [], ...now },
    prs: {
      reviews: { title: "Waiting for your review", cards: [REQ, OPT] },
      mine: { title: "My pull requests", cards: SCRUM_PRS.mine.map(prModel) },
    },
  });
const queueCards = () => document.querySelectorAll('[role="tree"] [data-density]');

describe("Now and PRs tabs (010 T051, story 2)", () => {
  it("Now: the queue's cards match the count without clean, under their verbs, all compact", async () => {
    const h = installHarness();
    await mount(h, SLICE_B());
    expect(selectedTab()).toBe("Now, 5 need you");
    expect(queueCards()).toHaveLength(5);
    expect(
      [...document.querySelectorAll("[data-verb]")].map((g) => g.getAttribute("data-verb")),
    ).toEqual(["review", "unblock", "ship", "clean"]);
    expect([...queueCards()].every((c) => c.getAttribute("data-density") === "compact")).toBe(true);
    expect(document.querySelector('[data-verb="clean"]')!.getAttribute("aria-label")).toBe(
      "Clean up, 2 branches can go",
    );
  });

  it("Now: a click unfolds a card, Enter on it opens the pull request; the clean row opens the clean-up", async () => {
    const h = installHarness();
    await mount(h, SLICE_B());
    const card = () => document.querySelector<HTMLElement>(`[data-pr-key="${REQ.key}"]`)!;
    await act(async () => card().click());
    expect(card().dataset["density"]).toBe("normal");
    card().focus();
    await userEvent.keyboard("{Enter}");
    expect(h.posted).toContainEqual({ type: "openPullRequest", key: REQ.key });
    await act(async () =>
      document.querySelector<HTMLElement>('[data-verb="clean"] [data-toggle]')!.click(),
    );
    expect(h.posted).toContainEqual({ type: "openCleanup" });
  });

  it("Now: a failed source shows its message instead of the empty state", async () => {
    const h = installHarness();
    await mount(h, SLICE_B({ queue: [], missing: ["reviews"] }));
    expect(document.body.textContent).toContain("Couldn't load reviews");
    expect(document.body.textContent).not.toContain("Nothing needs you right now");
    await act(async () => root!.unmount());
    host!.remove();
    await mount(installHarness(), SLICE_B({ queue: [] }));
    expect(document.body.textContent).toContain("Nothing needs you right now");
  });

  it("Now: while loading, no empty state", async () => {
    await mount(installHarness(), SLICE_B({ queue: [], loading: true }));
    expect(document.body.textContent).toContain("Loading pull requests and reviews");
    expect(document.body.textContent).not.toContain("Nothing needs you right now");
  });

  it("each card is on the page once: only the selected tab is drawn (FR-001)", async () => {
    const h = installHarness();
    await mount(h, SLICE_B());
    expect(document.querySelectorAll(`[data-pr-key="${REQ.key}"]`)).toHaveLength(1);
    expect(document.querySelector("[data-id]")).toBeNull();
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[2]!.click());
    expect(document.querySelectorAll(`[data-pr-key="${REQ.key}"]`)).toHaveLength(1);
    expect(document.querySelector("[data-verb]")).toBeNull();
  });

  it("PRs: two titled sections with their counts, reviews first", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    await mount(h, SLICE_B());
    const sections = [...document.querySelectorAll(".prs-section")].map(label);
    expect(sections).toEqual(["Waiting for your review, 2", "My pull requests, 7"]);
  });

  describe("Reviewed recently (009 story 3, T014)", () => {
    const VOTED = {
      ...prModel(SCRUM_PRS.reviews[1]!),
      key: "r9/39",
      id: 39,
      statusLabel: "Completed",
      tone: "done" as const,
      completed: true,
      vote: { label: "You approved", kind: "approve" as const },
    };
    const OPEN = {
      ...prModel(SCRUM_PRS.reviews[1]!),
      key: "r9/41",
      id: 41,
      vote: { label: "You are waiting for the author", kind: "wait" as const },
    };
    const withReviewed = (): SidebarViewModel => {
      const model = SLICE_B();
      return {
        ...model,
        prs: {
          ...model.prs!,
          reviewed: { title: "Reviewed recently", cards: [OPEN, VOTED] },
        },
      };
    };

    it("is the last section, folded: its title and count, no cards", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, withReviewed());
      const sections = [...document.querySelectorAll(".prs-section")];
      expect(sections.map(label).at(-1)).toBe("Reviewed recently, 2");
      expect(sections.at(-1)!.getAttribute("aria-expanded")).toBe("false");
      expect(document.querySelector('[data-pr-key="r9/39"]')).toBeNull();
    });

    it("a click opens it with my vote on each card, and a second click folds it again", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, withReviewed());
      const head = () =>
        document.querySelector<HTMLElement>(".prs-section:last-child [data-toggle]")!;
      await act(async () => head().click());
      expect(document.querySelector(".prs-section:last-child")!.getAttribute("aria-expanded")).toBe(
        "true",
      );
      expect(document.querySelector('[data-pr-key="r9/39"]')!.textContent).toContain(
        "You approved",
      );
      expect(document.querySelector('[data-pr-key="r9/41"]')!.textContent).toContain(
        "You are waiting for the author",
      );
      await act(async () => head().click());
      expect(document.querySelector('[data-pr-key="r9/39"]')).toBeNull();
    });

    it("Enter on the section row folds and unfolds it from the keyboard", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, withReviewed());
      const row = document.querySelector<HTMLElement>(".prs-section:last-child")!;
      row.focus();
      await userEvent.keyboard("{Enter}");
      expect(row.getAttribute("aria-expanded")).toBe("true");
    });

    it("the menu of a voted PR: Review and Vote while it is open, neither once it is closed", async () => {
      const h = installHarness("dark", {
        tab: "prs",
        folds: { "prs:reviewed": false },
      });
      await mount(h, withReviewed());
      const flag = (key: string) =>
        (
          JSON.parse(
            document.querySelector(`[data-pr-key="${key}"]`)!.getAttribute("data-vscode-context")!,
          ) as { adoPrReview: boolean }
        ).adoPrReview;
      expect(flag("r9/41")).toBe(true);
      expect(flag("r9/39")).toBe(false);
    });

    it("no section when the host sends none", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, SLICE_B());
      expect(document.body.textContent).not.toContain("Reviewed recently");
    });
  });

  it("PRs: a failed section says so; the density toggle makes the cards compact", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    const model = SLICE_B();
    await mount(h, {
      ...model,
      prs: { ...model.prs!, reviews: { failed: "Couldn't load reviews" } },
    });
    expect(document.querySelector(".prs-note-failed")!.textContent).toBe("Couldn't load reviews");
    await userEvent.click(
      document.querySelector<HTMLButtonElement>('button[aria-label="Compact cards"]')!,
    );
    const cards = [...document.querySelectorAll<HTMLElement>("[data-pr-key]")];
    expect(cards.every((c) => c.dataset["density"] === "compact")).toBe(true);
  });

  it("PR cards have the pull request context menu (data-vscode-context)", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    await mount(h, SLICE_B());
    const ctx = JSON.parse(
      document.querySelector(`[data-pr-key="${REQ.key}"]`)!.getAttribute("data-vscode-context")!,
    ) as unknown;
    expect(Object.keys(ctx as object).sort()).toEqual(Object.keys(blankMenuContext()).sort());
    expect(ctx).toMatchObject({
      adoKind: "pullRequest",
      adoId: REQ.id,
      adoKey: REQ.key,
      adoPrOpen: true,
      adoPrDraft: false,
      adoPrMine: false,
      adoPrReady: false,
      adoPrAuto: false,
      adoPrCiFailed: false,
      // A review card (it has its role): Review and Vote apply (009).
      adoPrReview: true,
      preventDefaultContextMenuItems: true,
    });
  });
});

// ---- 010 story 3: the track and "Working on" (T060) ----------------------------------------------

const working = (id: number): CardModel =>
  withTrack(
    "My Scrum project",
    SCRUM.groups.flatMap((g) => g.cards).find((c) => c.id === id)!,
  ) as CardModel;
const WORKING = [
  { ...working(24), workingOn: "here" as const },
  { ...working(33), workingOn: "worktree" as const },
];
const trackOf = (card: Element) => card.querySelector<HTMLElement>("[data-track]")!;

describe("Track and Working on (010 T060, story 3)", () => {
  it("Now: Working on lists Normal cards with their track, this window's first, under an empty queue", async () => {
    await mount(installHarness(), SLICE_B({ queue: [], workingOn: WORKING }));
    expect(document.body.textContent).toContain("Nothing needs you right now");
    const tree = document.querySelector('[aria-label="Working on"][role="tree"]')!;
    const cards = [...tree.querySelectorAll<HTMLElement>("[data-density]")];
    expect(cards.map((c) => c.dataset["id"])).toEqual(["24", "33"]);
    expect(cards.every((c) => c.dataset["density"] === "normal")).toBe(true);
    expect(cards.every((c) => trackOf(c) !== null)).toBe(true);
    expect(
      cards[0]!.querySelector('[aria-label^="Working on, branch checked out here"]'),
    ).not.toBeNull();
    expect(
      cards[1]!.querySelector('[aria-label^="Working on, in another worktree"]'),
    ).not.toBeNull();
  });

  it("a click on a Working on card neither opens the item nor folds it", async () => {
    const h = installHarness();
    await mount(h, SLICE_B({ workingOn: WORKING }));
    const card = document.querySelector<HTMLElement>('[aria-label="Working on"] [data-id="24"]')!;
    await act(async () => (card.querySelector("[data-card-head]") as HTMLElement).click());
    expect(h.posted).not.toContainEqual({ type: "open", id: 24 });
    expect(card.dataset["density"]).toBe("normal");
  });

  it("the station names and states are read out; the station to look at is named in the caption", async () => {
    await mount(installHarness(), SLICE_B({ workingOn: WORKING }));
    const card = document.querySelector('[aria-label="Working on"] [data-id="24"]')!;
    const names = [...trackOf(card).querySelectorAll("[data-station]")].map((e) =>
      e.getAttribute("aria-label"),
    );
    expect(names).toEqual(TRACKS[24]!.stations.map((st) => st.text));
    expect(names[3]).toBe("Review: in flight, waiting for votes");
    // The caption is the state label only, under its own segment and aligned to its left edge.
    expect(trackOf(card).querySelector("[data-caption]")!.textContent).toBe("waiting for votes");
    const cap = trackOf(card).querySelector("[data-caption]")!.getBoundingClientRect();
    const seg = trackOf(card).querySelector('[data-station="review"]')!.getBoundingClientRect();
    expect(Math.abs(cap.left - seg.left)).toBeLessThan(1);
    // Only text colour: no fill or stripes from the segment's style behind the words.
    for (const el of trackOf(card).querySelectorAll("[data-caption] span")) {
      const css = getComputedStyle(el);
      expect(css.backgroundImage).toBe("none");
      expect(css.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    }
  });

  it("Compact: six segments, each with its tooltip, and no caption", async () => {
    await mount(
      installHarness(),
      SLICE_B({
        queue: [
          {
            verb: "finish",
            key: "wi:28",
            reason: "PR merged · every task closed",
            subject: { kind: "workItem", card: working(28) },
          },
        ],
      }),
    );
    const card = document.querySelector<HTMLElement>('[data-verb="finish"] [data-id="28"]')!;
    expect(card.dataset["density"]).toBe("compact");
    const segments = [...trackOf(card).querySelectorAll<HTMLElement>("[data-station]")];
    expect(segments).toHaveLength(6);
    expect(segments.map((e) => e.title)).toEqual(TRACKS[28]!.stations.map((st) => st.text));
    expect(trackOf(card).querySelector("[data-caption]")).toBeNull();
    // Each segment is a small flat bar.
    const bars = segments.map((e) => {
      const box = e.getBoundingClientRect();
      return { state: e.dataset["state"], w: box.width, h: box.height };
    });
    for (const e of segments) {
      expect(getComputedStyle(e).borderRadius).toBe("2px");
    }
    for (const b of bars) expect(b.w).toBeGreaterThanOrEqual(b.h * 1.3);
    expect(new Set(bars.map((b) => b.h)).size).toBe(1);
  });

  it("each station state has its own shape, so high contrast does not lose them", async () => {
    await mount(installHarness(), SLICE_B({ workingOn: WORKING }));
    // Card 24: passed, passed, passed, in flight, not reached, not reached; 28 has a your move.
    const shape = (el: Element) => {
      const css = getComputedStyle(el);
      return [css.backgroundImage, css.backgroundColor, css.height].join("|");
    };
    const card = document.querySelector('[aria-label="Working on"] [data-id="24"]')!;
    const of = (state: string) => card.querySelector(`[data-state="${state}"]`);
    const shapes = ["passed", "inFlight", "notReached"].map((st) => shape(of(st)!));
    expect(new Set(shapes).size).toBe(3);
  });
});

// ---- 004 T026: quick actions (FR-020), waiting tooltip (FR-019), motion (FR-021) -------------

const card24 = () => document.querySelector<HTMLElement>('[role="treeitem"][data-id="24"]')!;
const actionsOf = (el: Element) =>
  el.querySelector<HTMLElement>('span[aria-hidden="true"]:has(button)')!;
/** Keyboard focus on card 24: the tab bar, search, density, the list's tab stop, two arrows down. */
async function focusCard24() {
  for (let i = 0; i < 4; i++) await userEvent.keyboard("{Tab}");
  await userEvent.keyboard("{ArrowDown}{ArrowDown}");
}
/** The pointer stays where a test left it: park it away from the page so later screenshots are at rest. */
async function parkPointer() {
  const spot = document.createElement("div");
  spot.style.cssText = "position:fixed;right:0;bottom:0;width:4px;height:4px";
  document.body.append(spot);
  await userEvent.hover(spot);
  spot.remove();
}
const withRevs = (gs: GroupModel[], revs: Record<number, number>): GroupModel[] =>
  gs.map((g) => ({
    ...g,
    sections: g.sections.map((sec) => ({
      ...sec,
      cards: sec.cards.map((c) => (revs[c.id] === undefined ? c : { ...c, rev: revs[c.id]! })),
    })),
  }));

describe("quick actions (004 T026, FR-020)", () => {
  afterEach(parkPointer);
  it("Open details, Open in browser and Copy link: out of the tab order and hidden from screen readers", async () => {
    await mount(installHarness());
    const box = actionsOf(card24());
    expect(box.getAttribute("aria-hidden")).toBe("true");
    const buttons = [...box.querySelectorAll("button")];
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Open details",
      "Open in browser",
      "Copy link",
    ]);
    expect(buttons.every((b) => b.tabIndex === -1)).toBe(true);
  });

  it("appear on hover and on keyboard focus only", async () => {
    await mount(installHarness());
    const box = actionsOf(card24());
    expect(getComputedStyle(box).display).toBe("none");
    await userEvent.hover(card24());
    expect(getComputedStyle(box).display).toBe("flex");
    await userEvent.unhover(card24());
    expect(getComputedStyle(box).display).toBe("none");
    await focusCard24();
    expect(document.activeElement).toBe(card24());
    expect(getComputedStyle(box).display).toBe("flex");
  });

  it("post the open and copyLink messages of the card", async () => {
    const h = installHarness();
    await mount(h);
    const [, open, copy] = [...actionsOf(card24()).querySelectorAll("button")];
    await act(async () => open!.click());
    await act(async () => copy!.click());
    expect(h.posted).toContainEqual({ type: "open", id: 24 });
    expect(h.posted).toContainEqual({ type: "copyLink", id: 24 });
  });
});

describe("waiting tooltip (004 T026, FR-019)", () => {
  afterEach(parkPointer);
  const trigger = () => card24().querySelector<HTMLElement>("[data-waiting-trigger]")!;
  const tip = () => document.querySelector<HTMLElement>('[role="tooltip"]');

  it("lists each open predecessor with its id, title and state on hover, and closes on leave", async () => {
    await mount(installHarness());
    expect(tip()).toBeNull();
    await userEvent.hover(trigger());
    await vi.waitFor(() => expect(tip()).not.toBeNull());
    expect(tip()!.textContent).toContain("Waiting for");
    expect(tip()!.textContent).toContain("#28");
    expect(tip()!.textContent).toContain("[scrum] Store cards securely");
    expect(tip()!.textContent).toContain("New");
    await userEvent.unhover(trigger());
    await vi.waitFor(() => expect(tip()).toBeNull());
  });

  it("opens when the card has keyboard focus, and Escape closes it", async () => {
    await mount(installHarness());
    await focusCard24();
    await vi.waitFor(() => expect(tip()).not.toBeNull());
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(tip()).toBeNull());
  });

  it("a card that waits on nothing readable has no tooltip trigger", async () => {
    await mount(installHarness());
    const other = [...document.querySelectorAll('[role="treeitem"][data-id]')].find(
      (el) => !el.querySelector("[data-waiting-trigger]"),
    );
    expect(other).toBeDefined();
  });
});

describe("motion of a refresh (004 T026, FR-021)", () => {
  const updated = () =>
    [...document.querySelectorAll("[data-updated]")].map((e) => e.getAttribute("data-id"));

  it("an identical model re-posted changes nothing in the DOM and animates nothing", async () => {
    const h = installHarness();
    const model = sidebar(withRevs(groups, { 24: 3, 28: 5 }));
    await mount(h, model);
    const tree = document.querySelector('[role="tree"]')!;
    const seen: MutationRecord[] = [];
    const obs = new MutationObserver((r) => seen.push(...r));
    obs.observe(tree, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    await act(async () => h.send({ type: "state", model: structuredClone(model) }));
    await new Promise((r) => setTimeout(r, 50));
    obs.disconnect();
    expect(
      seen.map(
        (r) => `${r.type} ${(r.target as HTMLElement).className ?? ""} ${r.attributeName ?? ""}`,
      ),
    ).toEqual([]);
    expect(updated()).toEqual([]);
  });

  it("the first model animates nothing", async () => {
    await mount(installHarness(), sidebar(withRevs(groups, { 24: 3 })));
    expect(updated()).toEqual([]);
  });

  it("only the card whose revision went up flashes, and its ring turns when the state changed", async () => {
    const h = installHarness();
    await mount(h, sidebar(withRevs(groups, { 24: 3, 28: 5 })));
    const next = withRevs(groups, { 24: 4, 28: 5 }).map((g) => ({
      ...g,
      sections: g.sections.map((sec) => ({
        ...sec,
        cards: sec.cards.map((c) =>
          c.id === 24
            ? {
                ...c,
                state: {
                  name: "Done",
                  category: "Completed" as const,
                  color: "#339933",
                },
              }
            : c,
        ),
      })),
    }));
    await act(async () => h.send({ type: "state", model: sidebar(next) }));
    await vi.waitFor(() => expect(updated()).toEqual(["24"]));
    expect(card24().querySelector("[data-turned]")).not.toBeNull();
    expect(document.querySelector('[data-id="28"] [data-turned]')).toBeNull();
  });

  it("a revision that goes up on a refresh with the same state flashes without turning the ring", async () => {
    const h = installHarness();
    await mount(h, sidebar(withRevs(groups, { 24: 3 })));
    await act(async () => h.send({ type: "state", model: sidebar(withRevs(groups, { 24: 4 })) }));
    await vi.waitFor(() => expect(updated()).toEqual(["24"]));
    expect(card24().querySelector("[data-turned]")).toBeNull();
  });

  it("a card that leaves is gone and a new one is drawn; the others do not flash", async () => {
    const h = installHarness();
    await mount(h, sidebar(withRevs(groups, { 24: 3, 28: 5 })));
    const ids = (g: GroupModel[]) =>
      g.flatMap((x) => x.sections.flatMap((sec) => sec.cards.map((c) => c.id)));
    const gone = ids(groups).find((id) => id !== 24 && id !== 28)!;
    const next = withRevs(groups, { 24: 3, 28: 5 }).map((g) => ({
      ...g,
      sections: g.sections.map((sec) => ({
        ...sec,
        cards: sec.cards.filter((c) => c.id !== gone),
      })),
    }));
    await act(async () => h.send({ type: "state", model: sidebar(next) }));
    await vi.waitFor(() => expect(document.querySelector(`[data-id="${gone}"]`)).toBeNull());
    expect(updated()).toEqual([]);
  });

  it("with reduced motion nothing moves: the flash and the turn are only declared for 'no-preference'", () => {
    const animated = (rule: CSSRule): boolean =>
      rule instanceof CSSStyleRule &&
      /__(flash|turn)\b/.test(rule.selectorText) &&
      rule.style.animationName !== "";
    const top: CSSRule[] = [];
    for (const sheet of document.styleSheets) for (const rule of sheet.cssRules) top.push(rule);
    expect(top.filter(animated).map((r) => (r as CSSStyleRule).selectorText)).toEqual([]);
    const guarded = top
      .filter((r): r is CSSMediaRule => r instanceof CSSMediaRule)
      .filter((r) => r.conditionText.includes("no-preference"))
      .flatMap((r) => [...r.cssRules])
      .filter(animated);
    expect(
      guarded.length,
      `${top.length} rules, ${top
        .filter((r) => r instanceof CSSMediaRule)
        .map((r) => (r as CSSMediaRule).conditionText)
        .join(" / ")}`,
    ).toBeGreaterThanOrEqual(2);
  });
});

// ---- 010 T067 (FR-015): the three tabs as screenshot baselines ------------------------------
// At 260 and 340 px, in the four default themes. The baselines live in `__screenshots__` next to
// this file; refresh them on purpose with `npx vitest run --project browser -u`.

const SHOT_THEMES = ["dark", "light", "hc-dark", "hc-light"] as const;
const SHOT_WIDTHS = [260, 340] as const;
const SHOT_TABS = [
  { tab: "now", label: "Now, 5 need you" },
  { tab: "work", label: "Work, 9 items" },
  { tab: "prs", label: "PRs, 2 to review, 7 of yours" },
] as const;

declare const __IN_CI__: boolean;
const IN_CI = __IN_CI__;

// Pixel references are recorded on the owner's machine: the fonts and rasterizer of a CI runner
// draw other pixels (ratio 0.06), so these run locally and are skipped on CI.
describe.skipIf(IN_CI)("tab baselines (010 T067, FR-015)", () => {
  for (const theme of SHOT_THEMES) {
    for (const width of SHOT_WIDTHS) {
      for (const { tab, label } of SHOT_TABS) {
        it(`${tab} at ${width}px in ${theme}`, async () => {
          await mount(installHarness(theme), SLICE_B({ workingOn: WORKING }));
          host!.style.width = `${width}px`;
          const buttonOfTab = document.querySelector<HTMLElement>(
            `[role="tab"][aria-label="${label}"]`,
          )!;
          await act(async () => buttonOfTab.click());
          await expect.element(host!).toMatchScreenshot(`${tab}-${width}-${theme}`);
        });
      }
    }
  }
});

// ---- 016 US1: photos in the Work tab (T022) ---------------------------------------------------

describe("avatars on the sidebar page (016 T022)", () => {
  const ADA1 = "aad.ada-1";
  const ADA2 = "aad.ada-2";
  const GRACE = "aad.grace";
  const FAY = "aad.fay";
  const card = (id: number, assignee?: string, personKey?: string): CardModel => ({
    ...SCRUM.groups[0]!.cards[0]!,
    id,
    title: `Item ${id}`,
    ...(assignee ? { assignee } : { assignee: undefined }),
    ...(personKey ? { personKey } : {}),
    markers: [],
    breadcrumb: undefined,
    predecessors: undefined,
    tasks: undefined,
  });
  const filler = Array.from({ length: 40 }, (_, i) => card(500 + i));
  const AVATAR_GROUPS: GroupModel[] = [
    {
      key: "sprint:Avatars",
      header: { ...groups[0]!.header, title: "Avatars" },
      sections: [
        {
          category: "InProgress",
          cards: [
            card(1, "Ada Lovelace", ADA1),
            card(2, "Ada Lovelace", ADA2),
            card(3, "Grace Hopper", GRACE),
            card(4, "Nora Nokey"),
            card(5, "Fay Broken", FAY),
            ...filler,
          ],
        },
        { category: "Proposed", cards: [card(6, "Grace Hopper", GRACE), card(7)] },
      ],
      closed: [],
    },
  ];
  const AVATAR_MODEL = sidebar(AVATAR_GROUPS);
  const boxOf = (id: number) =>
    document
      .querySelector(`[data-id="${id}"]`)!
      .querySelector<HTMLElement>('[role="img"][aria-label^="Assigned to"]')!;

  it("asks for the keys drawn, once each, and never for a person known only by name", async () => {
    const h = installHarness();
    await mount(h, AVATAR_MODEL);
    await vi.waitFor(() => expect(wantedKeys(h).sort()).toEqual([ADA1, ADA2, FAY, GRACE].sort()));
    const asked = wantedCount(h);
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A }));
    expect(wantedCount(h)).toBe(asked);
  });

  it("a photo replaces the initials in the same box; nothing moves, and scroll, focus and folds stay", async () => {
    const h = installHarness();
    await mount(h, AVATAR_MODEL);
    const ada = boxOf(1);
    expect(lettersOf(ada)).toBe("AL");
    // A fold, a focused row and a scrolled page, before the photos come.
    await act(async () =>
      document.querySelector<HTMLElement>('[aria-label^="Not started"] [data-toggle]')!.click(),
    );
    expect(document.querySelector('[data-id="6"]')).toBeNull();
    const focused = document.querySelector<HTMLElement>('[data-id="2"]')!;
    focused.focus();
    const sc = scroller(focused);
    sc.scrollTop = 60;
    const top = sc.scrollTop;
    expect(top).toBeGreaterThan(0);
    const all = () => [
      ...rects(boxes(document)),
      ...rects(document.querySelectorAll('[role="treeitem"]')),
    ];
    const before = all();
    const rows = document.querySelectorAll('[role="treeitem"]').length;

    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [GRACE]: PHOTO_B }));
    await photoDrawn(boxOf(1));
    expect(photoOf(boxOf(1))).toBe(PHOTO_A);
    expect(photoOf(boxOf(3))).toBe(PHOTO_B);
    expect(all()).toEqual(before);
    expect(sc.scrollTop).toBe(top);
    expect(document.activeElement).toBe(focused);
    expect(document.querySelector('[data-id="6"]')).toBeNull();
    expect(document.querySelectorAll('[role="treeitem"]')).toHaveLength(rows);
  });

  it("shows initials with no photo, with a photo that cannot be drawn and for a name-only person", async () => {
    const h = installHarness();
    await mount(h, AVATAR_MODEL);
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [FAY]: BROKEN, [GRACE]: null }));
    await photoDrawn(boxOf(1));
    await photoGone(boxOf(5));
    expect(lettersOf(boxOf(5))).toBe("FB");
    expect(lettersOf(boxOf(3))).toBe("GH");
    expect(photoOf(boxOf(3))).toBeNull();
    expect(lettersOf(boxOf(4))).toBe("NN");
    expect(photoOf(boxOf(4))).toBeNull();
    expect(lettersOf(boxOf(2))).toBe("AL");
  });

  it("two people of one name show their own photos", async () => {
    const h = installHarness();
    await mount(h, AVATAR_MODEL);
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [ADA2]: PHOTO_B }));
    await photoDrawn(boxOf(1));
    await photoDrawn(boxOf(2));
    expect(photoOf(boxOf(1))).toBe(PHOTO_A);
    expect(photoOf(boxOf(2))).toBe(PHOTO_B);
  });

  it("a full message empties the map and the page asks again", async () => {
    const h = installHarness();
    await mount(h, AVATAR_MODEL);
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [GRACE]: PHOTO_B }));
    await photoDrawn(boxOf(1));
    const asked = wantedKeys(h).length;
    await act(async () => sendAvatars(h, { [GRACE]: PHOTO_B }, { full: true }));
    await photoDrawn(boxOf(3));
    await photoGone(boxOf(1));
    expect(lettersOf(boxOf(1))).toBe("AL");
    await vi.waitFor(() =>
      expect(wantedKeys(h).slice(asked).sort()).toEqual([ADA1, ADA2, FAY, GRACE].sort()),
    );
  });

  it('"You" has no avatar on a card, so the user\'s photo is not drawn there', async () => {
    const h = installHarness();
    await mount(
      h,
      sidebar([
        { ...AVATAR_GROUPS[0]!, sections: [{ category: "InProgress", cards: [card(9, "You")] }] },
      ]),
    );
    await act(async () => sendAvatars(h, { "aad.me": PHOTO_A }, { me: "aad.me" }));
    expect(document.querySelectorAll("img[src^='data:image']")).toHaveLength(0);
  });

  it("photos off: initials within a second, nothing moves, no reload; on: photos return (SC-005)", async () => {
    const h = installHarness();
    await mount(h, AVATAR_MODEL);
    await act(async () => sendAvatars(h, { [ADA1]: PHOTO_A, [GRACE]: PHOTO_B }));
    await photoDrawn(boxOf(1));
    const all = () => [
      ...rects(boxes(document)),
      ...rects(document.querySelectorAll('[role="treeitem"]')),
    ];
    const before = all();
    const asked = wantedCount(h);
    const readies = () => h.posted.filter((m) => (m as { type?: string }).type === "ready").length;
    const ready = readies();
    const t0 = performance.now();
    await act(async () => sendAvatars(h, {}, { enabled: false, full: true }));
    await photoGone(boxOf(1));
    expect(performance.now() - t0).toBeLessThan(1000);
    expect([lettersOf(boxOf(1)), lettersOf(boxOf(3))]).toEqual(["AL", "GH"]);
    expect(document.querySelectorAll("img[src^='data:image']")).toHaveLength(0);
    expect(all()).toEqual(before);
    expect(wantedCount(h)).toBe(asked); // nothing is asked while off
    expect(readies()).toBe(ready); // no reload
    await act(async () =>
      sendAvatars(h, { [ADA1]: PHOTO_A, [GRACE]: PHOTO_B }, { enabled: true, full: true }),
    );
    await photoDrawn(boxOf(1));
    expect(photoOf(boxOf(3))).toBe(PHOTO_B);
    expect(all()).toEqual(before);
    await vi.waitFor(() => expect(wantedCount(h)).toBeGreaterThan(asked)); // the keys are asked again
  });
});
