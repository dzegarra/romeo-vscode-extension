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
const tick = async (name: string) => {
  if (!document.querySelector('[role="dialog"] [role="checkbox"]'))
    await click(q('button[aria-label^="Badges"]'));
  const row = [...document.querySelectorAll('[role="dialog"] [role="checkbox"]')].find((el) =>
    (el.closest("label") ?? el.parentElement)?.textContent?.includes(name),
  );
  await click(row);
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

  it("fades nothing when nothing matches", async () => {
    const h = installHarness();
    await mount(h);
    await type("qqqq");
    expect(status()).toBe("no match");
    expect(host!.querySelector("[data-finding]")).toBeNull();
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
    await until(() => expect(q('.pl-scroll [data-id="203"]')?.hasAttribute("data-lit")).toBe(true));
    expect(status()).toBe("1 match");
  });

  it("closes nothing when a badge is unticked", async () => {
    const h = installHarness();
    await mount(h);
    await click(laneToggle("Team A"));
    await tick("late");
    await until(() => expect(card(104)).not.toBeNull());
    await tick("late");
    expect(host!.querySelector("[data-finding]")).toBeNull();
    expect(card(104)).not.toBeNull();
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
