import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { PlanItem, PlannerHostMessage, PlannerModel } from "../plannerProtocol.ts";
import { App } from "./App.tsx";
import { ONE_CADENCE, planModelMessage, planModelOf, TODAY } from "./fixtures.ts";

// Find on the Release planner in a real browser (042 US1).

let root: Root | undefined;
let host: HTMLDivElement | undefined;

const ANA = { key: "ana", name: "Ana Núñez" };

/** Three items named "zebra"; 104 is Ana's and late, 204 is Ana's; 203 is finished and has no sprint. */
const change: Record<number, Partial<PlanItem>> = {
  104: { title: "Zebra crossing", assignee: ANA, badges: ["late"] },
  105: { title: "Zebra stripes" },
  204: { title: "Zebra herd", assignee: ANA },
  203: { category: "Completed" },
};
const model = planModelOf(ONE_CADENCE);
const items = model.plan.items.map((item) => {
  const next = { ...item, ...change[item.id] };
  if (item.id === 203) delete next.span;
  return next;
});
const plan = (changed: readonly PlanItem[] = items): PlannerHostMessage[] => [
  { type: "loading", loading: false },
  planModelMessage({ ...model, plan: { ...model.plan, items: [...changed] } } as PlannerModel),
];

/** The same, with #104 the only late item. */
const oneLate = plan(items.map((i) => (i.id === 104 ? i : { ...i, badges: [] })));

const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));
async function until(check: () => void): Promise<void> {
  for (let tries = 0; ; tries++) {
    try {
      check();
      return;
    } catch (error) {
      if (tries > 80) throw error;
      await wait(25);
    }
  }
}

async function mount(h: Harness, height = 700, messages = plan()) {
  host = document.createElement("div");
  host.style.width = "1200px";
  host.style.height = `${String(height)}px`;
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App today={TODAY} />));
  for (const m of messages) await act(async () => h.send(m));
}
async function unmount() {
  await act(async () => root?.unmount());
  host?.remove();
}
afterEach(unmount);

const q = (selector: string) => host!.querySelector<HTMLElement>(selector);
const box = () => q('input[aria-label="Find a work item by id, title or person"]')!;
const status = () => q('[role="search"] [role="status"]')!.textContent;
const area = () => q(".pl-scroll")!;
const card = (id: number) => q(`.pl-scroll [data-id="${String(id)}"]`);
const lit = () =>
  [...host!.querySelectorAll<HTMLElement>('.pl-scroll [data-tip="item"][data-lit]')].map((el) =>
    Number(el.dataset["id"]),
  );
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
};
const type = async (text: string) => {
  await act(async () => userEvent.fill(box(), text));
  await wait(250);
};
const press = async (key: string) => act(async () => userEvent.type(box(), key));
const lane = (team: string) => q(`[data-lane="${team}"]`)!;
const laneToggle = (team: string) => lane(team).querySelector<HTMLElement>("button[aria-expanded]");
const filterButton = () => q('button[aria-label="Choose filters"]') as HTMLButtonElement;
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const row = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"] [role="checkbox"]')].find((el) =>
    (el.closest("label") ?? el.parentElement)?.textContent?.toLowerCase().includes(name),
  );
/** Opens the values of a property, from wherever the panel is. */
const openProperty = async (property: string) => {
  if (!dialog()) await click(filterButton());
  if (dialog()!.getAttribute("aria-label") === `Filter by ${property}`) return;
  const back = dialog()!.querySelector('button[aria-label="All properties"]');
  if (back) await click(back);
  await click(
    [...dialog()!.querySelectorAll("[data-property]")].find((el) =>
      el.textContent?.startsWith(property),
    ),
  );
};
const tick = async (name: string, property = "Badges") => {
  await openProperty(property);
  await click(row(name.toLowerCase()));
};
const inList = (name: string) =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find(
    (b) => (b.ariaLabel ?? b.textContent) === name,
  );
/** What the bar says is filtered; undefined with nothing. */
const filterName = () =>
  q('[role="search"] button[aria-label^="Filtered by"]')?.getAttribute("aria-label");
/** The list of properties, from wherever the panel is. */
const openList = async () => {
  if (!dialog()) await click(filterButton());
  const back = dialog()!.querySelector('button[aria-label="All properties"]');
  if (back) await click(back);
};

describe("find on the Release planner (042 US1)", () => {
  it("opens and lights a PBI by its id without scrolling, walks to it, and keeps what it opened", async () => {
    const h = installHarness();
    await mount(h, 420);
    expect(card(204)).toBeNull();
    area().scrollTop = 0;
    expect(area().scrollHeight).toBeGreaterThan(area().clientHeight);
    const left = area().scrollLeft;
    const posted = h.posted.length;
    await type("204");
    await until(() => expect(card(204)?.hasAttribute("data-lit")).toBe(true));
    expect(status()).toBe("1 match");
    expect([area().scrollTop, area().scrollLeft]).toEqual([0, left]);
    expect(card(200)?.hasAttribute("data-lit")).toBe(true);
    expect(card(201)?.hasAttribute("data-lit")).toBe(true);
    await until(() => expect(getComputedStyle(card(205)!).opacity).toBe("0.3"));
    expect(getComputedStyle(card(204)!).opacity).toBe("1");
    // The lane that holds the match keeps its load meter, the other one's fades (FR-004).
    const meters = [...host!.querySelectorAll('[class*="progress"][data-lit]')];
    expect(meters.map((el) => getComputedStyle(el).opacity)).toEqual(["1"]);

    await press("{Enter}");
    await until(() => expect(card(204)?.hasAttribute("data-flash")).toBe(true));
    expect(status()).toBe("1 of 1");
    await until(() => {
      const at = card(204)!.getBoundingClientRect();
      const view = area().getBoundingClientRect();
      expect(area().scrollTop).toBeGreaterThan(0);
      expect(at.bottom).toBeLessThanOrEqual(view.bottom);
      expect(at.top).toBeGreaterThanOrEqual(view.top);
    });
    expect(card(204)!.parentElement!.hasAttribute("data-current")).toBe(true);

    await type("");
    expect(host!.querySelector("[data-finding]")).toBeNull();
    expect(card(204)).not.toBeNull();
    // No request while searching: nothing was posted to the host.
    expect(h.posted.slice(posted)).toEqual([]);
  });

  it("says how many match, then which one (scenario 1)", async () => {
    const h = installHarness();
    await mount(h);
    await type("zebra");
    expect(status()).toBe("3 matches");
    expect(host!.querySelector("[data-current]")).toBeNull();
    await press("{Enter}");
    expect(status()).toBe("1 of 3");
  });

  it.each([
    ["text", { text: "qqqq", filters: [] }],
    ["filters alone", { text: "", filters: [{ property: "tags", values: ["gone"] }] }],
  ])("fades everything when nothing matches, by %s", async (_by, find) => {
    const h = installHarness("dark", { step: 2, density: "compact", find });
    await mount(h);
    await until(() => expect(status()).toBe("no match"));
    expect(host!.querySelector("[data-finding]")).not.toBeNull();
    expect(lit()).toEqual([]);
  });

  it("folds again a lane it opened (scenario 2), which cannot be folded meanwhile", async () => {
    const h = installHarness();
    await mount(h);
    await click(laneToggle("Team B"));
    expect(card(200)).toBeNull();
    await type("204");
    await until(() => expect(card(204)).not.toBeNull());
    await click(laneToggle("Team B"));
    expect(card(204)).not.toBeNull();
    await type("");
    await until(() => expect(card(200)).toBeNull());
    expect(laneToggle("Team B")?.getAttribute("aria-expanded")).toBe("false");
  });

  it("needs a ticked badge and the text together (scenario 3)", async () => {
    const h = installHarness();
    await mount(h);
    await tick("late");
    await type("ana");
    await until(() => expect(lit()).toEqual([104]));
  });

  it("finds what has no sprint, finished too (scenario 4)", async () => {
    const h = installHarness();
    await mount(h);
    await tick("No sprint");
    expect(status()).toBe("1 match");
    await press("{Enter}");
    await until(() => expect(q('.pl-scroll [data-id="203"]')?.hasAttribute("data-lit")).toBe(true));
    expect(status()).toBe("1 of 1");
  });

  it("opens nothing with a filter alone until the walk goes to a match (062/FR-011)", async () => {
    const h = installHarness();
    await mount(h, 420, oneLate);
    await click(laneToggle("Team A"));
    area().scrollTop = 0;
    await tick("late");
    expect(status()).toBe("1 match");
    expect(host!.querySelector("[data-finding]")).not.toBeNull();
    expect(laneToggle("Team A")?.getAttribute("aria-expanded")).toBe("false");
    expect(card(104)).toBeNull();

    await press("{Enter}");
    await until(() => expect(card(104)?.hasAttribute("data-flash")).toBe(true));
    expect(status()).toBe("1 of 1");
    expect(laneToggle("Team A")?.getAttribute("aria-expanded")).toBe("true");
    expect(card(104)!.parentElement!.hasAttribute("data-current")).toBe(true);
  });

  it("closes what the walk opened only once no filter and no text is left (062/FR-012)", async () => {
    const h = installHarness();
    await mount(h, 700, oneLate);
    await click(laneToggle("Team A"));
    await tick("late");
    await press("{Enter}");
    await until(() => expect(card(104)).not.toBeNull());

    // Another filter, then the first one goes: nothing closes.
    await tick("No sprint");
    await tick("late");
    expect(card(104)).not.toBeNull();

    await tick("No sprint");
    expect(host!.querySelector("[data-finding]")).toBeNull();
    await until(() => expect(card(104)).toBeNull());
    expect(laneToggle("Team A")?.getAttribute("aria-expanded")).toBe("false");
    // The Epic and the Feature stay open (042/FR-007).
    await click(laneToggle("Team A"));
    await until(() => expect(card(104)).not.toBeNull());
  });

  it("never sends or saves the layer, and keeps the current match over a refresh and a reload", async () => {
    const h = installHarness();
    await mount(h);
    await click(laneToggle("Team B"));
    await type("zebra");
    await press("{Enter}");
    await press("{Enter}");
    await press("{Enter}");
    expect(status()).toBe("3 of 3");
    const saved = h.saved() as { foldedLanes: string[]; findCurrent: string };
    expect(saved.foldedLanes).toEqual(["Team B"]);
    expect(saved.findCurrent).toBe("item:204");

    // A refresh: the matches change, the current one stays and nothing scrolls.
    const at = [area().scrollTop, area().scrollLeft];
    for (const m of plan(items.map((i) => (i.id === 105 ? { ...i, title: "Stripes" } : i))))
      await act(async () => h.send(m));
    expect(status()).toBe("2 of 2");
    expect([area().scrollTop, area().scrollLeft]).toEqual(at);

    await unmount();
    h.reload();
    await mount(h);
    await until(() => expect(status()).toBe("3 of 3"));
    expect(card(204)?.hasAttribute("data-flash")).toBe(false);
  });

  it("focuses the box with Ctrl or Cmd + F", async () => {
    const h = installHarness();
    await mount(h);
    await act(async () => userEvent.keyboard("{Control>}f{/Control}"));
    expect(document.activeElement).toBe(box());
  });
});

describe("filters on the Release planner (062 US1)", () => {
  const tagged = plan(
    items.map((i) => ({ ...i, state: "Committed", ...(i.id === 104 ? { tags: ["api"] } : {}) })),
  );
  /** Where every box of the board is, and every text on it. */
  const drawn = () => ({
    boxes: [...host!.querySelectorAll<HTMLElement>(".pl-scroll [data-tip]")].map((el) => {
      const at = el.getBoundingClientRect();
      const view = area().getBoundingClientRect();
      return [el.dataset["id"], at.x - view.x, at.y - view.y, at.width, at.height];
    }),
    text: area().textContent,
  });

  it("offers what the board has, and asks the host only for the types with Effort", async () => {
    const h = installHarness();
    await mount(h, 700, tagged);
    const posted = h.posted.length;
    await click(filterButton());
    const names = [...dialog()!.querySelectorAll("[data-property]")].map((el) => el.textContent);
    expect(names).toEqual(["Type", "State", "Tags", "Badges", "Assignee", "Effort"]);
    await tick("api", "Tags");
    expect(h.posted.slice(posted)).toEqual([]);
    await openProperty("Effort");
    await until(() => expect(h.posted.slice(posted)).toEqual([{ type: "filterTypesNeeded" }]));
  });

  it("asks for them at once for a saved Effort None", async () => {
    const find = { text: "", filters: [{ property: "effort", values: [], none: true }] };
    const h = installHarness("dark", { step: 2, density: "compact", find });
    await mount(h);
    expect(h.posted).toContainEqual({ type: "filterTypesNeeded" });
  });

  it("filters without moving or changing the board (SC-003, FR-016)", async () => {
    const h = installHarness();
    await mount(h, 420, tagged);
    await click(q('[data-tip="epic"]'));
    await wait(450);
    area().scrollTop = 40;
    const scroll = [area().scrollTop, area().scrollLeft];
    const before = drawn();
    const top = area().getBoundingClientRect().top;

    await tick("api", "Tags");
    await until(() => expect(filterName()).toBe("Filtered by Tags"));
    expect(area().getBoundingClientRect().top).toBe(top);
    expect([area().scrollTop, area().scrollLeft]).toEqual(scroll);
    expect(drawn()).toEqual(before);

    await click(q('button[aria-label="Clear the text, the filters and the chain"]'));
    await until(() => expect(filterName()).toBeUndefined());
    expect(area().getBoundingClientRect().top).toBe(top);
  });

  it("names the values in the list, opens them from the row, and × stops filtering", async () => {
    const h = installHarness();
    await mount(h, 700, tagged);
    await tick("api", "Tags");
    await openList();
    const tags = () => dialog()!.querySelector<HTMLElement>('[data-property="tags"]')!;
    expect(tags().textContent).toBe("Tagsapi");
    expect(tags().title).toBe("Tags: api");
    await click(tags());
    await until(() => expect(dialog()?.getAttribute("aria-label")).toBe("Filter by Tags"));
    await openList();
    await click(inList("Stop filtering by Tags"));
    expect(filterName()).toBeUndefined();
    expect(tags().textContent).toBe("Tags");
    expect(document.activeElement).toBe(tags());
    expect(host!.querySelector("[data-finding]")).toBeNull();
  });

  it("is disabled with no work item on the board", async () => {
    const h = installHarness();
    await mount(h, 700, plan([]));
    await until(() => expect(filterButton().disabled).toBe(true));
  });
});
