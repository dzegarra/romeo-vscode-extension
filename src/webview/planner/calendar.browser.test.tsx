import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { CalendarData, PlannerHostMessage } from "../plannerProtocol.ts";
import { CAPACITY_BY_TEAM_ESTIMATES } from "./capacityFixtures.ts";
import { CapacityPlanner } from "./CapacityPlanner.tsx";
import { SHARED_DATA, SHARED_TODAY } from "./sharedFixtures.ts";

// My days off from my calendar on the Capacity planner's page (061/FR-001, FR-007–FR-010). Made-up data.

MotionGlobalConfig.skipAnimations = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;

const DAY_MS = 86_400_000;
/** Fri 18 to Mon 21 Dec: one range for the list, two for the write. */
const DAYS = ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"];
const connected = (over: Partial<Extract<CalendarData, { connected: true }>> = {}) =>
  ({
    type: "calendar",
    connected: true,
    me: "you",
    days: DAYS,
    ignored: [],
    readAt: Date.now() - 1000,
    failed: false,
    ...over,
  }) satisfies PlannerHostMessage;

async function mount(unlocked = true) {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = "900px";
  host.style.height = "800px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<CapacityPlanner today={SHARED_TODAY} />));
  await send(h, ...CAPACITY_BY_TEAM_ESTIMATES, { type: "lockState", locked: !unlocked });
  return h;
}

const send = async (h: Harness, ...messages: PlannerHostMessage[]) => {
  for (const m of messages) await act(async () => h.send(m));
};
const sharedData: PlannerHostMessage = { type: "sharedData", ...SHARED_DATA };
const posted = (h: Harness, type: string) =>
  h.posted.filter((m) => (m as { type: string }).type === type) as Record<string, unknown>[];
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>("button")];
/** By its text first: the footer note and the row's calendar button share a name, and only the note always opens. */
const find = (name: string) =>
  buttons().find((b) => b.textContent === name) ??
  buttons().find((b) => b.getAttribute("aria-label") === name);
const press = async (name: string) => {
  await vi.waitFor(() => expect(find(name), name).toBeDefined());
  await act(async () => find(name)!.click());
};
const text = () => document.body.textContent ?? "";
const marks = () => host!.querySelectorAll('[role="button"][aria-label^="Possible day off"]');
const NOTE = "2 possible days off in your calendar";

/** Connected, the data read, on Members capacity. */
async function members(unlocked = true, calendar: PlannerHostMessage = connected()) {
  const h = await mount(unlocked);
  await send(h, calendar, sharedData);
  await press("Members capacity");
  await vi.waitFor(() => expect(host!.querySelector('[data-person="you"]')).not.toBeNull());
  return h;
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

describe("Capacity planner: my calendar's days off", () => {
  it("not connected: nothing but the link, and no request in the other views", async () => {
    const h = await mount();
    await send(h, { type: "calendar", connected: false, me: "you" });
    expect(posted(h, "sharedNeeded")).toHaveLength(0);
    await send(h, sharedData);
    await press("Members capacity");
    await vi.waitFor(() => expect(host!.querySelector('[data-person="you"]')).not.toBeNull());
    expect(marks()).toHaveLength(0);
    expect(text()).not.toContain("in your calendar");
    // Rows are sorted by name: the user's own ("You") is the last.
    const days = buttons()
      .filter((b) => b.getAttribute("aria-label") === "Days off…")
      .at(-1)!;
    await act(async () => days.click());
    await press("Compare with my calendar…");
    expect(posted(h, "calendarConnect")).toHaveLength(1);
  });

  it("asks for the data in another view, and the footer note opens the list", async () => {
    const h = await mount();
    await send(h, connected());
    await vi.waitFor(() => expect(posted(h, "sharedNeeded")).toHaveLength(1));
    await send(h, sharedData);
    await press(NOTE);
    await vi.waitFor(() => expect(text()).toContain("In your calendar, not in Azure DevOps"));
    expect(marks()).toHaveLength(1);
    expect(find("2 possible days off in your calendar")).toBeDefined();
  });

  it("a user in no team sprint sees nothing", async () => {
    await members(true, connected({ me: "nobody" }));
    expect(marks()).toHaveLength(0);
    expect(text()).not.toContain("in your calendar");
  });

  it("Add, once confirmed, writes the days without the weekend; the range leaves at once", async () => {
    const h = await members();
    expect(marks()).toHaveLength(1);
    await press(NOTE);
    await press("Add…");
    expect(posted(h, "writeShared")).toHaveLength(0);
    await press("Add 2 days off");
    const writes = posted(h, "writeShared");
    expect(writes).toHaveLength(1);
    expect((writes[0]!.edits as { copyDaysOff: unknown }).copyDaysOff).toEqual({
      you: [
        { start: "2026-12-18", end: "2026-12-18" },
        { start: "2026-12-21", end: "2026-12-21" },
      ],
    });
    expect(marks()).toHaveLength(0);
    expect(text()).not.toContain(NOTE);
    expect(text()).toContain("Writing capacity…");
  });

  it("says nothing was written only when no sprint was", async () => {
    const h = await members();
    const add = async (written: string[]) => {
      await press(NOTE);
      await press("Add…");
      await press("Add 2 days off");
      const seq = posted(h, "writeShared").at(-1)!.seq as number;
      const conflicts = [{ key: "you|a|42", now: { activities: {}, daysOff: [] } }];
      await send(h, {
        type: "sharedWritten",
        seq,
        written,
        conflicts,
        failed: [],
        capacities: [],
      });
    };
    await add(["you|a|43"]);
    expect(text()).not.toContain("Nothing was written");
    await send(h, sharedData);
    await add([]);
    await vi.waitFor(() => expect(text()).toContain("Nothing was written"));
  });

  it("Ignore and Restore send their messages, also locked, and Add is disabled", async () => {
    const h = await members(false);
    await press(NOTE);
    await vi.waitFor(() => expect(find("Add…")?.disabled).toBe(true));
    expect(text()).toContain("Only in Azure DevOps:");
    await press("Ignore");
    expect(posted(h, "calendarIgnore")[0]!.days).toEqual(["2026-12-18", "2026-12-21"]);
    await send(h, connected({ ignored: ["2026-12-18", "2026-12-21"] }));
    expect(marks()).toHaveLength(0);
    await press("Restore");
    expect(posted(h, "calendarRestore")[0]!.days).toEqual(["2026-12-18", "2026-12-21"]);
  });

  it("not read: the note with Retry and Connect again; too old, nothing to add", async () => {
    const h = await mount();
    await send(h, connected({ failed: true, readAt: Date.now() - 2 * DAY_MS }), sharedData);
    expect(text()).toContain("Calendar not read since");
    expect(find(NOTE)).toBeDefined();
    await press("Retry");
    expect(posted(h, "calendarRetry")).toHaveLength(1);
    await press("Connect again…");
    expect(posted(h, "calendarConnect")).toHaveLength(1);
    await send(h, connected({ failed: true, readAt: Date.now() - 9 * DAY_MS }));
    expect(text()).toContain("Calendar not read since");
    expect(find(NOTE)).toBeUndefined();
    await press("Members capacity");
    await vi.waitFor(() => expect(host!.querySelector('[data-person="you"]')).not.toBeNull());
    expect(marks()).toHaveLength(0);
  });
});
