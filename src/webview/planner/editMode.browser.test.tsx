import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { SYNC_ROWS } from "../components/SyncDialog/syncFixtures.stories.ts";
import { App } from "./App.tsx";
import { CAPACITY_BY_TEAM_TASK_HOURS } from "./capacityFixtures.ts";
import { ONE_CADENCE, TODAY, planModelMessage, planModelOf } from "./fixtures.ts";

// Edit mode on both planner pages (059): nothing moves, the footer's minutes, the sync from the header.

MotionGlobalConfig.skipAnimations = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;

beforeAll(async () => {
  await page.viewport(1440, 900);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

type View = "release" | "capacity";

const send = async (h: Harness, ...messages: PlannerHostMessage[]) => {
  for (const m of messages) await act(async () => h.send(m));
};

async function mount(view: View, messages: PlannerHostMessage[], width = 700) {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = `${String(width)}px`;
  host.style.height = "700px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App today={TODAY} view={view} />));
  await send(h, ...messages);
  return h;
}

const unlocked = (minutes = 5): PlannerHostMessage => ({
  type: "lockState",
  locked: false,
  remainingMinutes: minutes,
});
const LOCKED: PlannerHostMessage = { type: "lockState", locked: true };
const CHANGES: PlannerHostMessage = {
  type: "changes",
  groups: [{ id: "g0", at: TODAY * 86_400_000, title: "Move", lines: [], state: "applied" }],
};
const DATES: PlannerHostMessage = {
  type: "dateMismatches",
  features: 2,
  epics: 1,
  items: SYNC_ROWS,
};
const RELEASE: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  planModelMessage({ ...planModelOf(ONE_CADENCE), dateFields: true }),
];

const buttons = () => [...document.querySelectorAll<HTMLButtonElement>("button")];
const buttonText = (name: RegExp) => buttons().find((b) => name.test(b.textContent ?? ""));
const click = async (name: RegExp) => {
  const b = buttonText(name);
  expect(b, String(name)).toBeTruthy();
  await act(async () => b!.click());
};
const datesButton = () => buttonText(/dates? to sync$/);
const line = () => host!.querySelector("footer strong")!.closest<HTMLElement>("[data-shown]")!;
const dialog = () => document.querySelector("[data-confirm]");

describe.each<View>(["release", "capacity"])("edit mode, %s planner (059)", (view) => {
  const plan = view === "release" ? RELEASE : CAPACITY_BY_TEAM_TASK_HOURS;
  const places = () =>
    [host!.querySelector("[data-lane]")!, host!.querySelector("footer")!].map((el) => {
      const r = el.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height];
    });

  it.each([
    [700, false],
    [700, true],
    [1400, false],
    [1400, true],
  ])("SC-001 at %i px, changes and dates %s: nothing moves", async (width, extra) => {
    const h = await mount(view, plan, width);
    if (extra) await send(h, CHANGES, ...(view === "release" ? [DATES] : []));
    const locked = places();
    await send(h, unlocked());
    expect(line().dataset["shown"]).toBe("true");
    if (extra && view === "release") expect(datesButton()).toBeTruthy();
    expect(places()).toEqual(locked);
    await send(h, LOCKED);
    expect(places()).toEqual(locked);
  });

  it("the footer counts the minutes down and keeps the last ones while it fades out", async () => {
    const h = await mount(view, plan);
    expect(line().dataset["shown"]).toBe("false");
    await send(h, unlocked(5));
    expect(line().textContent).toContain("Locks in 5 min");
    await send(h, unlocked(4));
    expect(line().textContent).toContain("Locks in 4 min");
    await send(h, LOCKED);
    expect(line().dataset["shown"]).toBe("false");
    expect(line().textContent).toContain("Locks in 4 min");
    expect(host!.querySelector("footer")!.textContent).not.toContain("Nothing asleep");
  });
});

describe("Release planner: Sync dates from the header (059/FR-007, FR-010)", () => {
  const progress = (done: number): PlannerHostMessage => ({
    type: "writeProgress",
    group: "s1",
    done,
    total: 3,
  });

  async function start() {
    const h = await mount("release", [...RELEASE, DATES, unlocked()]);
    await click(/dates to sync$/);
    await click(/^Sync dates$/);
    expect(h.posted).toContainEqual({ type: "syncDates" });
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    return h;
  }

  async function writing() {
    const h = await start();
    await act(async () => dialog()!.querySelector("button")!.click());
    expect(h.posted).toContainEqual({ type: "confirmSync" });
    await send(h, { type: "pending", ids: [1, 2, 3] }, progress(0));
    await vi.waitFor(() => expect(document.body.textContent).toContain("Writing 0 of 3"));
    return h;
  }

  it("Cancel keeps the button and popover until the write ends, then says how far it got", async () => {
    const h = await writing();
    await click(/^Cancel$/);
    expect(h.posted).toContainEqual({ type: "cancelSync" });
    expect(document.body.textContent).toContain("Writing 0 of 3");
    await send(h, progress(1));
    expect(document.body.textContent).toContain("Writing 1 of 3");
    await send(h, { type: "pending", ids: [] });
    expect(document.body.textContent).not.toContain("Writing 1 of 3");
    await vi.waitFor(() => expect(document.body.textContent).toContain("Cancelled after 1 of 3."));
  });

  it("a lock midway keeps them too, and Cancel still works", async () => {
    const h = await writing();
    await send(h, LOCKED);
    expect(datesButton()).toBeTruthy();
    await click(/^Cancel$/);
    expect(datesButton()).toBeTruthy();
    await send(h, progress(1), { type: "pending", ids: [] });
    expect(datesButton()).toBeUndefined();
    await send(h, unlocked());
    await click(/dates to sync$/);
    expect(document.body.textContent).toContain("Cancelled after 1 of 3.");
  });

  it("Cancel during the last item says nothing: all was written", async () => {
    const h = await writing();
    await send(h, progress(2));
    await click(/^Cancel$/);
    await send(h, { type: "pending", ids: [] }, progress(3), { type: "pending", ids: [] });
    expect(document.body.textContent).not.toContain("Cancelled after");
  });

  it("a lock closes the dialog, and it stays closed on unlock", async () => {
    const h = await start();
    await send(h, LOCKED);
    await vi.waitFor(() => expect(dialog()).toBeNull());
    await send(h, { ...DATES, changed: true } as PlannerHostMessage);
    expect(dialog()).toBeNull();
    await send(h, unlocked());
    expect(dialog()).toBeNull();
  });
});
