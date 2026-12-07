import { act } from "react";
import { designCardOf } from "./prCardDesign.ts";
import type { PolicyEvaluation, PullRequestAnswer } from "../../core/answers.ts";
import { toFact } from "../../core/pullRequests/facts.ts";
import { mineCards } from "../../core/sidebar/prs.ts";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import { blankMenuContext } from "../../core/menu/target.ts";
import "./page.css";
import { SCRUM, SCRUM_PRS, withTrack } from "../../../design/data.ts";
import { SECTION_ORDER } from "../../core/myWork/sectionOrder.ts";
import type {
  CardModel,
  GroupModel,
  NeedsYouEntryModel,
  PullRequestCardModel,
  SidebarViewModel,
} from "../protocol.ts";
import { NO_FILTERS } from "../protocol.ts";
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
import { CHILD_ENTER, CHILD_LANE, FOLD, FOLD_ROW } from "../motion.tsx";
import { App } from "./App.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";

// The sidebar page in a real browser (004 T016, FR-014): folds, selection, keys, messages.

const groups: GroupModel[] = SCRUM.groups.map(({ cards, closed, ...header }) => ({
  key: `sprint:${header.title}`,
  header,
  cards: SECTION_ORDER.flatMap((category) => cards.filter((c) => c.state.category === category)),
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
  if (model) await act(async () => h.send({ type: "model", seq: 0, model }));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const rows = () => document.querySelectorAll('[role="treeitem"]').length;
const label = (el: Element | null) => el?.getAttribute("aria-label");

describe("sidebar page (004 T016)", () => {
  it("keeps a card's left edge where it is when the list outgrows the view (018 SC-005)", async () => {
    const h = installHarness();
    const small = sidebar([{ ...groups[0]!, cards: groups[0]!.cards.slice(0, 1), closed: [] }]);
    await mount(h, small);
    const left = () => document.querySelector('[role="treeitem"]')!.getBoundingClientRect().left;
    const before = left();
    const many = sidebar(
      [0, 1, 2, 3, 4, 5].flatMap((n) => groups.map((g) => ({ ...g, key: `${g.key}:${n}` }))),
    );
    await act(async () => h.send({ type: "model", seq: 0, model: many }));
    const scrolling = document.scrollingElement!;
    expect(scrolling.scrollHeight).toBeGreaterThan(scrolling.clientHeight);
    expect(getComputedStyle(document.documentElement).scrollbarWidth).toBe("none");
    expect(left()).toBe(before);
  });

  it("says it is ready, then draws the model it is sent", async () => {
    const h = installHarness();
    await mount(h);
    expect(h.posted[0]).toEqual({ type: "ready" });
    expect(document.querySelector('[role="tree"]')).not.toBeNull();
    expect(rows()).toBeGreaterThan(5);
  });

  it("draws no state sections: the open cards follow the sprint header, in progress first (018 FR-001)", async () => {
    await mount(installHarness());
    expect(document.querySelector('[aria-label^="Not started"]')).toBeNull();
    expect(document.querySelector('[aria-label^="In progress"]')).toBeNull();
    const ids = [...document.querySelectorAll('[role="treeitem"][data-id]')].map((el) =>
      Number(el.getAttribute("data-id")),
    );
    expect(ids[0]).toBe(24);
  });

  it("selects an item on click and does not open it", async () => {
    const h = installHarness();
    await mount(h);
    const card = document.querySelector('[data-id="28"]')!;
    // The title (the id and the state are buttons of their own).
    const title = [...card.querySelectorAll("span")].find((el) =>
      el.textContent?.startsWith("[scrum]"),
    )!;
    await act(async () => title.click());
    expect(h.posted).not.toContainEqual({ type: "open", id: 28 });
    expect(document.querySelector('[data-id="28"]')?.getAttribute("aria-selected")).toBe("true");
  });

  it("has one tab stop and moves with the arrow keys; Enter opens", async () => {
    const h = installHarness();
    await mount(h);
    expect(document.querySelectorAll('[role="treeitem"][tabindex="0"]')).toHaveLength(1);
    expect(document.querySelectorAll('[role="tab"][tabindex="0"]')).toHaveLength(1);
    // The tab bar, then the toolbar (search, Collapse, Expand), then the tree (010).
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement?.getAttribute("role")).toBe("tab");
    await userEvent.keyboard("{Tab}");
    expect(label(document.activeElement)).toBe("Search work items by id, title or branch");
    await userEvent.keyboard("{Tab}");
    expect(label(document.activeElement)).toBe("Collapse all cards");
    await userEvent.keyboard("{Tab}");
    expect(label(document.activeElement)).toBe("Expand all tasks");
    await userEvent.keyboard("{Tab}");
    expect(label(document.activeElement)).toBe("Sprint 2");
    await userEvent.keyboard("{ArrowDown}");
    expect(label(document.activeElement)).toBe(
      "Product Backlog Item 24, [scrum] Pay with a saved card, Committed",
    );
    await userEvent.keyboard("{Enter}");
    expect(h.posted).toContainEqual({ type: "open", id: 24 });
    // ← goes to its sprint, then folds the sprint.
    await userEvent.keyboard("{ArrowLeft}");
    expect(label(document.activeElement)).toBe("Sprint 2");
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
    // React reports the crash it caught; that is the point of the test, so keep it off the output.
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await mount(h, sidebar([{ key: "x" } as unknown as GroupModel]));
    } finally {
      quiet.mockRestore();
    }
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

  it("gives each work item row its right-click menu context, and the tree none (004 T014)", async () => {
    const h = installHarness();
    await mount(h);
    const ctx = (el: Element | null) =>
      JSON.parse(el?.getAttribute("data-vscode-context") ?? "null") as unknown;
    // Every key is always written (017 FR-001): a row never inherits what its card says.
    const same = Object.keys(blankMenuContext()).sort();
    for (const id of [24, 28]) {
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
    // Another card has none of its flags.
    const other = document.querySelector<HTMLElement>('[data-id="28"]')!;
    expect(sharedContextOf(other)).toMatchObject({ adoSameProject: false, adoCanAddTask: false });
    h.posted.length = 0;
    contextMenuOn(card);
    contextMenuOn(other);
    expect(h.posted).toEqual([]);
  });

  it("writes the level, the type and the host's flags on a card (017 T011)", async () => {
    const h = installHarness();
    const withLevels = (c: CardModel): CardModel =>
      c.id === 24 ? { ...c, menuLevel: "requirement" } : c;
    await mount(
      h,
      sidebar(
        groups.map((g) => ({
          ...g,
          cards: g.cards.map(withLevels),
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
    expect(ctx(24)).toMatchObject({
      adoKind: "workItem",
      adoId: 24,
      adoLevel: "requirement",
      adoTypeName: expect.any(String),
      adoSameProject: true,
      adoCanAddTask: true,
    });
    expect(ctx(24)["adoTypeName"]).not.toBe("");
    // The flags of one card never reach another.
    expect(ctx(28)).toMatchObject({ adoSameProject: false, adoCanAddTask: false });
  });
});

// ---- 010 story 1: the tabs (T022) --------------------------------------------

/** The three tabs as slice B will send them; their contents are not drawn yet. */
const THREE_TABS = sidebar(groups, {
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

describe("sidebar tabs (010 T022, story 1)", () => {
  it("slice A: the Work tab alone, named in words, with its panel", async () => {
    const h = installHarness();
    await mount(
      h,
      sidebar(groups, {
        tabs: { work: { count: 9, highlight: false, label: "Work, 9 items" } },
      }),
    );
    expect(document.querySelector('[role="tablist"]')).not.toBeNull();
    expect(tabNames()).toEqual(["Work, 9 items"]);
    const panel = document.querySelector('[role="tabpanel"]')!;
    const tab = document.querySelector('[role="tab"]')!;
    expect(panel.getAttribute("aria-labelledby")).toBe(tab.id);
    expect(tab.getAttribute("aria-controls")).toBe(panel.id);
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

  it("a re-posted identical model does not redraw the panel (no animation)", async () => {
    const h = installHarness();
    await mount(h, THREE_TABS);
    const panel = document.querySelector('[role="tabpanel"]');
    await act(async () => h.send({ type: "model", seq: 0, model: structuredClone(THREE_TABS) }));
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

  it.each([260, 340])("no card or part of it passes the viewport at %i px", async (px) => {
    const h = installHarness();
    await mount(h, THREE_TABS);
    host!.style.width = `${px}px`;
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.click());
    const cards = [...document.querySelectorAll<HTMLElement>("[data-id][data-density]")];
    expect(cards.length).toBeGreaterThan(0);
    const edge = host!.getBoundingClientRect().right;
    for (const card of cards)
      for (const el of [card, ...card.querySelectorAll<HTMLElement>("*")])
        expect(el.getBoundingClientRect().right, el.className).toBeLessThanOrEqual(edge + 0.5);
  });

  it.each(["dark", "light", "hc-dark", "hc-light"] as const)(
    "%s: the selected tab is marked by more than its colour, and its mark is visible",
    async (theme) => {
      const h = installHarness(theme);
      await mount(h, THREE_TABS);
      const selected = document.querySelector('[role="tab"][aria-selected="true"]')!;
      const other = document.querySelector('[role="tab"][aria-selected="false"]')!;
      const mark = getComputedStyle(selected.querySelector("[data-tab-indicator]")!);
      expect(mark.backgroundColor).not.toBe(getComputedStyle(document.body).backgroundColor);
      expect(other.querySelector("[data-tab-indicator]")).toBeNull();
      expect(getComputedStyle(selected).fontWeight).not.toBe(getComputedStyle(other).fontWeight);
    },
  );
});

// ---- 010 story 4: search, filters, density (T032) ------------------------------------------

const FILTERS = {
  filters: {
    ...NO_FILTERS,
    hiddenStates: ["Proposed"],
  },
  groups: {
    priority: [],
    waiting: [],
    duplicates: [],
    type: [
      {
        value: "Product Backlog Item",
        label: "Product Backlog Item",
        hidden: false,
        color: "#0098C7",
      },
      { value: "Bug", label: "Bug", hidden: false, color: "#CC293D" },
    ],
    state: [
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
/** The line of a filter group in the open panel (019 T029). */
const groupLine = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button[aria-expanded][aria-controls]")].find(
    (b) => b.querySelector("span:nth-of-type(2)")?.textContent === name,
  )!;
/** Opens a filter group when it is closed and waits for its chips. */
async function showGroup(name: string) {
  if (groupLine(name).getAttribute("aria-expanded") !== "true")
    await userEvent.click(groupLine(name));
  await vi.waitFor(() =>
    expect(document.querySelector(`[role="group"][aria-label="${name}"]`)).not.toBeNull(),
  );
}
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
        type: "model",
        seq: 0,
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
    await showGroup("State");
    expect(chip("Not started").getAttribute("aria-label")).toBe("Not started, hidden");
    expect(chip("Not started").getAttribute("aria-pressed")).toBe("false");
    await showGroup("Type");
    expect(chip("Bug").getAttribute("aria-label")).toBe("Bug, shown");
    chip("Bug").focus();
    await userEvent.keyboard("{Enter}");
    expect(posted(h, "setFilters").at(-1)).toEqual({
      type: "setFilters",
      filters: {
        ...NO_FILTERS,
        hiddenTypes: ["Bug"],
        hiddenStates: ["Proposed"],
      },
    });
    await showGroup("State");
    chip("Not started").focus();
    await userEvent.keyboard(" ");
    expect(posted(h, "setFilters").at(-1)).toEqual({
      type: "setFilters",
      filters: { ...NO_FILTERS },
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

  it("the open filter group is kept across a tab switch, a closed panel and a refresh, and never saved: a reload opens Type (019 T029)", async () => {
    const h = installHarness();
    const model: SidebarViewModel = {
      ...THREE_TABS,
      work: { ...THREE_TABS.work, filters: FILTERS, hiddenByFilters: 0 },
    };
    await mount(h, model);
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.click());
    await userEvent.click(funnel());
    await vi.waitFor(() => expect(groupLine("Type")).toBeDefined());
    expect(groupLine("Type").getAttribute("aria-expanded")).toBe("true");
    await showGroup("State");
    expect(groupLine("Type").getAttribute("aria-expanded")).toBe("false");
    // Another tab and back.
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[0]!.click());
    await vi.waitFor(() => expect(document.querySelector('[role="tree"]')).toBeNull());
    await act(async () => document.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.click());
    await vi.waitFor(() => expect(groupLine("State")).toBeDefined());
    expect(groupLine("State").getAttribute("aria-expanded")).toBe("true");
    // Panel closed and opened again, and a refreshed model.
    await userEvent.click(funnel());
    await act(async () => h.send({ type: "model", seq: 0, model: { ...model } }));
    await userEvent.click(funnel());
    await vi.waitFor(() => expect(groupLine("State")).toBeDefined());
    expect(groupLine("State").getAttribute("aria-expanded")).toBe("true");
    // Not in the saved state, not posted.
    expect(JSON.stringify(h.saved())).not.toMatch(/openGroup|"none"|State/);
    expect(JSON.stringify(h.posted)).not.toMatch(/openGroup/);
    // A reload: Type again.
    await act(async () => root!.unmount());
    host!.remove();
    const again = installHarness("dark", h.saved());
    await mount(again, model);
    expect(funnel().getAttribute("aria-expanded")).toBe("true");
    expect(groupLine("Type").getAttribute("aria-expanded")).toBe("true");
    expect(groupLine("State").getAttribute("aria-expanded")).toBe("false");
  });

  it("Compact: a click on a card's title line folds it; a click on a compact card unfolds it", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    const card24 = () => document.querySelector<HTMLElement>('[data-id="24"]')!;
    expect(card24().dataset["density"]).toBe("normal");
    await act(async () => card24().querySelector<HTMLElement>("[data-card-head]")!.click());
    expect(card24().dataset["density"]).toBe("compact");
    expect(document.querySelector<HTMLElement>('[data-id="28"]')!.dataset["density"]).toBe(
      "normal",
    );
    expect(h.posted).not.toContainEqual({ type: "open", id: 24 });
    await act(async () =>
      card24().querySelector<HTMLElement>("[data-card-head] span:last-child")!.click(),
    );
    expect(card24().dataset["density"]).toBe("normal");
    expect(h.posted).not.toContainEqual({ type: "open", id: 24 });
  });

  it("Compact: Space folds a card, Enter or Space unfolds it, Enter on a normal card opens it", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
    const card24 = () => document.querySelector<HTMLElement>('[data-id="24"]')!;
    card24().focus();
    await userEvent.keyboard(" ");
    expect(card24().dataset["density"]).toBe("compact");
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

  it("compact cards, the open panel and the search survive a re-mount", async () => {
    const h = installHarness();
    await mount(h, FILTERED);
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
      "compact",
    );
    expect(document.querySelector<HTMLElement>('[data-id="28"]')!.dataset["density"]).toBe(
      "normal",
    );
    expect(funnel().getAttribute("aria-expanded")).toBe("true");
    expect(search().value).toBe("pay");
    // The host lost the search with the reload: the page gives it back.
    expect(posted(again, "setSearch")).toContainEqual({
      type: "setSearch",
      text: "pay",
    });
  });

  it("a saved density Compact becomes one compact card each, except the unfolded ones, once (031 FR-010)", async () => {
    const h = installHarness("dark", {
      tab: "work",
      folds: {},
      density: "compact",
      unfolded: ["wi:24", "pr:x"],
    });
    await mount(h, FILTERED);
    const density = (id: number) =>
      document.querySelector<HTMLElement>(`[data-id="${id}"]`)!.dataset["density"];
    await vi.waitFor(() => expect(density(28)).toBe("compact"));
    expect(density(24)).toBe("normal");
    const saved = h.saved() as { density?: string; compact?: number[]; unfolded?: string[] };
    expect(saved.density).toBeUndefined();
    expect(saved.unfolded).toEqual(["pr:x"]);
    expect(saved.compact).not.toContain(24);
    // Unfolding 28 now sticks: the migration does not run again.
    await act(async () =>
      document.querySelector<HTMLElement>('[data-id="28"] [data-card-head]')!.click(),
    );
    expect(density(28)).toBe("normal");
    await act(async () => root!.unmount());
    host!.remove();
    await mount(installHarness("dark", h.saved()), FILTERED);
    expect(density(28)).toBe("normal");
  });

  it("a saved density Normal changes nothing, and the compact list drops cards no longer listed", async () => {
    const h = installHarness("dark", {
      tab: "work",
      folds: {},
      density: "normal",
      compact: [24, 9999],
    });
    await mount(h, FILTERED);
    await vi.waitFor(() => expect((h.saved() as { compact?: number[] }).compact).toEqual([24]));
    expect((h.saved() as { density?: string }).density).toBeUndefined();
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
  card: designCardOf(c),
  statusId: c.statusId ?? c.tone,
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

  describe("Review clock and optional reviews (020 US3)", () => {
    const OVERDUE = { pct: 100, tone: "overdue" as const, at: "overdue since Mon 10:00" };
    const SOON = { pct: 85, tone: "soon" as const, at: "due tomorrow 14:30" };
    const CI = {
      ...REQ,
      key: "ci-review",
      card: { ...REQ.card, key: "ci-review" },
      statusLabel: "CI running",
      statusId: "ci",
    };
    const reviewsModel = (
      cards: PullRequestCardModel[],
      extra: { overdue?: number; dueSoon?: number; hiddenOptional?: number } = {},
      layout?: "compact",
    ) => {
      const h = installHarness("dark", {
        tab: "prs",
        folds: {},
        ...(layout ? { prLayout: { reviews: layout } } : {}),
      });
      const model = SLICE_B();
      model.prs = {
        ...model.prs!,
        reviews: { title: "Waiting for your review", cards, ...extra },
      };
      return { h, model };
    };
    const clockOf = (key: string) => document.querySelector(`[data-pr-key="${key}"] [data-clock]`);

    it("an overdue review shows the red clock text, and the head counts the late ones", async () => {
      const late = { ...REQ, clock: OVERDUE };
      const soon = {
        ...REQ,
        key: "soon-review",
        card: { ...REQ.card, key: "soon-review" },
        clock: SOON,
      };
      const { h, model } = reviewsModel([late, soon], { overdue: 1, dueSoon: 1 });
      await mount(h, model);
      const row = clockOf(late.key)!;
      expect(row.getAttribute("data-clock")).toBe("overdue");
      expect(row.getAttribute("aria-label")).toBe(
        "overdue since Mon 10:00 · 100% of the review time used",
      );
      expect(
        document.querySelector(`[data-pr-key="${late.key}"] [data-clock-time]`)!.textContent,
      ).toBe("overdue since Mon 10:00");
      expect(clockOf("soon-review")!.getAttribute("data-clock")).toBe("soon");
      const box = document.querySelector('[data-box="reviews"]')!;
      expect(box.textContent).toContain("1 overdue·1 due soon");
    });

    it("optional reviews hidden: the button says how many, a click asks to show them", async () => {
      const { h, model } = reviewsModel([REQ], { hiddenOptional: 1 });
      await mount(h, model);
      const button = [...document.querySelectorAll<HTMLElement>("button")].find((b) =>
        b.textContent?.startsWith("Show optional"),
      )!;
      expect(button.textContent).toBe("Show optional (1)");
      await act(async () => button.click());
      expect(h.posted).toContainEqual({
        type: "setPrOption",
        key: "includeOptional",
        value: true,
      });
    });

    it("optional reviews shown: the divider, no clock on the optional card, Hide optional", async () => {
      const { h, model } = reviewsModel([
        { ...REQ, clock: SOON },
        { ...OPT, clock: undefined },
      ]);
      await mount(h, model);
      const divider = document.querySelector('[role="separator"][aria-label="Optional reviews"]')!;
      expect(divider.textContent).toBe("Optional");
      expect(divider.previousElementSibling?.getAttribute("data-pr-key")).toBe(REQ.key);
      expect(divider.nextElementSibling?.getAttribute("data-pr-key")).toBe(OPT.key);
      expect(clockOf(OPT.key)).toBeNull();
      const hide = [...document.querySelectorAll<HTMLElement>("button")].find(
        (b) => b.textContent === "Hide optional",
      )!;
      await act(async () => hide.click());
      expect(h.posted).toContainEqual({
        type: "setPrOption",
        key: "includeOptional",
        value: false,
      });
    });

    it("no divider when the optional reviews come first or alone", async () => {
      const { h, model } = reviewsModel([OPT]);
      await mount(h, model);
      expect(document.querySelector('[role="separator"]')).toBeNull();
    });

    it("a review whose CI runs has no clock row", async () => {
      const { h, model } = reviewsModel([CI]);
      await mount(h, model);
      expect(clockOf("ci-review")).toBeNull();
    });

    it("compact: a review due soon shows the due text in place of the status, at the same height", async () => {
      const plain = reviewsModel([REQ], {}, "compact");
      await mount(plain.h, plain.model);
      const card = () => document.querySelector<HTMLElement>(`[data-pr-key="${REQ.key}"]`)!;
      const height = card().getBoundingClientRect().height;
      expect(card().textContent).not.toContain("due tomorrow");
      await act(async () => root!.unmount());
      host!.remove();
      const due = reviewsModel([{ ...REQ, clock: SOON }], {}, "compact");
      await mount(due.h, due.model);
      expect(card().textContent).toContain("due tomorrow 14:30");
      expect(card().querySelector("[data-clock]")).toBeNull();
      expect(card().getBoundingClientRect().height).toBe(height);
    });

    const noteOf = (key: string, kind: string) =>
      document.querySelector(`[data-pr-key="${key}"] [data-review-note="${kind}"]`);

    it("review notes show when set: completes, comments with replies, auto-complete, verify", async () => {
      const withNotes = {
        ...REQ,
        reviewNotes: {
          completes: true as const,
          myComments: { open: 2, replied: true },
          autoComplete: true as const,
        },
        verify: [24, 28],
      };
      const { h, model } = reviewsModel([withNotes]);
      await mount(h, model);
      expect(noteOf(REQ.key, "completes")!.textContent).toBe("Your approval completes it");
      expect(noteOf(REQ.key, "comments")!.textContent).toBe(
        "2 of your comments are still open · replies since your last comment",
      );
      expect(noteOf(REQ.key, "auto")!.textContent).toContain("Auto-complete is set");
      const verify = noteOf(REQ.key, "verify")!;
      expect(verify.textContent).toContain("Verify the acceptance criteria of");
      const badge = [...verify.querySelectorAll<HTMLElement>("button")].find((b) =>
        b.textContent?.includes("28"),
      )!;
      await act(async () => badge.click());
      expect(h.posted).toContainEqual({ type: "openDetails", id: 28 });
    });

    it("one open comment reads in the singular", async () => {
      const one = { ...REQ, reviewNotes: { myComments: { open: 1, replied: false } } };
      const { h, model } = reviewsModel([one]);
      await mount(h, model);
      expect(noteOf(REQ.key, "comments")!.textContent).toBe("1 of your comments is still open");
    });

    it("no notes when absent, and my own cards show none", async () => {
      const { h, model } = reviewsModel([REQ]);
      await mount(h, model);
      expect(document.querySelector("[data-review-note]")).toBeNull();
      await act(async () => root!.unmount());
      host!.remove();
      const mine = installHarness("dark", { tab: "prs", folds: {} });
      const m = SLICE_B();
      const first = prModel(SCRUM_PRS.mine[0]!);
      m.prs = {
        ...m.prs!,
        mine: {
          title: "My pull requests",
          cards: [{ ...first, reviewNotes: { completes: true }, verify: [24] }],
        },
      };
      await mount(mine, m);
      expect(document.querySelector("[data-review-note]")).toBeNull();
    });
  });

  describe("Options rows and periods (020 US5)", () => {
    const reviewedOf = (
      key: string,
      id: number,
      vote: { label: string; kind: "approve" | "wait" },
    ) => {
      const base = prModel(SCRUM_PRS.reviews[1]!);
      return {
        ...base,
        key,
        id,
        required: undefined,
        card: { ...designCardOf({ ...SCRUM_PRS.reviews[1]!, vote }), key, id },
      };
    };
    const VOTED = {
      ...reviewedOf("r9/39", 39, { label: "You approved", kind: "approve" }),
      statusLabel: "Completed",
      tone: "done" as const,
      completed: true,
      vote: { label: "You approved", kind: "approve" as const },
    };
    const OPEN = {
      ...reviewedOf("r9/41", 41, { label: "You are waiting for the author", kind: "wait" }),
      vote: { label: "You are waiting for the author", kind: "wait" as const },
    };
    const options = (change: Partial<NonNullable<SidebarViewModel["prs"]>["options"]> = {}) => ({
      includeOptional: false,
      reviewedPeriod: "hidden" as const,
      completedPeriod: "day" as const,
      showDrafts: true,
      ...change,
    });
    const prsModel = (
      reviews: object,
      mine: object,
      opts: Partial<ReturnType<typeof options>> = {},
    ): SidebarViewModel => {
      const model = SLICE_B();
      const first = prModel(SCRUM_PRS.mine[0]!);
      return {
        ...model,
        prs: {
          ...model.prs!,
          reviews: { title: "Waiting for your review", cards: [REQ], ...reviews },
          mine: { title: "My pull requests", cards: [first], ...mine },
          options: options(opts),
        },
      };
    };
    const box = (id: string) => document.querySelector<HTMLElement>(`[data-box="${id}"]`)!;
    const dividers = (id: string) =>
      [...box(id).querySelectorAll('[role="separator"]')].map((d) => d.textContent);
    const select = (id: string, name: string) =>
      box(id).querySelector<HTMLSelectElement>(`select[aria-label="${name}"]`)!;

    it("the rows show the periods and Show drafts, as the settings hold them", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, prsModel({}, {}, { reviewedPeriod: "week", completedPeriod: "fortnight" }));
      expect(select("reviews", "Reviewed period").selectedOptions[0]!.textContent).toBe(
        "Reviewed: 7 days",
      );
      expect(select("mine", "Completed period").selectedOptions[0]!.textContent).toBe(
        "Completed: 14 days",
      );
      expect(box("mine").textContent).toContain("Hide drafts");
    });

    it("picking a period posts setPrOption", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, prsModel({}, {}));
      await userEvent.selectOptions(select("reviews", "Reviewed period"), "active");
      expect(h.posted).toContainEqual({
        type: "setPrOption",
        key: "reviewedPeriod",
        value: "active",
      });
      await userEvent.selectOptions(select("mine", "Completed period"), "week");
      expect(h.posted).toContainEqual({
        type: "setPrOption",
        key: "completedPeriod",
        value: "week",
      });
    });

    it("Show drafts posts the toggled value and the sub line counts what is hidden", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, prsModel({}, { hiddenDrafts: 1, hiddenCompleted: 1 }, { showDrafts: false }));
      expect(box("mine").textContent).toContain("1 draft hidden·1 completed hidden");
      const button = [...box("mine").querySelectorAll<HTMLElement>("button")].find(
        (b) => b.textContent === "Show drafts",
      )!;
      await act(async () => button.click());
      expect(h.posted).toContainEqual({ type: "setPrOption", key: "showDrafts", value: true });
    });

    it('completed PRs come after the open ones under "Completed · N"', async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      const open = prModel(SCRUM_PRS.mine[0]!);
      const done = {
        ...open,
        key: "m9/9",
        id: 9,
        card: { ...open.card, key: "m9/9", id: 9 },
        completed: true,
        tone: "done" as const,
      };
      await mount(h, prsModel({}, { cards: [open, done] }, { completedPeriod: "week" }));
      expect(dividers("mine")).toEqual(["Completed · 1"]);
      const keys = [...box("mine").querySelectorAll<HTMLElement>("[data-pr-key]")].map(
        (c) => c.dataset["prKey"],
      );
      expect(keys).toEqual([open.key, "m9/9"]);
      expect(box("mine").textContent).not.toContain("completed hidden");
    });

    it('the reviews box lists the voted PRs under "Reviewed · N" at full strength, with my vote', async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, prsModel({ reviewed: [OPEN, VOTED] }, {}, { reviewedPeriod: "fortnight" }));
      expect(dividers("reviews")).toEqual(["Reviewed · 2"]);
      expect(box("reviews").querySelector('[data-pr-key="r9/39"]')!.textContent).toContain(
        "You approved",
      );
      expect(box("reviews").querySelector('[data-pr-key="r9/41"]')!.textContent).toContain(
        "You are waiting for the author",
      );
      expect(document.body.textContent).not.toContain("Reviewed recently");
      expect(getComputedStyle(box("reviews").querySelector('[role="separator"]')!).opacity).toBe(
        "1",
      );
    });

    it("an empty reviews box with reviewed PRs shows them, not the empty line", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, prsModel({ cards: [], reviewed: [OPEN] }, {}, { reviewedPeriod: "week" }));
      expect(box("reviews").textContent).not.toContain("Nothing waits for your review");
      expect(box("reviews").querySelector('[data-pr-key="r9/41"]')).not.toBeNull();
    });

    it("the menu of a voted PR: Review and Vote while it is open, neither once it is closed", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, prsModel({ reviewed: [OPEN, VOTED] }, {}, { reviewedPeriod: "fortnight" }));
      const flag = (key: string) =>
        (
          JSON.parse(
            document.querySelector(`[data-pr-key="${key}"]`)!.getAttribute("data-vscode-context")!,
          ) as { adoPrReview: boolean }
        ).adoPrReview;
      expect(flag("r9/41")).toBe(true);
      expect(flag("r9/39")).toBe(false);
    });

    it("no reviewed divider when the host lists none", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, prsModel({}, {}));
      expect(dividers("reviews")).toEqual([]);
    });

    it("reviews box to compact: mine stays normal; a reload keeps both", async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, prsModel({}, {}));
      const densities = (id: string) => [
        ...new Set(
          [...box(id).querySelectorAll<HTMLElement>("[data-pr-key]")].map(
            (c) => c.dataset["density"],
          ),
        ),
      ];
      await userEvent.click(
        box("reviews").querySelector<HTMLButtonElement>('button[aria-label="Compact cards"]')!,
      );
      expect(densities("reviews")).toEqual(["compact"]);
      expect(densities("mine")).toEqual(["normal"]);
      await act(async () => root!.unmount());
      host!.remove();
      const again = installHarness("dark", h.saved());
      await mount(again, prsModel({}, {}));
      expect(densities("reviews")).toEqual(["compact"]);
      expect(densities("mine")).toEqual(["normal"]);
    });
  });

  it("PRs: a failed box says so with Retry and does not hide the other; each box has its own layout (020)", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    const model = SLICE_B();
    await mount(h, {
      ...model,
      prs: { ...model.prs!, reviews: { failed: "Couldn't load reviews" } },
    });
    expect(document.querySelector(".work-toolbar")).toBeNull();
    const failed = document.querySelector(".prs-note-failed")!;
    expect(failed.textContent).toContain("Couldn't load reviews");
    await userEvent.click(failed.querySelector("button")!);
    expect(h.posted).toContainEqual({ type: "retry", source: "reviews" });
    const cards = () => [...document.querySelectorAll<HTMLElement>("[data-pr-key]")];
    expect(cards().length).toBeGreaterThan(0);
    expect(cards().every((c) => c.dataset["density"] === "normal")).toBe(true);
    const toggles = document.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="Compact cards"]',
    );
    expect(toggles).toHaveLength(2);
    await userEvent.click(toggles[1]!);
    expect(cards().every((c) => c.dataset["density"] === "compact")).toBe(true);
  });

  it("PRs: a box still reading shows no count and two placeholder cards of its layout", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    const model = SLICE_B();
    await mount(h, { ...model, prs: { ...model.prs!, mine: { unknown: true } } });
    const box = document.querySelector<HTMLElement>('[data-box="mine"]')!;
    expect(box.getAttribute("aria-label")).toBe("My pull requests");
    const status = box.querySelector('[role="status"]')!;
    expect(status.getAttribute("aria-label")).toContain("Loading");
    expect(status.children).toHaveLength(2);
    expect(box.textContent).not.toContain("You have no open pull requests");
  });

  it("PRs: the toggle of one box leaves the other box and the Work density alone (020 FR-010)", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    await mount(h, SLICE_B());
    const toggles = document.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="Compact cards"]',
    );
    await userEvent.click(toggles[0]!);
    const densityIn = (box: string) =>
      [...document.querySelectorAll<HTMLElement>(`[data-box="${box}"] [data-pr-key]`)].map(
        (c) => c.dataset["density"],
      );
    expect(new Set(densityIn("reviews"))).toEqual(new Set(["compact"]));
    expect(new Set(densityIn("mine"))).toEqual(new Set(["normal"]));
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
    expect(cards[0]!.querySelector('[aria-label^="Checked out here"]')).not.toBeNull();
    expect(
      cards[1]!.querySelector('[aria-label^="Checked out in another worktree"]'),
    ).not.toBeNull();
  });

  it("a click on a Working on card's head folds it to Compact, a click on a Compact one unfolds it; it never opens the item", async () => {
    const h = installHarness();
    await mount(h, SLICE_B({ workingOn: WORKING }));
    const card = () =>
      document.querySelector<HTMLElement>('[aria-label="Working on"] [data-id="24"]')!;
    await act(async () => (card().querySelector("[data-card-head]") as HTMLElement).click());
    expect(card().dataset["density"]).toBe("compact");
    await act(async () => card().click());
    expect(card().dataset["density"]).toBe("normal");
    expect(h.posted).not.toContainEqual({ type: "open", id: 24 });
  });

  it("US4 scenario 1: an item in the queue and on this branch is drawn once, in the queue", async () => {
    const queued = {
      verb: "finish" as const,
      key: "wi:24",
      reason: "PR merged · every task closed",
      subject: { kind: "workItem" as const, card: working(24) },
    };
    // The host sends it under the queue only (core/sidebar dedupe).
    await mount(
      installHarness(),
      SLICE_B({ queue: [queued], workingOn: [{ ...working(33), workingOn: "here" as const }] }),
    );
    const drawn = document.querySelectorAll('[data-id="24"][data-density]');
    expect(drawn).toHaveLength(1);
    expect(drawn[0]!.closest('[aria-label="Working on"]')).toBeNull();
  });

  it("US4 scenario 2: a folded Working on card stays Compact across a new state and a reload", async () => {
    const h = installHarness();
    await mount(h, SLICE_B({ workingOn: WORKING }));
    const card = () =>
      document.querySelector<HTMLElement>('[aria-label="Working on"] [data-id="24"]')!;
    await act(async () => (card().querySelector("[data-card-head]") as HTMLElement).click());
    await act(async () =>
      h.send({ type: "model", seq: 0, model: SLICE_B({ workingOn: WORKING }) }),
    );
    expect(card().dataset["density"]).toBe("compact");
    expect(
      document.querySelector<HTMLElement>('[aria-label="Working on"] [data-id="33"]')!.dataset[
        "density"
      ],
    ).toBe("normal");
    await act(async () => root!.unmount());
    host!.remove();
    await mount(installHarness("dark", h.saved()), SLICE_B({ workingOn: WORKING }));
    expect(card().dataset["density"]).toBe("compact");
  });

  it("Retry posts one retry of its source per click and shows busy until the host ends the read", async () => {
    const h = installHarness();
    const failed = SLICE_B({ missing: ["reviews", "pullRequests"] });
    await mount(h, failed);
    const retries = () => h.posted.filter((m) => (m as { type: string }).type === "retry");
    const buttons = () =>
      [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
        (b) => b.textContent === "Retry",
      );
    expect(buttons()).toHaveLength(2);
    await act(async () => buttons()[0]!.click());
    expect(retries()).toEqual([{ type: "retry", source: "reviews" }]);
    expect(document.body.textContent).toContain("Retrying…");
    expect(buttons()).toHaveLength(1);
    // The source is read: a model without it ends the busy state.
    await act(async () =>
      h.send({ type: "model", seq: 0, model: SLICE_B({ missing: ["pullRequests"] }) }),
    );
    expect(document.body.textContent).not.toContain("Retrying…");
    await act(async () => buttons()[0]!.click());
    expect(retries()).toHaveLength(2);
    // Still failed after the read: the host's `retryEnded` ends the busy state, the line stays.
    await act(async () => h.send({ type: "retryEnded", source: "pullRequests" }));
    expect(document.body.textContent).not.toContain("Retrying…");
    expect(buttons()).toHaveLength(1);
  });

  it("Retry: the host's retryEnded ends only its source, a bad one nothing, and no timer ends it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const h = installHarness();
      await mount(h, SLICE_B({ missing: ["reviews", "pullRequests"] }));
      await act(async () => retryButtons()[0]!.click());
      await act(async () => retryButtons()[0]!.click());
      expect(document.body.textContent?.match(/Retrying…/g)).toHaveLength(2);
      // A long wait is not an end: only the host's word is (the host always sends it).
      await act(async () => vi.advanceTimersByTime(10 * 60_000));
      expect(document.body.textContent?.match(/Retrying…/g)).toHaveLength(2);
      await act(async () => h.send({ type: "retryEnded", source: "branches" }));
      await act(async () => h.send({ type: "retryEnded", source: "other" }));
      await act(async () => h.send({ type: "retryEnded" }));
      expect(document.body.textContent?.match(/Retrying…/g)).toHaveLength(2);
      await act(async () => h.send({ type: "retryEnded", source: "reviews" }));
      expect(document.body.textContent?.match(/Retrying…/g)).toHaveLength(1);
      expect(retryButtons()).toHaveLength(1);
      await act(async () => h.send({ type: "retryEnded", source: "pullRequests" }));
      expect(document.body.textContent).not.toContain("Retrying…");
      expect(retryButtons()).toHaveLength(2);
      // The click after an end posts a new retry.
      await act(async () => retryButtons()[0]!.click());
      expect(retriesOf(h)).toHaveLength(3);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the branches line has no Retry when the model says the PR list is its cause", async () => {
    const h = installHarness();
    await mount(h, SLICE_B({ missing: ["pullRequests", "branches"], noRetry: ["branches"] }));
    const lines = [...document.querySelectorAll('[aria-label="Not loaded"] li')];
    expect(lines).toHaveLength(2);
    expect(lines[0]!.textContent).toContain("Retry");
    expect(lines[1]!.textContent).toContain("Couldn't load branches");
    expect(lines[1]!.querySelector("button")).toBeNull();
    expect(retryButtons()).toHaveLength(1);
  });

  it("Retrying: the word shows from a 340 px page (324 px list) and is only the glyph one pixel under (019 T030)", async () => {
    const h = installHarness();
    await mount(h, SLICE_B({ missing: ["reviews"] }));
    await act(async () => retryButtons()[0]!.click());
    const word = () =>
      document
        .querySelector<HTMLElement>('[aria-label="Not loaded"] [role="status"] > span')!
        .getBoundingClientRect();
    for (const [px, shown] of [
      [340, true],
      [339, false],
    ] as const) {
      host!.style.width = `${px}px`;
      await new Promise((r) => setTimeout(r, 50));
      expect(word().width > 1, `${px} px`).toBe(shown);
    }
  });

  const retryButtons = () =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
      (b) => b.textContent === "Retry",
    );
  const retriesOf = (h: Harness) =>
    h.posted.filter((m) => (m as { type: string }).type === "retry");

  it("Retry: Enter and Space on the button post once each", async () => {
    const h = installHarness();
    await mount(h, SLICE_B({ missing: ["reviews", "pullRequests"] }));
    retryButtons()[0]!.focus();
    await userEvent.keyboard("{Enter}");
    expect(retriesOf(h)).toEqual([{ type: "retry", source: "reviews" }]);
    retryButtons()[0]!.focus();
    await userEvent.keyboard(" ");
    expect(retriesOf(h)).toEqual([
      { type: "retry", source: "reviews" },
      { type: "retry", source: "pullRequests" },
    ]);
  });

  it("the task list of a Now card is remembered like the Work tab's (FR-008, FR-010)", async () => {
    const h = installHarness();
    const withTasks = [WORKING[0]!, WORKING[1]!].find(
      (c) => (c.card?.tasks ? c.card.tasks.todo + c.card.tasks.doing + c.card.tasks.done : 0) > 0,
    )!;
    const model = SLICE_B({ workingOn: [withTasks] });
    await mount(h, model);
    const list = () => document.querySelector(`[data-id="${withTasks.id}"] [data-fold]`);
    expect(list()).toBeNull();
    await userEvent.click(
      document.querySelector<HTMLButtonElement>(`[data-id="${withTasks.id}"] [data-tasks] button`)!,
    );
    await vi.waitFor(() => expect(list()).not.toBeNull());
    await act(async () => root!.unmount());
    host!.remove();
    await mount(installHarness("dark", h.saved()), model);
    await vi.waitFor(() => expect(list()).not.toBeNull());
    // Switch to Work: the same item's list is open there too.
    await act(async () =>
      document
        .querySelector<HTMLElement>('[role="tab"][id$="-work"], [role="tab"]:nth-child(2)')!
        .click(),
    );
    await vi.waitFor(() => expect(document.querySelector('[aria-label="Working on"]')).toBeNull());
    await vi.waitFor(() => expect(list()).not.toBeNull());
  });

  it("the strip names its six stations and the caption names the one to look at", async () => {
    await mount(installHarness(), SLICE_B({ workingOn: WORKING }));
    const card = document.querySelector('[aria-label="Working on"] [data-id="24"]')!;
    const names = [...trackOf(card).querySelectorAll("[data-station]")].map((e) =>
      e.getAttribute("aria-label"),
    );
    expect(names).toHaveLength(6);
    expect(names[3]).toContain("Review");
    expect(names[3]).toContain("waiting for votes");
    expect(trackOf(card).getAttribute("data-look-at")).toBe("review");
    expect(trackOf(card).textContent).toContain("waiting for votes");
  });

  it("Compact: six bars named by their tooltip, and no caption", async () => {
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
    expect(card.querySelector("[data-track]")).toBeNull();
    const bars = [...card.querySelectorAll<HTMLElement>("[data-station]")];
    expect(bars).toHaveLength(6);
    expect(new Set(bars.map((e) => e.getBoundingClientRect().height)).size).toBe(1);
  });
});

// ---- 004 T026: quick actions (FR-020), waiting tooltip (FR-019), motion (FR-021) -------------

const card24 = () => document.querySelector<HTMLElement>('[role="treeitem"][data-id="24"]')!;
/** Keyboard focus on card 24: the tab bar, search, Collapse, Expand, the list's tab stop, one arrow down. */
async function focusCard24() {
  for (let i = 0; i < 5; i++) await userEvent.keyboard("{Tab}");
  await userEvent.keyboard("{ArrowDown}");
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
    cards: g.cards.map((c) => (revs[c.id] === undefined ? c : { ...c, rev: revs[c.id]! })),
  }));

describe("no quick actions (canvas v208)", () => {
  afterEach(parkPointer);
  it("a card draws no Open details, Open in browser or Copy link buttons, hovered or focused", async () => {
    await mount(installHarness());
    const none = () =>
      expect(
        card24().querySelectorAll(
          '[aria-label="Open details"], [aria-label="Open in browser"], [aria-label="Copy link"]',
        ),
      ).toHaveLength(0);
    none();
    await userEvent.hover(card24());
    none();
    await focusCard24();
    none();
  });
});

describe("hover cards (018 US5, FR-010)", () => {
  afterEach(parkPointer);
  const idOf = () => card24().querySelector<HTMLElement>("[data-card-head] button")!.parentElement!;
  const badge = () => idOf().querySelector<HTMLElement>("button")!;
  const popover = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label^="#24"]');
  const open = { timeout: 3000 };
  // The pointer entering or leaving exactly this element (userEvent resolves by label, and the card shares its name).
  const enter = (el: Element) =>
    act(async () => {
      el.dispatchEvent(
        new PointerEvent("pointerover", {
          bubbles: true,
          pointerType: "mouse",
          relatedTarget: document.body,
        }),
      );
    });
  const leave = (el: Element) =>
    act(async () => {
      el.dispatchEvent(
        new PointerEvent("pointerout", {
          bubbles: true,
          pointerType: "mouse",
          relatedTarget: document.body,
        }),
      );
    });

  it("opens on the id after the delay with the chain, and closes on leave", async () => {
    await mount(installHarness());
    expect(popover()).toBeNull();
    await enter(idOf());
    await vi.waitFor(() => expect(popover()).not.toBeNull(), open);
    const text = popover()!.textContent!;
    expect(text).toContain("28");
    expect(text).toContain("[scrum] Store cards securely");
    expect(text).toContain("[scrum] Pay with a saved card");
    await leave(idOf());
    await vi.waitFor(() => expect(popover()).toBeNull(), open);
  });

  it("stays open while the pointer is on the card", async () => {
    await mount(installHarness());
    await enter(idOf());
    await vi.waitFor(() => expect(popover()).not.toBeNull(), open);
    await leave(idOf());
    await enter(popover()!);
    await new Promise((r) => setTimeout(r, 300));
    expect(popover()).not.toBeNull();
  });

  it("the rest of the card does not open it: not the waiting line, the title or the head", async () => {
    await mount(installHarness());
    const rest = [
      card24().querySelector("[data-blocker]"),
      card24().querySelector("[data-card-head]"),
      card24(),
    ];
    for (const el of rest) if (el) await enter(el);
    await new Promise((r) => setTimeout(r, 900));
    expect(popover()).toBeNull();
    expect(card24().querySelector("[data-waiting-trigger]")).toBeNull();
  });

  it("keyboard focus on the id opens it at once, blur closes it, Escape closes it", async () => {
    await mount(installHarness());
    // The tab stop is the card; the id is focusable but out of the tab order (one stop per tree).
    expect(badge().getAttribute("tabindex")).toBe("-1");
    expect(badge().getAttribute("aria-haspopup")).toBe("dialog");
    expect(badge().getAttribute("aria-expanded")).toBe("false");
    await focusCard24();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}{Tab}");
    await act(async () => badge().focus());
    await vi.waitFor(() => expect(popover()).not.toBeNull(), open);
    expect(badge().getAttribute("aria-expanded")).toBe("true");
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(popover()).toBeNull(), open);
    await act(async () => badge().blur());
    await act(async () => badge().focus());
    await vi.waitFor(() => expect(popover()).not.toBeNull(), open);
    await act(async () => badge().blur());
    await vi.waitFor(() => expect(popover()).toBeNull(), open);
  });

  it("→ on a card focuses the id and opens the hover card at once; ← and Escape give the focus back", async () => {
    await mount(installHarness());
    await focusCard24();
    expect(card24()).toHaveFocus();
    expect(card24().getAttribute("aria-description")).toContain("Right arrow");
    await userEvent.keyboard("{ArrowRight}");
    expect(badge()).toHaveFocus();
    await vi.waitFor(() => expect(popover()).not.toBeNull(), { timeout: 200 });
    // Still one tab stop, and it is the card; the badge stays out of the tab order.
    const stops = document.querySelectorAll('[role="treeitem"][tabindex="0"]');
    expect(stops).toHaveLength(1);
    expect(stops[0]).toBe(card24());
    expect(badge().getAttribute("tabindex")).toBe("-1");
    await userEvent.keyboard("{ArrowRight}");
    expect(badge()).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(card24()).toHaveFocus();
    await vi.waitFor(() => expect(popover()).toBeNull(), open);
    await userEvent.keyboard("{ArrowRight}");
    await vi.waitFor(() => expect(popover()).not.toBeNull(), { timeout: 200 });
    await userEvent.keyboard("{Escape}");
    expect(card24()).toHaveFocus();
    await vi.waitFor(() => expect(popover()).toBeNull(), open);
    expect(document.querySelectorAll('[role="treeitem"][tabindex="0"]')).toHaveLength(1);
  });

  it("→ on a sprint row still unfolds or enters it", async () => {
    await mount(installHarness());
    const sprint = document.querySelector<HTMLElement>('[aria-label="Sprint 2"][role="treeitem"]')!;
    await act(async () => sprint.focus());
    const was = sprint.getAttribute("aria-expanded");
    await userEvent.keyboard("{ArrowRight}");
    if (was === "false") expect(sprint.getAttribute("aria-expanded")).toBe("true");
    else expect(document.activeElement).not.toBe(sprint);
    expect(document.activeElement?.closest("[data-hover-trigger]")).toBeNull();
  });

  it("a click on a chain line opens that item in the Details panel", async () => {
    const h = installHarness();
    await mount(h);
    await enter(idOf());
    await vi.waitFor(() => expect(popover()).not.toBeNull(), open);
    const line = popover()!.querySelector<HTMLElement>('[data-chain-line="28"]')!;
    expect(line.tagName).toBe("BUTTON");
    expect(line.getAttribute("data-id")).toBe("28");
    await act(async () => line.click());
    expect(h.posted).toContainEqual({ type: "openDetails", id: 28 });
    expect(h.posted).not.toContainEqual({ type: "openDetails", id: 24 });
  });

  it("a chain line writes the 017 menu context of its work item", async () => {
    await mount(installHarness());
    await enter(idOf());
    await vi.waitFor(() => expect(popover()).not.toBeNull(), open);
    const line = popover()!.querySelector<HTMLElement>('[data-chain-line="28"]')!;
    expect(sharedContextOf(line)).toMatchObject({ adoKind: "workItem", adoId: 28 });
  });

  it("a chain line has the host menu flags of its item, as the card has (017, FR-010)", async () => {
    const h = installHarness();
    await mount(h);
    await act(async () => h.send({ type: "menuFlags", flags: { "workItem:28": SHARED_FLAGS } }));
    await enter(idOf());
    await vi.waitFor(() => expect(popover()).not.toBeNull(), open);
    const line = popover()!.querySelector<HTMLElement>('[data-chain-line="28"]')!;
    expect(sharedContextOf(line)).toEqual(sharedContext(28, line.dataset["typeName"] ?? ""));
    const own = document.querySelector<HTMLElement>('[role="treeitem"][data-id="28"]');
    if (own) expect(sharedContextOf(line)).toEqual(sharedContextOf(own));
  });

  it("Escape closes it", async () => {
    await mount(installHarness());
    await enter(idOf());
    await vi.waitFor(() => expect(popover()).not.toBeNull(), open);
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(popover()).toBeNull(), open);
  });

  it("draws no card at 260 px; the id keeps its click", async () => {
    const h = installHarness();
    await mount(h);
    host!.style.width = "260px";
    await new Promise((r) => setTimeout(r, 100));
    await enter(idOf());
    await new Promise((r) => setTimeout(r, 900));
    expect(popover()).toBeNull();
    await act(async () => idOf().querySelector("button")!.click());
    expect(h.posted).toContainEqual({ type: "openDetails", id: 24 });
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
    await act(async () => h.send({ type: "model", seq: 0, model: structuredClone(model) }));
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

  it("only the card whose revision went up flashes, and its card says so", async () => {
    const h = installHarness();
    await mount(h, sidebar(withRevs(groups, { 24: 3, 28: 5 })));
    const next = withRevs(groups, { 24: 4, 28: 5 }).map((g) => ({
      ...g,
      cards: g.cards.map((c) =>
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
    }));
    await act(async () => h.send({ type: "model", seq: 0, model: sidebar(next) }));
    await vi.waitFor(() => expect(updated()).toEqual(["24"]));
  });

  it("a revision that goes up on a refresh with the same state flashes too", async () => {
    const h = installHarness();
    await mount(h, sidebar(withRevs(groups, { 24: 3 })));
    await act(async () =>
      h.send({ type: "model", seq: 0, model: sidebar(withRevs(groups, { 24: 4 })) }),
    );
    await vi.waitFor(() => expect(updated()).toEqual(["24"]));
  });

  it("a card that leaves is gone and a new one is drawn; the others do not flash", async () => {
    const h = installHarness();
    await mount(h, sidebar(withRevs(groups, { 24: 3, 28: 5 })));
    const ids = (g: GroupModel[]) => g.flatMap((x) => x.cards.map((c) => c.id));
    const gone = ids(groups).find((id) => id !== 24 && id !== 28)!;
    const next = withRevs(groups, { 24: 3, 28: 5 }).map((g) => ({
      ...g,
      cards: g.cards.filter((c) => c.id !== gone),
    }));
    await act(async () => h.send({ type: "model", seq: 0, model: sidebar(next) }));
    await vi.waitFor(() => expect(document.querySelector(`[data-id="${gone}"]`)).toBeNull());
    expect(updated()).toEqual([]);
  });
  it("with reduced motion nothing moves: the flash is only declared for 'no-preference'", () => {
    const animated = (rule: CSSRule): boolean =>
      rule instanceof CSSStyleRule &&
      /__flash\b/.test(rule.selectorText) &&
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
    ).toBeGreaterThanOrEqual(1);
  });
});

// ---- 018 US1: the ported card on the Work tab ----------------------------------------------------

describe("work item cards (018 US1)", () => {
  afterEach(parkPointer);
  const first = SCRUM.groups[0]!.cards[0]!;
  const withModel = (patch: Partial<NonNullable<CardModel["card"]>>): CardModel => ({
    ...first,
    card: { ...first.card!, ...patch },
  });
  const only = (c: CardModel, ...more: CardModel[]) =>
    sidebar([{ ...groups[0]!, cards: [c, ...more], closed: [] }]);

  it("my item's state pill is a button that runs Change state, another person's is a label (scenario 1)", async () => {
    const h = installHarness();
    const other = { ...withModel({ readOnly: true, assignee: { name: "User 2" } }), id: 99 };
    other.card = { ...other.card!, workItem: 99, id: "99", key: "99" };
    await mount(h, only(first, other));
    const pill = document.querySelector<HTMLButtonElement>(
      `[data-id="${first.id}"] button[title="Change state"]`,
    )!;
    expect(pill.textContent).toBe(first.state.name);
    await act(async () => pill.click());
    expect(h.posted).toContainEqual({ type: "changeState", id: first.id });
    const card = document.querySelector('[data-id="99"]')!;
    expect(card.querySelector('button[title="Change state"]')).toBeNull();
    expect(card.textContent).toContain(first.state.name);
    // The click did not select the card.
    expect(document.querySelector(`[data-id="${first.id}"]`)?.getAttribute("aria-selected")).toBe(
      "false",
    );
  });

  it("the team badge shows only with two followed teams (scenario 2)", async () => {
    await mount(installHarness(), only(withModel({})));
    expect(document.querySelector('[aria-label^="Team:"]')).toBeNull();
    await act(async () => root?.unmount());
    host?.remove();
    await mount(
      installHarness(),
      only(withModel({ team: { initials: "PL", name: "Platform Team", colour: 2 } })),
    );
    const badge = document.querySelector('[aria-label="Team: Platform Team"]')!;
    expect(badge.textContent).toBe("PL");
  });

  it("an unassigned item shows the empty avatar (scenario 3)", async () => {
    const { assignee: _a, ...model } = first.card!;
    await mount(installHarness(), only({ ...first, card: model }));
    const card = document.querySelector(`[data-id="${first.id}"]`)!;
    expect(card.querySelector('[role="img"][aria-label="Unassigned"]')).not.toBeNull();
  });

  it("a compact card is exactly 48 px (scenario 4)", async () => {
    await mount(installHarness());
    await userEvent.click(
      document.querySelector<HTMLButtonElement>('button[aria-label="Collapse all cards"]')!,
    );
    await vi.waitFor(() => {
      const cards = [...document.querySelectorAll<HTMLElement>("[data-id][data-density]")];
      expect(cards.length).toBeGreaterThan(4);
      for (const c of cards) expect(c.getBoundingClientRect().height).toBe(48);
    });
  });

  it("every part of a card is the right-click target of its item (scenario 5)", async () => {
    await mount(installHarness());
    const card = document.querySelector<HTMLElement>(`[data-id="${first.id}"]`)!;
    const parts = [
      card.querySelector('[data-card-head] button[title^="Product"]') ??
        card.querySelector("[data-card-head] button"),
      card.querySelector('button[title="Change state"]'),
      card.querySelector('[role="img"][aria-label^="Assigned"]'),
      card.querySelector("[data-track] [data-station]"),
      card.querySelector("[data-tasks]"),
      [...card.querySelectorAll("span")].find((e) => e.textContent?.startsWith("[scrum]")),
    ];
    for (const part of parts) {
      expect(part).not.toBeNull();
      const target = part!.closest<HTMLElement>("[data-id]")!;
      expect(target).toBe(card);
      const context = JSON.parse(target.getAttribute("data-vscode-context") ?? "null") as unknown;
      expect(context).toMatchObject({ adoKind: "workItem", adoId: first.id });
      expect(card.dataset["typeName"]).not.toBe("");
    }
  });

  it("a changed card has the dot left of its title and says so; an id click opens details without selecting (004/FR-017, 012)", async () => {
    const h = installHarness();
    await mount(h, only({ ...first, changed: true }));
    const card = document.querySelector<HTMLElement>(`[data-id="${first.id}"]`)!;
    expect(card.getAttribute("aria-description")).toContain("Changed since you last looked.");
    const dot = card.querySelector('[title="Changed since you last looked"]')!;
    const title = [...card.querySelectorAll("span")].find((e) =>
      e.textContent?.startsWith("[scrum]"),
    )!;
    expect(dot.getBoundingClientRect().right).toBeLessThanOrEqual(
      title.getBoundingClientRect().left,
    );
    const id = card.querySelector<HTMLButtonElement>("[data-card-head] button")!;
    await act(async () => id.click());
    expect(h.posted).toContainEqual({ type: "openDetails", id: first.id });
    expect(card.getAttribute("aria-selected")).toBe("false");
  });

  // ---- 018 US2: the fold of the tasks and the pull requests ----
  const chipOf = (id: number, chip: "ciFailed" | "draft" | "inReview", draft = false) => ({
    id,
    repoId: "repo-1",
    chip,
    open: true,
    draft,
    workItems: [],
  });
  const foldCard = (): CardModel => {
    const fold = first.card!.fold;
    return withModel({
      fold: [
        { ...fold[0]!, prs: [chipOf(57, "ciFailed")] },
        { ...fold[1]!, prs: [chipOf(58, "draft", true)] },
        {
          kind: "pullRequest",
          id: 61,
          title: "Show the saved cards",
          person: { name: "User 2" },
          prs: [chipOf(61, "inReview")],
        },
      ],
    });
  };
  const openFold = async (card: Element) =>
    userEvent.click(card.querySelector<HTMLButtonElement>("[data-tasks] button")!);

  it("US2 scenario 1: the CI-failed chip shows in the fold, and a click opens the pull request", async () => {
    const h = installHarness();
    await mount(h, only(foldCard()));
    const card = document.querySelector(`[data-id="${first.id}"]`)!;
    expect(card.querySelector("[data-fold]")).toBeNull();
    await openFold(card);
    await vi.waitFor(() => expect(card.querySelector("[data-fold]")).not.toBeNull());
    const chip = card.querySelector<HTMLButtonElement>('[data-pr-key="repo-1/57"]')!;
    expect(chip.getAttribute("title")).toBe("PR 57 · CI failed");
    expect(chip.getAttribute("data-pr-open")).toBe("1");
    await act(async () => chip.click());
    expect(h.posted).toContainEqual({ type: "openPullRequest", key: "repo-1/57" });
    expect(card.getAttribute("aria-selected")).toBe("false");
  });

  it("US2 independent test: a task row with a draft PR and a PR on the item itself", async () => {
    const h = installHarness();
    await mount(h, only(foldCard()));
    const card = document.querySelector(`[data-id="${first.id}"]`)!;
    await openFold(card);
    await vi.waitFor(() => expect(card.querySelectorAll("[data-fold-row]")).toHaveLength(3));
    const task = card.querySelector('[data-fold-row="task"][data-pr-key], [data-fold-row="task"]');
    expect(task?.querySelector('[data-pr-key="repo-1/57"]')).not.toBeNull();
    const draft = card.querySelector('[data-pr-key="repo-1/58"]')!;
    expect(draft.getAttribute("data-pr-draft")).toBe("1");
    const lone = card.querySelector('[data-fold-row="pullRequest"]')!;
    expect(lone.querySelector('[data-pr-key="repo-1/61"]')).not.toBeNull();
    expect(lone.textContent).toContain("Show the saved cards");
    // a task row is its own right-click target (017) and its id opens its details
    const row = card.querySelector<HTMLElement>('[data-fold-row="task"]')!;
    expect(row.dataset["id"]).toBe(String(first.card!.fold[0]!.id));
    await act(async () => row.querySelector("button")!.click());
    expect(h.posted).toContainEqual({ type: "openDetails", id: first.card!.fold[0]!.id });
  });

  it("US2 scenario 2: no task and no pull request: the line says so and has no fold", async () => {
    await mount(
      installHarness(),
      only(withModel({ tasks: undefined, fold: [], effort: undefined })),
    );
    const card = document.querySelector(`[data-id="${first.id}"]`)!;
    expect(card.querySelector("[data-tasks]")!.textContent).toContain("no tasks yet");
    expect(card.querySelector("[data-tasks] button")).toBeNull();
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
  const card = (id: number, assignee?: string, personKey?: string): CardModel => {
    const base = SCRUM.groups[0]!.cards[0]!;
    const { assignee: _a, ...model } = base.card!;
    return {
      ...base,
      id,
      title: `Item ${id}`,
      card: {
        ...model,
        key: String(id),
        workItem: id,
        id: String(id),
        title: `Item ${id}`,
        ...(assignee
          ? { assignee: { name: assignee, ...(personKey ? { person: personKey } : {}) } }
          : {}),
      },
    };
  };
  const filler = Array.from({ length: 40 }, (_, i) => card(500 + i));
  const AVATAR_GROUPS: GroupModel[] = [
    {
      key: "sprint:Avatars",
      header: { ...groups[0]!.header, title: "Avatars" },
      cards: [
        card(1, "Ada Lovelace", ADA1),
        card(2, "Ada Lovelace", ADA2),
        card(3, "Grace Hopper", GRACE),
        card(4, "Nora Nokey"),
        card(5, "Fay Broken", FAY),
        ...filler,
        card(6, "Grace Hopper", GRACE),
        card(7),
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
    // A focused row and a scrolled page, before the photos come.
    const focused = document.querySelector<HTMLElement>('[data-id="2"]')!;
    focused.focus();
    const sc = scroller(focused);
    sc.scrollTop = 60;
    const top = sc.scrollTop;
    expect(top).toBeGreaterThan(0);
    // The sprint header sticks (one line) once the page is scrolled: let that layout settle first.
    await new Promise((r) => setTimeout(r, 300));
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

  it("the user's own card draws the user's photo in its avatar (018 FR-002)", async () => {
    const h = installHarness();
    await mount(h, sidebar([{ ...AVATAR_GROUPS[0]!, cards: [card(9, "You")] }]));
    await act(async () => sendAvatars(h, { "aad.me": PHOTO_A }, { me: "aad.me" }));
    expect(document.querySelectorAll("img[src^='data:image']")).toHaveLength(1);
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

// ---- 019 US1: the Work tab as the host sorts and filters it (T016) -------------------------

const cardIds = () =>
  [...document.querySelectorAll<HTMLElement>('[role="treeitem"][data-density]')].map((e) =>
    Number(e.dataset["id"]),
  );
const noteButton = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === text);
const PANEL = (
  extra: Partial<NonNullable<SidebarViewModel["work"]["filters"]>["groups"]> = {},
) => ({
  filters: { ...NO_FILTERS },
  groups: {
    type: [{ value: "Bug", label: "Bug", hidden: false, color: "#CC293D", count: 3 }],
    state: [
      { value: "Active", label: "Active", hidden: false, color: "#007acc", count: 2 },
      { value: "Done", label: "Done", hidden: false, color: "#339933", count: 1 },
      { value: "Old", label: "Old", hidden: false, count: 1, hollow: true, notInProcess: true },
    ],
    prStatus: [
      { value: "ciFailed", label: "CI failed", hidden: false, count: 1 },
      { value: "none", label: "No PR", hidden: false, count: 2, hollow: true },
    ],
    priority: [],
    waiting: [],
    duplicates: [],
    ...extra,
  },
  hiddenInUse: 0,
});

describe("Work tab filter chips, from the host's model (T011)", () => {
  const m = (c: HTMLElement) => c.style.getPropertyValue("--m");
  it("a Type chip carries the type marker of its icon, one without icon keeps the swatch; Priority swatches take the card badge's colours", async () => {
    const h = installHarness();
    const first = groups[0]!;
    const panel = PANEL({
      type: [
        {
          value: "Bug",
          label: "Bug",
          hidden: false,
          color: "#CC293D",
          icon: "icon_book",
          count: 3,
        },
        { value: "Chore", label: "Chore", hidden: false, color: "#009CCC", count: 1 },
      ],
      priority: [
        { value: "1", label: "P1", hidden: false, count: 1 },
        { value: "2", label: "P2", hidden: false, count: 1 },
        { value: "3", label: "P3", hidden: false, count: 1 },
        { value: "none", label: "None", hidden: false, count: 1, hollow: true },
      ],
    });
    await mount(
      h,
      sidebar([first], { work: { groups: [first], filters: panel, hiddenByFilters: 0 } }),
    );
    await userEvent.click(funnel());
    await showGroup("Type");
    const bug = chip("Bug");
    expect(bug.querySelector('[role="img"][aria-label="Bug"]')).not.toBeNull();
    expect(chip("Chore").querySelector('[role="img"]')).toBeNull();
    expect(chip("Chore").querySelector("span[class*='sw']")).not.toBeNull();
    await showGroup("Priority");
    expect(m(chip("P1"))).toBe("var(--danger)");
    expect(m(chip("P2"))).toBe("var(--warning)");
    expect(m(chip("P3"))).toBe("var(--fg-muted)");
    expect(m(chip("None"))).toBe("var(--fg-subtle)");
    expect(chip("None").querySelector("span[class*='hollow']")).not.toBeNull();
    expect(chip("P1").querySelector("span[class*='hollow']")).toBeNull();
  });
});

describe("Work tab, 019 US1", () => {
  it("draws the cards in the host's order, not its own", async () => {
    const h = installHarness();
    const first = groups[0]!;
    const reversed = { ...first, cards: [...first.cards].reverse(), closed: [] };
    await mount(h, sidebar([reversed]));
    expect(cardIds()).toEqual(reversed.cards.map((c) => c.id));
    expect(reversed.cards.length).toBeGreaterThan(1);
  });

  it("hiding a PR chip posts the filter; the host's answer leaves the funnel at 1 and one line that opens the panel", async () => {
    const h = installHarness();
    const first = groups[0]!;
    const model = sidebar([first], {
      work: { groups: [first], filters: PANEL(), hiddenByFilters: 0 },
    });
    await mount(h, model);
    await userEvent.click(funnel());
    await showGroup("PR");
    await userEvent.click(chip("CI failed"));
    expect(posted(h, "setFilters").at(-1)).toEqual({
      type: "setFilters",
      filters: { ...NO_FILTERS, hiddenPrStatuses: ["ciFailed"] },
    });
    const hiddenPanel = PANEL();
    hiddenPanel.filters = { ...NO_FILTERS, hiddenPrStatuses: ["ciFailed"] };
    hiddenPanel.groups.prStatus[0]!.hidden = true;
    hiddenPanel.hiddenInUse = 1;
    const rest = { ...first, cards: first.cards.slice(1), hiddenCount: 1 };
    await act(async () =>
      h.send({
        type: "model",
        seq: 0,
        model: sidebar([rest], {
          work: { groups: [rest], filters: hiddenPanel, hiddenByFilters: 1 },
        }),
      }),
    );
    expect(cardIds()).not.toContain(first.cards[0]!.id);
    expect(funnel().getAttribute("aria-label")).toBe("Filters, 1 value hidden");
    expect(funnel().textContent).toBe("1");
    await userEvent.click(funnel()); // close the panel
    await userEvent.click(noteButton("1 hidden by filters")!);
    expect(funnel().getAttribute("aria-expanded")).toBe("true");
  });

  it("a sprint whose cards are all hidden says so with its own line, and the global line is not repeated", async () => {
    const h = installHarness();
    const [a, b] = groups as [GroupModel, GroupModel];
    const emptied = { ...a, cards: [], closed: [], hiddenCount: 5 };
    const shown = { ...b, hiddenCount: 2 };
    await mount(
      h,
      sidebar([emptied, shown], {
        work: { groups: [emptied, shown], filters: PANEL(), hiddenByFilters: 7 },
      }),
    );
    expect(document.body.textContent).toContain("Every card of this sprint is hidden by filters.");
    const lines = [...document.querySelectorAll("button")].filter((x) =>
      (x.textContent ?? "").endsWith("hidden by filters"),
    );
    expect(lines.map((x) => x.textContent)).toEqual(["5 hidden by filters", "2 hidden by filters"]);
    await userEvent.click(lines[0]!);
    expect(funnel().getAttribute("aria-expanded")).toBe("true");
  });

  it("no priority field: no Priority group; with values it is drawn", async () => {
    const h = installHarness();
    await mount(h, sidebar(groups, { work: { groups, filters: PANEL(), hiddenByFilters: 0 } }));
    await userEvent.click(funnel());
    const titles = () =>
      [...document.querySelectorAll("button[aria-expanded][aria-controls]")]
        .map((b) => b.querySelector("span:nth-of-type(2)")?.textContent)
        .filter(Boolean);
    expect(titles()).toContain("State");
    expect(titles()).not.toContain("Priority");
    const withPriority = PANEL({
      priority: [{ value: "1", label: "1", hidden: false, count: 2 }],
    });
    await act(async () =>
      h.send({
        type: "model",
        seq: 0,
        model: sidebar(groups, { work: { groups, filters: withPriority, hiddenByFilters: 0 } }),
      }),
    );
    expect(titles()).toContain("Priority");
  });

  it("State chips are the listed items' states, coloured by the process, the unlisted one last", async () => {
    const h = installHarness();
    await mount(h, sidebar(groups, { work: { groups, filters: PANEL(), hiddenByFilters: 0 } }));
    await userEvent.click(funnel());
    await showGroup("State");
    const state = document.querySelector('[role="group"][aria-label="State"]')!;
    const chips = [...state.querySelectorAll<HTMLElement>("button")];
    expect(chips.map((c) => c.textContent)).toEqual(["Active2", "Done1", "Old1"]);
    expect(chips[0]!.style.getPropertyValue("--m")).toBe("#007acc");
    expect(chips[1]!.style.getPropertyValue("--m")).toBe("#339933");
    expect(state.textContent).toContain("Not in the process");
    expect(state.textContent!.indexOf("Not in the process")).toBeLessThan(
      state.textContent!.indexOf("Old"),
    );
  });

  it("the toolbar sticks at the top and the current sprint header sticks under it", async () => {
    const h = installHarness();
    const first = groups[0]!;
    const many = Array.from({ length: 10 }, (_, i) =>
      first.cards.map((c) => ({ ...c, id: c.id + (i + 1) * 1000 })),
    ).flat();
    const tall = [{ ...first, cards: many }, groups[1]!];
    await mount(h, sidebar(tall));
    const toolbar = document.querySelector<HTMLElement>(".work-toolbar")!;
    expect(getComputedStyle(toolbar).position).toBe("sticky");
    const heads = [...document.querySelectorAll<HTMLElement>("[data-sticky]")];
    expect(heads).toHaveLength(2);
    expect(getComputedStyle(heads[0]!).position).toBe("sticky");
    const scrolled = scroller(heads[0]!) as HTMLElement;
    scrolled.scrollTop = 300;
    await vi.waitFor(() => expect(scrolled.scrollTop).toBeGreaterThan(100));
    expect(Math.round(toolbar.getBoundingClientRect().top)).toBeLessThanOrEqual(0);
    expect(Math.round(heads[0]!.getBoundingClientRect().top)).toBe(
      Math.round(toolbar.getBoundingClientRect().bottom),
    );
  });
});

describe("Work tab, 019 T015 sticky details (FR-015)", () => {
  const tallOf = (g: GroupModel, times = 10): GroupModel => ({
    ...g,
    cards: Array.from({ length: times }, (_, i) =>
      g.cards.map((c) => ({ ...c, id: c.id + (i + 1) * 1000 })),
    ).flat(),
  });
  const heads = () => [...document.querySelectorAll<HTMLElement>("[data-sticky]")];
  const toolbarEl = () => document.querySelector<HTMLElement>(".work-toolbar")!;
  const at = async (top: number) => {
    const sc = scroller(toolbarEl()) as HTMLElement;
    sc.scrollTop = top;
    await vi.waitFor(() => expect(Math.abs(sc.scrollTop - top)).toBeLessThan(2));
    await new Promise((r) => setTimeout(r, 120)); // the observer reports after the scroll
  };

  it.each([260, 300, 340])(
    "%i px: the stuck header sits at 44 px as on the board (toolbar 8 + 36, its gap as padding), and the resting layout is the one measured before",
    async (px) => {
      const h = installHarness();
      await mount(
        h,
        sidebar([tallOf(groups[0]!), tallOf(groups[1]!)], {
          work: {
            groups: [tallOf(groups[0]!), tallOf(groups[1]!)],
            filters: PANEL(),
            hiddenByFilters: 0,
          },
        }),
      );
      host!.style.width = `${px}px`;
      for (const open of [false, true]) {
        if (open !== (document.querySelector('[role="group"][aria-label="Filters"]') !== null))
          await userEvent.click(funnel());
        await new Promise((r) => setTimeout(r, 300));
        await at(0);
        const tb = toolbarEl();
        const css = getComputedStyle(tb);
        expect(css.marginBottom).toBe("0px");
        expect(css.paddingBottom).toBe("8px");
        // The toolbar's own box holds the gap, so offsetHeight is what the headers stick under.
        expect(tb.offsetHeight).toBe(open ? 231 : 44);
        // Resting layout, as measured before the gap became padding: first header and first card.
        expect(heads()[0]!.getBoundingClientRect().top).toBe(open ? 273 : 86); // the lane's 1 px border
        expect(
          document.querySelector('[role="treeitem"][data-density]')!.getBoundingClientRect().top,
        ).toBe(open ? 333 : 146);
        await at(300);
        await vi.waitFor(() => expect(heads()[0]!.hasAttribute("data-stuck")).toBe(true));
        expect(heads()[0]!.getBoundingClientRect().top).toBeCloseTo(
          tb.getBoundingClientRect().top + tb.getBoundingClientRect().height,
          1,
        );
        if (!open) expect(heads()[0]!.getBoundingClientRect().top).toBeCloseTo(44, 0);
      }
    },
  );

  it("data-stuck is absent at rest and set only while stuck; the dress (background, hairline, shadow) follows it", async () => {
    const h = installHarness();
    await mount(h, sidebar([tallOf(groups[0]!), tallOf(groups[1]!)]));
    const [a, b] = heads() as [HTMLElement, HTMLElement];
    for (const e of [a, b]) {
      expect(e.hasAttribute("data-stuck")).toBe(false);
      // The lane's tint (031), opaque so the cards never show through a stuck header.
      expect(getComputedStyle(e).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
      expect(getComputedStyle(e).boxShadow).toBe("none");
    }
    const tint = getComputedStyle(a).backgroundColor;
    await at(300);
    await vi.waitFor(() => expect(a.hasAttribute("data-stuck")).toBe(true));
    expect(b.hasAttribute("data-stuck")).toBe(false);
    const css = getComputedStyle(a);
    expect(css.backgroundColor).toBe(tint);
    expect(css.boxShadow).not.toBe("none");
    // The card shadow (0 1px 2px) and the hairline (0 1px 0, no blur) are both there.
    expect(css.boxShadow).toMatch(/0px 1px 2px 0px/);
    expect(css.boxShadow).toMatch(/0px 1px 0px 0px/);
    // 1 px of background above the header, under the toolbar: covers the seam a fractional device
    // pixel ratio can leave between them (measured with Playwright at 1.25 and 1.5; the test browser's
    // ratio is 1, so only the rule is pinned here).
    expect(css.boxShadow).toMatch(/0px -1px 0px 0px/);
    // The toolbar has no shadow; while stuck its ::before overlaps it by 1 px on every side.
    const barEl = document.querySelector(".work-toolbar")!;
    expect(getComputedStyle(barEl).boxShadow).toBe("none");
    const before = getComputedStyle(barEl, "::before");
    expect(before.content).not.toBe("none");
    for (const side of ["top", "left", "right", "bottom"] as const) {
      expect(before[side]).toBe("-1px");
    }
    await at(0);
    await vi.waitFor(() => expect(a.hasAttribute("data-stuck")).toBe(false));
    expect(getComputedStyle(a).boxShadow).toBe("none");
    expect(getComputedStyle(a).backgroundColor).toBe(tint);
    expect(getComputedStyle(barEl, "::before").content).toBe("none");
  });

  it("a jump over the sentinel, a jump back and a taller toolbar are all seen (stuck follows the positions)", async () => {
    const h = installHarness();
    const tall = [tallOf(groups[0]!, 40), tallOf(groups[1]!, 40)];
    await mount(
      h,
      sidebar(tall, {
        work: { groups: tall, filters: PANEL(), hiddenByFilters: 0 },
      }),
    );
    const [a, b] = heads() as [HTMLElement, HTMLElement];
    const stuck = () => [a, b].map((e) => e.hasAttribute("data-stuck"));
    const sc = scroller(toolbarEl()) as HTMLElement;
    const liB = b.closest<HTMLElement>('[role="treeitem"]')!;
    await new Promise((r) => setTimeout(r, 200));
    // One jump from the top past both sprints' places.
    const far = sc.scrollTop + liB.getBoundingClientRect().top + 60;
    sc.scrollTop = far;
    await vi.waitFor(() => expect(stuck()).toEqual([true, true]));
    // One jump back to the top.
    sc.scrollTop = 0;
    await vi.waitFor(() => expect(stuck()).toEqual([false, false]));
    // The filter panel opens and closes while the first header is stuck: it stays stuck, under the taller toolbar.
    sc.scrollTop = 300;
    await vi.waitFor(() => expect(stuck()).toEqual([true, false]));
    const under = () =>
      Math.round(a.getBoundingClientRect().top) ===
      Math.round(toolbarEl().getBoundingClientRect().bottom);
    const closedH = toolbarEl().offsetHeight;
    await userEvent.click(funnel());
    await vi.waitFor(() => expect(toolbarEl().offsetHeight).toBeGreaterThan(closedH + 20));
    await vi.waitFor(() => expect(under()).toBe(true));
    expect(stuck()).toEqual([true, false]);
    await userEvent.click(funnel());
    await vi.waitFor(() => expect(toolbarEl().offsetHeight).toBe(closedH));
    await vi.waitFor(() => expect(under()).toBe(true));
    expect(stuck()).toEqual([true, false]);
    // Back to the top: not stuck.
    sc.scrollTop = 0;
    await vi.waitFor(() => expect(stuck()).toEqual([false, false]));
  });

  it("a collapsed header sticks under the toolbar too", async () => {
    const h = installHarness();
    // A folded sprint has only its header and the working-on cards kept under it: it sticks over those.
    const sprint = groups[0]!;
    const here = { ...sprint.cards[0]!, workingOn: "here" as const };
    const wt = { ...sprint.cards[1]!, workingOn: "worktree" as const };
    const a = { ...sprint, cards: [wt, here], closed: [] };
    const b = tallOf(groups[1]!, 14);
    await mount(h, sidebar([a, b]));
    await userEvent.click(heads()[0]!.querySelector("[data-toggle]")!);
    await vi.waitFor(() =>
      expect(heads()[0]!.closest('[role="treeitem"]')!.getAttribute("aria-expanded")).toBe("false"),
    );
    const head = heads()[0]!;
    const li = head.closest<HTMLElement>('[role="treeitem"]')!;
    await new Promise((r) => setTimeout(r, 400));
    const natural = scroller(toolbarEl()) as HTMLElement;
    // Settle: put the sprint's place 12 px above the stick line (layout settles over a few frames;
    // the toolbar's own gap is padding now, so the page needs more than one step to get there).
    for (let i = 0; i < 5; i++) {
      natural.scrollTop +=
        li.getBoundingClientRect().top - toolbarEl().getBoundingClientRect().bottom + 12;
      await new Promise((r) => setTimeout(r, 150));
    }
    expect(li.getBoundingClientRect().top).toBeLessThan(toolbarEl().getBoundingClientRect().bottom);
    expect(Math.round(head.getBoundingClientRect().top)).toBe(
      Math.round(toolbarEl().getBoundingClientRect().bottom),
    );
    await vi.waitFor(() => expect(head.hasAttribute("data-stuck")).toBe(true));
    expect(li.textContent).toContain("2 cards hidden");
  });

  it("the next header pushes the current one up, then takes its place", async () => {
    const h = installHarness();
    await mount(h, sidebar([tallOf(groups[0]!), tallOf(groups[1]!)]));
    const [a, b] = heads() as [HTMLElement, HTMLElement];
    const liB = b.closest<HTMLElement>('[role="treeitem"]')!;
    const tb = () => Math.round(toolbarEl().getBoundingClientRect().bottom);
    const sc = scroller(toolbarEl()) as HTMLElement;
    // The stuck header is one line: measure that height.
    await at(300);
    await vi.waitFor(() => expect(a.hasAttribute("data-stuck")).toBe(true));
    const headH = a.getBoundingClientRect().height;
    // The next sprint's place is half a header below the stick line: the current header is half pushed up.
    // (the lanes are 10 px apart with a 1 px border, and the stuck header's margin keeps the lane's
    // height: the push starts that much later)
    const keep = parseFloat(getComputedStyle(a).marginBottom);
    await at(sc.scrollTop + liB.getBoundingClientRect().top - tb() - headH / 2 - 11 - keep);
    const ra = a.getBoundingClientRect();
    expect(ra.top).toBeLessThan(tb() - 4);
    expect(ra.top).toBeGreaterThan(tb() - headH);
    expect(Math.round(ra.bottom)).toBeLessThanOrEqual(Math.round(liB.getBoundingClientRect().top));
    expect(Math.round(b.getBoundingClientRect().top)).toBeGreaterThan(tb());
    // Past it: the next one is the one at the line, the first is out of the way.
    await at(sc.scrollTop + liB.getBoundingClientRect().top - tb() + 40);
    expect(Math.round(b.getBoundingClientRect().top)).toBe(tb());
    expect(Math.round(a.getBoundingClientRect().bottom)).toBeLessThanOrEqual(tb());
    await vi.waitFor(() => expect(b.hasAttribute("data-stuck")).toBe(true));
  });

  describe("folding a stuck header (board: a click on a stuck header folds its sprint and scrolls back to it)", () => {
    const line = () => Math.round(toolbarEl().getBoundingClientRect().bottom);
    const li = (i: number) => heads()[i]!.closest<HTMLElement>('[role="treeitem"]')!;
    const expandedOf = (i: number) => li(i).getAttribute("aria-expanded");
    const toggleOf = (i: number) => heads()[i]!.querySelector<HTMLElement>("[data-toggle]")!;
    const settle = () => new Promise((r) => setTimeout(r, 500)); // the fold animation and the observers
    const open = async () => {
      const h = installHarness();
      const third = tallOf(groups[0]!, 14);
      const more = {
        ...third,
        key: "sprint:third",
        cards: third.cards.map((c) => ({ ...c, id: c.id + 50000 })),
      };
      await mount(h, sidebar([tallOf(groups[0]!, 14), tallOf(groups[1]!, 14), more]));
      await new Promise((r) => setTimeout(r, 300));
    };

    it("a click on the stuck first header folds it and leaves its header right under the toolbar, in view", async () => {
      await open();
      await at(600);
      await vi.waitFor(() => expect(heads()[0]!.hasAttribute("data-stuck")).toBe(true));
      await userEvent.click(toggleOf(0));
      await vi.waitFor(() => expect(expandedOf(0)).toBe("false"));
      await settle();
      expect(Math.round(li(0).getBoundingClientRect().top)).toBe(line() - 1); // the lane's border
      expect(Math.round(heads()[0]!.getBoundingClientRect().top)).toBe(line());
      expect(heads()[0]!.getBoundingClientRect().bottom).toBeLessThan(window.innerHeight);
      // Unfolding again by a click does not scroll.
      const sc = scroller(toolbarEl()) as HTMLElement;
      const before = sc.scrollTop;
      await userEvent.click(toggleOf(0));
      await vi.waitFor(() => expect(expandedOf(0)).toBe("true"));
      await settle();
      expect(sc.scrollTop).toBe(before);
      expect(Math.round(heads()[0]!.getBoundingClientRect().top)).toBe(line());
    });

    it("the second sprint's stuck header folds to the line too, and the fold stays still while it animates", async () => {
      await open();
      const sc = scroller(toolbarEl()) as HTMLElement;
      await at(sc.scrollTop + li(1).getBoundingClientRect().top - line() + 700);
      await vi.waitFor(() => expect(heads()[1]!.hasAttribute("data-stuck")).toBe(true));
      await userEvent.click(toggleOf(1));
      // During the fold the header never leaves the line (no jump out and back).
      const tops: number[] = [];
      for (let i = 0; i < 12; i++) {
        tops.push(Math.round(heads()[1]!.getBoundingClientRect().top));
        await new Promise((r) => setTimeout(r, 30));
      }
      await vi.waitFor(() => expect(expandedOf(1)).toBe("false"));
      await settle();
      expect(Math.round(heads()[1]!.getBoundingClientRect().top)).toBe(line());
      expect(new Set(tops).size, `tops ${tops.join(",")}`).toBe(1);
      expect(tops[0]).toBe(line());
    });

    it("the keyboard folds the same way (ArrowLeft on the sprint row)", async () => {
      await open();
      await at(600);
      await vi.waitFor(() => expect(heads()[0]!.hasAttribute("data-stuck")).toBe(true));
      const row = li(0);
      row.focus();
      await userEvent.keyboard("{ArrowLeft}");
      await vi.waitFor(() => expect(expandedOf(0)).toBe("false"));
      await settle();
      expect(Math.round(heads()[0]!.getBoundingClientRect().top)).toBe(line());
    });

    it("a header at rest folds and unfolds without scrolling the page", async () => {
      await open();
      const sc = scroller(toolbarEl()) as HTMLElement;
      expect(sc.scrollTop).toBe(0);
      await userEvent.click(toggleOf(0));
      await vi.waitFor(() => expect(expandedOf(0)).toBe("false"));
      await settle();
      expect(sc.scrollTop).toBe(0);
      await userEvent.click(toggleOf(0));
      await vi.waitFor(() => expect(expandedOf(0)).toBe("true"));
      await settle();
      expect(sc.scrollTop).toBe(0);
      // Scrolled, but the second header is not stuck yet: its fold does not move the page either.
      await at(sc.scrollTop + li(1).getBoundingClientRect().top - line() - 150);
      const top = sc.scrollTop;
      expect(heads()[1]!.hasAttribute("data-stuck")).toBe(false);
      await userEvent.click(toggleOf(1));
      await vi.waitFor(() => expect(expandedOf(1)).toBe("false"));
      await settle();
      expect(sc.scrollTop).toBe(top);
    });
  });

  it("layers: toolbar 3 over header 2 over cards; the stuck header has no transition or animation", async () => {
    const h = installHarness();
    await mount(
      h,
      sidebar([tallOf(groups[0]!), groups[1]!], {
        work: { groups, filters: PANEL(), hiddenByFilters: 0 },
      }),
    );
    await userEvent.click(funnel());
    const z = (e: Element) => getComputedStyle(e).zIndex;
    expect(z(toolbarEl())).toBe("3");
    expect(
      toolbarEl().contains(document.querySelector('[role="group"][aria-label="Filters"]')),
    ).toBe(true);
    expect(z(heads()[0]!)).toBe("2");
    for (const card of document.querySelectorAll('[role="treeitem"][data-density]')) {
      const v = z(card);
      expect(v === "auto" || Number(v) < 2, `card z-index ${v}`).toBe(true);
    }
    await at(300);
    await vi.waitFor(() => expect(heads()[0]!.hasAttribute("data-stuck")).toBe(true));
    for (const e of [heads()[0]!, heads()[0]!.firstElementChild!]) {
      const css = getComputedStyle(e);
      expect(css.transitionDuration.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
      expect(css.animationName).toBe("none");
    }
  });
});

describe("stuck toolbar and Retry focus (019 review)", () => {
  it.each([false, true])(
    "340 px, scrolled, filter panel open %s: the toolbar is on top of the sprint header and cards at its own rect",
    async (panelOpen) => {
      const h = installHarness();
      const first = groups[0]!;
      const many = Array.from({ length: 10 }, (_, i) =>
        first.cards.map((c) => ({ ...c, id: c.id + (i + 1) * 1000 })),
      ).flat();
      const tall = [{ ...first, cards: many }, groups[1]!];
      await mount(
        h,
        sidebar(tall, { work: { groups: tall, filters: PANEL(), hiddenByFilters: 0 } }),
      );
      host!.style.width = "340px";
      if (panelOpen) await userEvent.click(funnel());
      const toolbar = document.querySelector<HTMLElement>(".work-toolbar")!;
      const scrolled = scroller(toolbar) as HTMLElement;
      scrolled.scrollTop = 400;
      await vi.waitFor(() => expect(scrolled.scrollTop).toBeGreaterThan(100));
      await vi.waitFor(() =>
        expect(Math.round(toolbar.getBoundingClientRect().top)).toBeLessThanOrEqual(0),
      );
      const r = toolbar.getBoundingClientRect();
      const x = r.left + r.width / 2;
      // Down the toolbar's own rect: nothing of a header or card shows through.
      for (const y of [r.top + 2, r.top + r.height / 2, r.bottom - 2]) {
        if (y < 0) continue;
        const hit = document.elementFromPoint(x, y)!;
        expect(toolbar.contains(hit), `${hit.tagName}.${hit.className} at y=${Math.round(y)}`).toBe(
          true,
        );
      }
    },
  );

  it("real Tab focus on Retry shows a visible outline", async () => {
    await mount(installHarness(), SLICE_B({ missing: ["reviews"] }));
    const retry = [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "Retry",
    )!;
    for (let i = 0; i < 30 && document.activeElement !== retry; i++)
      await userEvent.keyboard("{Tab}");
    expect(document.activeElement).toBe(retry);
    const css = getComputedStyle(retry);
    const ring =
      css.boxShadow !== "none" || (css.outlineStyle !== "none" && parseFloat(css.outlineWidth) > 0);
    expect(ring, `box-shadow: ${css.boxShadow}; outline: ${css.outline}`).toBe(true);
  });
});

// ---- 019 US2: what you are working on stays listed (T020) ------------------------------------

describe("Work tab, 019 US2", () => {
  const sprint = groups[0]!;
  const here = { ...sprint.cards[0]!, workingOn: "here" as const };
  const wt = { ...sprint.cards[1]!, workingOn: "worktree" as const };
  const other = sprint.cards.slice(2, 4);
  const listed = (g: GroupModel) => sidebar([g], { work: { groups: [g], hiddenByFilters: 0 } });
  const kept = {
    ...sprint,
    cards: [wt, ...other, here],
    closed: [],
  };

  it("a here item whose state the filter hides is still listed (scenario 1)", async () => {
    await mount(installHarness(), listed({ ...kept, cards: [here] }));
    expect(cardIds()).toEqual([here.id]);
    expect(document.querySelector(`[data-id="${here.id}"]`)).not.toBeNull();
  });

  it("without the exemption the host sends no such card: it is gone", async () => {
    await mount(installHarness(), listed({ ...sprint, cards: other, closed: [], hiddenCount: 1 }));
    expect(cardIds()).not.toContain(here.id);
  });

  it("a folded group hides every card, working-on ones too, and says how many (031 FR-009)", async () => {
    const h = installHarness();
    await mount(h, listed(kept));
    expect(cardIds()).toEqual([wt.id, ...other.map((c) => c.id), here.id]);
    const head = document.querySelector<HTMLElement>('[role="treeitem"][aria-level="1"]')!;
    const n = kept.cards.length + kept.closed.length;
    await userEvent.click(head.querySelector("[data-toggle]")!);
    await vi.waitFor(() => expect(cardIds()).toEqual([]));
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(head.textContent).toContain(`${n} cards hidden`);
    await userEvent.click(head.querySelector("[data-toggle]")!);
    await vi.waitFor(() => expect(cardIds()).toContain(here.id));
    expect(head.textContent).not.toContain("cards hidden");
  });

  it("Space, ArrowLeft and ArrowRight on the sprint row fold and unfold it (031 FR-009)", async () => {
    await mount(installHarness(), listed(kept));
    const head = document.querySelector<HTMLElement>('[role="treeitem"][aria-level="1"]')!;
    head.focus();
    await userEvent.keyboard("{ArrowLeft}");
    await vi.waitFor(() => expect(head.getAttribute("aria-expanded")).toBe("false"));
    await userEvent.keyboard("{ArrowRight}");
    await vi.waitFor(() => expect(head.getAttribute("aria-expanded")).toBe("true"));
    await userEvent.keyboard(" ");
    await vi.waitFor(() => expect(head.getAttribute("aria-expanded")).toBe("false"));
    await userEvent.keyboard(" ");
    await vi.waitFor(() => expect(head.getAttribute("aria-expanded")).toBe("true"));
  });

  it("a folded group of no card lists none and says nothing", async () => {
    await mount(installHarness(), listed({ ...sprint, cards: other, closed: [] }));
    const head = document.querySelector<HTMLElement>('[role="treeitem"][aria-level="1"]')!;
    await userEvent.click(head.querySelector("[data-toggle]")!);
    await vi.waitFor(() => expect(cardIds()).toEqual([]));
  });
});

// ---- 019 US3, 031: Collapse and Expand -----------------------------------------------------

describe("Collapse and Expand (019 US3, 031 FR-011)", () => {
  const hasTasks = (c: CardModel) =>
    (c.card?.tasks ? c.card.tasks.todo + c.card.tasks.doing + c.card.tasks.done : 0) > 0;
  const one = groups.flatMap((g) => [...g.cards, ...g.closed]).filter(hasTasks)[0]!;
  // Two cards with tasks: the design data's, and a copy of it under another id.
  const copy: CardModel = {
    ...one,
    id: 990,
    card: { ...one.card!, workItem: 990, id: "990", key: "990" },
  };
  const tasked = [one, copy];
  const bare = (c: CardModel): CardModel => {
    const { tasks: _t, ...rest } = c;
    return { ...rest, card: { ...c.card!, tasks: undefined, fold: [] } } as CardModel;
  };
  const listOf = (id: number) => document.querySelector(`[data-id="${id}"] [data-fold]`);
  const levels = () => [
    ...document.querySelectorAll<HTMLButtonElement>(".work-toolbar__levels button"),
  ];
  const collapseAll = () => levels()[0]!;
  const expandAll = () => levels()[1]!;
  const labels = () => [
    collapseAll().getAttribute("aria-label"),
    expandAll().getAttribute("aria-label"),
  ];
  const openIds = () =>
    tasked.filter((c) => listOf(c.id) !== null && document.querySelector(`[data-id="${c.id}"]`));
  const noTasks = sidebar(
    groups.map((g) => ({ ...g, cards: g.cards.map(bare), closed: g.closed.map(bare) })),
  );
  const withCopy = sidebar(
    groups.map((g, i) => (i === 0 ? { ...g, cards: [...g.cards, copy] } : g)),
    {
      work: {
        groups: groups.map((g, i) => (i === 0 ? { ...g, cards: [...g.cards, copy] } : g)),
        hiddenByFilters: 0,
      },
    },
  );

  it("scenario 1: Expand all tasks opens every list; a folded card hides its list until unfolded", async () => {
    const h = installHarness();
    await mount(h, withCopy);
    expect(openIds()).toHaveLength(0);
    await userEvent.click(expandAll());
    const shown = tasked.filter((c) => document.querySelector(`[data-id="${c.id}"]`));
    await vi.waitFor(() => expect(shown.every((c) => listOf(c.id) !== null)).toBe(true));
    const id = shown[0]!.id;
    await act(async () =>
      document.querySelector<HTMLElement>(`[data-id="${id}"] [data-card-head]`)!.click(),
    );
    expect(document.querySelector(`[data-id="${id}"]`)!.getAttribute("data-density")).toBe(
      "compact",
    );
    expect(listOf(id)).toBeNull();
    await act(async () => document.querySelector<HTMLElement>(`[data-id="${id}"]`)!.click());
    await vi.waitFor(() => expect(listOf(id)).not.toBeNull());
  });

  it("scenario 2: Collapse all tasks closes them; one opened afterwards is remembered", async () => {
    const h = installHarness();
    await mount(h, withCopy);
    await userEvent.click(expandAll());
    await userEvent.click(collapseAll());
    await vi.waitFor(() => expect(tasked.filter((c) => listOf(c.id))).toHaveLength(0));
    const id = tasked[0]!.id;
    await userEvent.click(
      document.querySelector<HTMLButtonElement>(`[data-id="${id}"] [data-tasks] button`)!,
    );
    await vi.waitFor(() => expect(listOf(id)).not.toBeNull());
    await act(async () => root!.unmount());
    host!.remove();
    await mount(installHarness("dark", h.saved()), withCopy);
    await vi.waitFor(() => expect(listOf(id)).not.toBeNull());
    expect(tasked.filter((c) => c.id !== id && listOf(c.id))).toHaveLength(0);
  });

  it("SC-004: the lists are still open after a reload", async () => {
    const h = installHarness();
    await mount(h, withCopy);
    await userEvent.click(expandAll());
    await act(async () => root!.unmount());
    host!.remove();
    await mount(installHarness("dark", h.saved()), withCopy);
    await vi.waitFor(() => expect(listOf(tasked[0]!.id)).not.toBeNull());
  });

  it("Collapse goes tasks, cards, sprints; Expand goes sprints, cards, tasks; the labels say the next step", async () => {
    await mount(installHarness(), withCopy);
    expect(labels()).toEqual(["Collapse all cards", "Expand all tasks"]);
    await userEvent.click(expandAll());
    expect(labels()).toEqual(["Collapse all tasks", "Expand all"]);
    expect(expandAll().disabled).toBe(true);
    await userEvent.click(collapseAll());
    expect(labels()).toEqual(["Collapse all cards", "Expand all tasks"]);
    await userEvent.click(collapseAll());
    expect(labels()).toEqual(["Collapse all sprints", "Expand all cards"]);
    const cards = [...document.querySelectorAll<HTMLElement>("[data-id][data-density]")];
    expect(cards.every((c) => c.dataset["density"] === "compact")).toBe(true);
    await userEvent.click(collapseAll());
    expect(labels()).toEqual(["Collapse all", "Expand all sprints"]);
    expect(collapseAll().disabled).toBe(true);
    await userEvent.click(expandAll());
    expect(labels()).toEqual(["Collapse all sprints", "Expand all cards"]);
    await userEvent.click(expandAll());
    expect(labels()).toEqual(["Collapse all cards", "Expand all tasks"]);
  });

  it("each press is one state change: every card folds in the same frame", async () => {
    const h = installHarness();
    await mount(h, withCopy);
    await userEvent.click(collapseAll());
    const cards = [...document.querySelectorAll<HTMLElement>("[data-id][data-density]")];
    expect(cards.length).toBeGreaterThan(4);
    expect(cards.every((c) => c.dataset["density"] === "compact")).toBe(true);
    expect((h.saved() as { compact?: number[] }).compact).toContain(24);
  });

  it("closing animations carry no delay, so a bulk fold moves everything together", () => {
    const row = { index: 6, reduce: false };
    for (const v of [CHILD_ENTER, FOLD_ROW, CHILD_LANE]) {
      const exit = (v["exit"] as (c: typeof row) => { transition?: { delay?: number } })(row);
      expect(exit.transition?.delay ?? 0).toBe(0);
    }
    expect((FOLD.transition as { delay?: number }).delay ?? 0).toBe(0);
  });

  it("Expand all is disabled with no folded sprint, compact card or list to open", async () => {
    await mount(installHarness(), noTasks);
    expect(expandAll().disabled).toBe(true);
    expect(expandAll().getAttribute("aria-label")).toBe("Expand all");
  });

  it("both are disabled with no card listed, and enabled otherwise", async () => {
    const h = installHarness();
    await mount(h, withCopy);
    expect(collapseAll().disabled).toBe(false);
    expect(expandAll().disabled).toBe(false);
    await act(async () =>
      h.send({
        type: "model",
        seq: 0,
        model: sidebar([], { work: { groups: [], hiddenByFilters: 0 } }),
      }),
    );
    expect(labels()).toEqual(["Collapse all", "Expand all"]);
    expect(collapseAll().disabled).toBe(true);
    expect(expandAll().disabled).toBe(true);
  });

  it.each([250, 260, 340])("both buttons are visible at %i px", async (px) => {
    await mount(installHarness(), withCopy);
    host!.style.width = `${px}px`;
    for (const b of levels()) {
      await vi.waitFor(() => {
        const r = b.getBoundingClientRect();
        expect(r.width).toBeGreaterThan(0);
        expect(r.right).toBeLessThanOrEqual(px);
      });
    }
  });
});

// ---- Canvas v208: the linked work items of a PR card, at 260 px and by keyboard ----------------

describe("linked work items on a PR card (canvas v208)", () => {
  afterEach(parkPointer);
  const ITEM = { name: "Product Backlog Item", color: "#0078d4", icon: "" };
  const STATE = { name: "Committed", category: "InProgress" as const };
  const FOUR = [24, 31, 33, 35];
  const linkedModel = (): SidebarViewModel => {
    const m = SLICE_B();
    const card = { ...REQ, card: { ...REQ.card, workItems: FOUR } };
    return {
      ...m,
      prs: { ...m.prs!, reviews: { title: "Waiting for your review", cards: [card, OPT] } },
      linked: Object.fromEntries(
        FOUR.map((id) => [id, { id, title: `Linked item ${id}`, type: ITEM, state: STATE }]),
      ),
    };
  };
  const prCard = () => document.querySelector<HTMLElement>(`[data-pr-key="${REQ.key}"]`)!;
  const pill = () => prCard().querySelector<HTMLElement>("[data-hover-trigger=more] button")!;
  const list = () => document.querySelector<HTMLElement>("[data-more-linked]");
  const enter = (el: Element) =>
    act(async () => {
      el.dispatchEvent(
        new PointerEvent("pointerover", {
          bubbles: true,
          pointerType: "mouse",
          relatedTarget: document.body,
        }),
      );
    });
  const wait = { timeout: 3000 };

  for (const px of [260, 300]) {
    it(`at ${px} px: the +N list opens on click and on hover`, async () => {
      const h = installHarness("dark", { tab: "prs", folds: {} });
      await mount(h, linkedModel());
      host!.style.width = `${px}px`;
      await new Promise((r) => setTimeout(r, 100));
      expect(pill().textContent).toBe("+2");
      await userEvent.click(pill());
      await vi.waitFor(() => expect(list()).not.toBeNull(), wait);
      await userEvent.keyboard("{Escape}");
      await vi.waitFor(() => expect(list()).toBeNull(), wait);
      await enter(pill());
      await vi.waitFor(() => expect(list()).not.toBeNull(), wait);
    });
  }

  it("at 260 px the linked badges open no hover card; at 300 px they do", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    await mount(h, linkedModel());
    const trigger = () => prCard().querySelector<HTMLElement>("[data-hover-trigger='24']")!;
    const card = () => document.querySelector('[role="dialog"][aria-label^="#24"]');
    host!.style.width = "260px";
    await new Promise((r) => setTimeout(r, 100));
    await enter(trigger());
    await new Promise((r) => setTimeout(r, 900));
    expect(card()).toBeNull();
    host!.style.width = "300px";
    await new Promise((r) => setTimeout(r, 100));
    await enter(trigger());
    await vi.waitFor(() => expect(card()).not.toBeNull(), wait);
  });

  it("keyboard: → reaches the pill and opens the list, ↓ the first row, Enter opens Details, Escape closes it for good", async () => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    await mount(h, linkedModel());
    prCard().focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(document.activeElement).toBe(pill());
    await vi.waitFor(() => expect(list()).not.toBeNull(), wait);
    await userEvent.keyboard("{ArrowDown}");
    const rows = [...document.querySelectorAll<HTMLElement>("[data-more-row]")];
    expect(document.activeElement).toBe(rows[0]);
    await userEvent.keyboard("{Enter}");
    expect(h.posted).toContainEqual({ type: "openDetails", id: 33 });
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement).toBe(pill());
    await vi.waitFor(() => expect(list()).toBeNull(), wait);
    await new Promise((r) => setTimeout(r, 600));
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(pill());
  });
});

// ---- 020 US1: Next on the cards of my pull requests ------------------------------------------

describe("Next on my pull request cards (020 US1)", () => {
  const BUILD = "0609b952-1397-4640-95ec-e00a01b2c241";
  const REVIEWERS = "fa4e907d-c16b-4a4c-9dfa-4906e5d171dd";
  const evaluation = (type: string, status: string): PolicyEvaluation => ({
    evaluationId: type + status,
    status,
    configuration: { isEnabled: true, isBlocking: true, type: { id: type } },
  });
  const answer = (id: number, extra: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
    pullRequestId: id,
    repository: { id: "repo", name: "playground" },
    status: "active",
    title: `Pull request ${id}`,
    createdBy: { id: "me", displayName: "You" },
    creationDate: "2026-11-12T10:00:00Z",
    sourceRefName: `refs/heads/feature/${id}`,
    targetRefName: "refs/heads/main",
    mergeStatus: "succeeded",
    reviewers: [{ id: "u2", displayName: "User 2", vote: 10 }],
    ...extra,
  });
  const cardsOf = (list: [PullRequestAnswer, PolicyEvaluation[] | undefined][]) =>
    mineCards(
      list.map(([pr, evaluations]) =>
        toFact(pr, evaluations ? { evaluations, threads: [] } : undefined, "me", []),
      ),
      { meId: "me", now: Date.parse("2026-11-15T10:00:00Z") },
    );
  const show = async (cards: PullRequestCardModel[]) => {
    const h = installHarness("dark", { tab: "prs", folds: {} });
    const model = SLICE_B();
    await mount(h, {
      ...model,
      prs: { ...model.prs!, mine: { title: "My pull requests", cards } },
    });
  };
  const nextOf = (id: number) =>
    document.querySelector(`[data-box="mine"] [data-pr="${id}"] [data-next]`)?.textContent ?? null;

  it("scenario 1: a draft with conflicts starts with publishing it", async () => {
    const draft = answer(1, { isDraft: true, mergeStatus: "conflicts", reviewers: [] });
    await show(cardsOf([[draft, [evaluation(BUILD, "queued")]]]));
    expect(nextOf(1)).toMatch(/^NextPublish the draft · Resolve the conflicts/);
  });

  it("scenarios 2 and 3: every blocking policy satisfied, or the policies unknown: no Next line", async () => {
    await show(
      cardsOf([
        [answer(2), [evaluation(BUILD, "approved"), evaluation(REVIEWERS, "approved")]],
        [answer(3), undefined],
      ]),
    );
    expect(document.querySelectorAll('[data-box="mine"] [data-pr]')).toHaveLength(2);
    expect(document.querySelector("[data-next]")).toBeNull();
  });

  it("scenario 4: failed first, then ready, then the draft; the Next line is amber when it is mine to move", async () => {
    const failed = answer(30, { reviewers: [{ id: "u2", displayName: "User 2", vote: -5 }] });
    const ready = answer(20);
    const draft = answer(10, { isDraft: true });
    await show(
      cardsOf([
        [draft, [evaluation(BUILD, "queued")]],
        [ready, [evaluation(BUILD, "approved"), evaluation(REVIEWERS, "approved")]],
        [failed, [evaluation(BUILD, "rejected")]],
      ]),
    );
    expect(
      [...document.querySelectorAll('[data-box="mine"] [data-pr]')].map((c) =>
        c.getAttribute("data-pr"),
      ),
    ).toEqual(["30", "20", "10"]);
    expect(nextOf(30)).toBe("NextAnswer User 2's feedback · Fix the build");
    expect(nextOf(20)).toBeNull();
    const text = document.querySelector(
      `[data-box="mine"] [data-pr="30"] [data-next] span:last-child`,
    )!;
    expect(getComputedStyle(text).color).not.toBe(
      getComputedStyle(
        document.querySelector(`[data-box="mine"] [data-pr="10"] [data-next] span:last-child`)!,
      ).color,
    );
  });
});

// ---- 020 US2: Restart merge and Retarget notes ----------------------------------------------

describe("Behind and Retarget notes (020 US2)", () => {
  const base = (id: number, extra: Partial<PullRequestCardModel> = {}): PullRequestCardModel => ({
    ...mineCards(
      [
        toFact(
          {
            pullRequestId: id,
            repository: { id: "repo", name: "playground" },
            status: "active",
            title: `Pull request ${id}`,
            createdBy: { id: "me", displayName: "You" },
            creationDate: "2026-11-12T10:00:00Z",
            sourceRefName: `refs/heads/feature/${id}`,
            targetRefName: "refs/heads/main",
            mergeStatus: "succeeded",
            reviewers: [{ id: "u2", displayName: "User 2", vote: 10 }],
          },
          undefined,
          "me",
          [],
        ),
      ],
      { meId: "me", now: Date.parse("2026-11-15T10:00:00Z") },
    )[0]!,
    ...extra,
  });
  const wait = { timeout: 3000 };
  let h: Harness;
  const show = async (cards: PullRequestCardModel[]) => {
    h = installHarness("dark", { tab: "prs", folds: {} });
    const model = SLICE_B();
    await mount(h, {
      ...model,
      prs: { ...model.prs!, mine: { title: "My pull requests", cards } },
    });
  };
  const note = (id: number, kind: "behind" | "retarget") =>
    document.querySelector<HTMLElement>(`[data-pr="${id}"] [data-fix="${kind}"]`);
  const write = (
    key: string,
    action: "restartMerge" | "retarget",
    state: string,
    message?: string,
  ) =>
    act(() => {
      h.send({ type: "prWrite", key, action, state, ...(message ? { message } : {}) });
    });
  const BEHIND = { count: 3, target: "main" };

  it("scenario 1: a PR in conflict has no behind note (the host sends none)", async () => {
    await show([base(1, {}), base(2, { behind: BEHIND })]);
    expect(note(1, "behind")).toBeNull();
    expect(note(2, "behind")?.textContent).toContain("3 commits behind main");
    expect(note(2, "behind")?.querySelector("[data-behind-text]")?.getAttribute("title")).toBe(
      "Conflicts only show after a new merge",
    );
    expect(note(2, "behind")?.querySelector("button")?.textContent).toBe("Restart merge");
  });

  it("says commit for one", async () => {
    await show([base(1, { behind: { count: 1, target: "main" } })]);
    expect(note(1, "behind")?.textContent).toContain("1 commit behind main");
  });

  it("Restart merge and Retarget send their messages", async () => {
    const a = base(1, { behind: BEHIND });
    const b = base(2, { retarget: { kind: "gone", target: "feature/old-api", base: "main" } });
    await show([a, b]);
    expect(note(2, "retarget")?.textContent).toContain(
      "Its target feature/old-api no longer exists",
    );
    await userEvent.click(note(1, "behind")!.querySelector("button")!);
    expect(h.posted).toContainEqual({ type: "restartMerge", key: a.key });
    await userEvent.click(note(2, "retarget")!.querySelector("button")!);
    expect(h.posted).toContainEqual({ type: "retarget", key: b.key });
    expect(note(2, "retarget")?.querySelector("button")?.textContent).toBe("Retarget to main");
  });

  it("busy replaces the button, refused says why and keeps it", async () => {
    const a = base(1, { retarget: { kind: "merged", target: "x", byPr: 41, base: "main" } });
    await show([a]);
    write(a.key, "retarget", "busy");
    await vi.waitFor(() => expect(note(1, "retarget")?.querySelector("button")).toBeNull(), wait);
    expect(note(1, "retarget")?.textContent).toContain("Retargeting to main…");
    write(a.key, "retarget", "refused", "Not retargeted: its target is now release/2.");
    await vi.waitFor(
      () => expect(note(1, "retarget")?.querySelector("button")).not.toBeNull(),
      wait,
    );
    expect(note(1, "retarget")?.textContent).toContain(
      "Not retargeted: its target is now release/2.",
    );
  });

  it("the behind note stays after done", async () => {
    const a = base(1, { behind: BEHIND });
    await show([a]);
    write(a.key, "restartMerge", "busy");
    await vi.waitFor(() => expect(note(1, "behind")?.hasAttribute("data-busy")).toBe(true), wait);
    write(a.key, "restartMerge", "done");
    await vi.waitFor(() => expect(note(1, "behind")?.hasAttribute("data-busy")).toBe(false), wait);
    expect(note(1, "behind")?.querySelector("button")?.textContent).toBe("Restart merge");
  });
});
