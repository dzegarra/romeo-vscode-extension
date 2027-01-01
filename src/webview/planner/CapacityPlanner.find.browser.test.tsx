import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { CAPACITY_BY_TEAM_TASK_HOURS } from "./capacityFixtures.ts";
import { planModelMessage, planModelOf, TODAY } from "./fixtures.ts";
import { CapacityPlanner } from "./CapacityPlanner.tsx";

// Find and the filters on the Capacity planner in a real browser (042/FR-017, 062/FR-011, FR-012, FR-025).

MotionGlobalConfig.skipAnimations = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

/** Three cards of one person in one sprint, so the third is behind "+N more". */
const model = planModelOf(CAPACITY_BY_TEAM_TASK_HOURS);
const items = model.plan.items.map((item) =>
  [1204, 1207, 1215].includes(item.id)
    ? {
        ...item,
        iterationPath: "Project\\Sprint 42",
        assignee: { key: "you", name: "You" },
        category: "InProgress" as const,
        ...(item.id === 1215 ? { tags: ["api"] } : {}),
      }
    : item,
);
const messages: PlannerHostMessage[] = CAPACITY_BY_TEAM_TASK_HOURS.map((m) =>
  m.type === "model" ? planModelMessage({ ...model, plan: { ...model.plan, items } }) : m,
);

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

async function mount(): Promise<Harness> {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = "700px";
  host.style.height = "600px";
  host.style.display = "flex";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<CapacityPlanner today={TODAY} />));
  for (const m of messages) await act(async () => h.send(m));
  return h;
}

const box = () => host!.querySelector<HTMLInputElement>('[role="search"] input');
const card = (id: number) => host!.querySelector<HTMLElement>(`[data-tip="item"][data-id="${id}"]`);
const button = (name: string) =>
  [...host!.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent === name || b.getAttribute("aria-label")?.startsWith(name),
  )!;
const opacity = (el: Element) => getComputedStyle(el).opacity;

async function type(text: string): Promise<void> {
  await act(async () => userEvent.fill(box()!, text));
}
async function press(key: string): Promise<void> {
  box()!.focus();
  await act(async () => userEvent.keyboard(key));
}

describe("Find on the Capacity planner", () => {
  it("opens a +N more row while it searches, walks the matches and closes it after", async () => {
    await mount();
    expect(card(1215)).toBeNull();
    await type("usage charts");
    await until(() => expect(card(1215)).not.toBeNull());
    expect(host!.textContent).toContain("1 match");
    await until(() => expect(opacity(card(1204)!)).toBe("0.3"));
    expect(card(1215)!.hasAttribute("data-lit")).toBe(true);
    await press("{Enter}");
    await until(() => expect(host!.textContent).toContain("1 of 1"));
    expect(card(1215)!.closest("[data-current]")).not.toBeNull();
    await type("");
    await until(() => expect(card(1215)).toBeNull());
    expect(host!.querySelector("[data-finding]")).toBeNull();
  });

  it("opens a folded team while it searches, and keeps the reader's fold", async () => {
    const h = await mount();
    const team = () => host!.querySelector<HTMLButtonElement>("[data-fold][aria-expanded]")!;
    await act(async () => userEvent.click(team()));
    await until(() => expect(card(1204)).toBeNull());
    await wait(400);
    const sent = h.posted.filter((m) => (m as { type: string }).type === "setOptions").length;
    await type("search filters");
    await until(() => expect(card(1204)).not.toBeNull());
    // Opened by the search: it does not fold until the search ends.
    await act(async () => userEvent.click(team()));
    await wait(400);
    expect(card(1204)).not.toBeNull();
    expect(h.posted.filter((m) => (m as { type: string }).type === "setOptions")).toHaveLength(
      sent,
    );
    await type("");
    await until(() => expect(card(1204)).toBeNull());
  });

  it("has no box in Members capacity, and the text is back after it", async () => {
    await mount();
    await type("export");
    await until(() => expect(host!.textContent).toContain("2 matches"));
    await act(async () => userEvent.click(button("Members capacity")));
    await until(() => expect(box()).toBeNull());
    await act(async () => userEvent.click(button("By team")));
    await until(() => expect(box()?.value).toBe("export"));
    await until(() => expect(host!.textContent).toContain("2 matches"));
  });
});

describe("Filters on the Capacity planner", () => {
  const filterButton = () => button("Filter");
  const inDocument = (selector: string, text: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].find((el) =>
      el.textContent?.startsWith(text),
    )!;
  async function tickApi(): Promise<void> {
    await act(async () => userEvent.click(filterButton()));
    await until(() => expect(inDocument("[data-property]", "Tags")).toBeDefined());
    await act(async () => userEvent.click(inDocument("[data-property]", "Tags")));
    await until(() => expect(document.querySelector('[role="checkbox"]')).not.toBeNull());
    await act(async () => userEvent.click(inDocument('[role="checkbox"], label', "api")));
    await act(async () => userEvent.keyboard("{Escape}"));
  }

  it("lights without opening, opens the row on the walk and closes it on Clear all", async () => {
    const h = await mount();
    await tickApi();
    await until(() => expect(opacity(card(1204)!)).toBe("0.3"));
    await until(() => expect(host!.textContent).toContain("1 match"));
    expect(card(1215)).toBeNull();
    await press("{Enter}");
    await until(() => expect(card(1215)).not.toBeNull());
    await until(() => expect(host!.textContent).toContain("1 of 1"));
    expect(card(1215)!.closest("[data-current]")).not.toBeNull();
    await act(async () => userEvent.click(button("Clear all")));
    await until(() => expect(card(1215)).toBeNull());
    expect(host!.querySelector("[data-finding]")).toBeNull();
    expect(h.posted.filter((m) => (m as { type: string }).type === "filterTypesNeeded")).toEqual(
      [],
    );
  });

  it("has no button nor chips in Members capacity, and they are back after it", async () => {
    await mount();
    await tickApi();
    const chips = () => host!.querySelector('[role="group"][aria-label="Filters"]');
    await until(() => expect(chips()).not.toBeNull());
    await act(async () => userEvent.click(button("Members capacity")));
    await until(() => expect(chips()).toBeNull());
    expect(filterButton()).toBeUndefined();
    await act(async () => userEvent.click(button("By team")));
    await until(() => expect(chips()?.textContent).toContain("Tags: api"));
  });
});
