import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import "../tokens.css";
import "./page.css";
import { installHarness, type Harness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { ONE } from "../components/SprintDialog/fixtures.ts";
import { parseDay } from "../../core/planner/dates.ts";
import { App } from "./App.tsx";
import { ONE_CADENCE, TODAY } from "./fixtures.ts";

// Creating sprints on the planner page (040/FR-001, FR-010): the button, the dialog's messages and the progress.

let root: Root | undefined;
let host: HTMLDivElement | undefined;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const UNLOCKED: PlannerHostMessage = { type: "lockState", locked: false, remainingMinutes: 9 };

async function mount(): Promise<Harness> {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = "700px";
  host.style.height = "700px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App today={TODAY} />));
  for (const m of ONE_CADENCE) await act(async () => h.send(m));
  return h;
}
const send = (h: Harness, message: PlannerHostMessage) => act(async () => h.send(message));
const create = (sprint = 5) =>
  host!.querySelector<HTMLButtonElement>(`button[aria-label="Create Sprint ${String(sprint)}…"]`);
const submit = () => document.querySelector<HTMLButtonElement>('[data-testid="create-sprints"]');
const click = (el: HTMLElement | null) => act(async () => el!.click());

describe("creating sprints on the planner page", () => {
  it("offers the button only while editing", async () => {
    const h = await mount();
    expect(create()).toBeNull();
    await send(h, UNLOCKED);
    expect(create()?.closest("[title]")?.getAttribute("title")).toBe(
      "Create Sprint 5 (Jan 11 – 22) for Team A and Team B",
    );
  });

  it("offers every projected sprint; on hover the name stays and + takes the place of the dates", async () => {
    const h = await mount();
    await send(h, UNLOCKED);
    const later = create(6);
    const cell = later?.closest<HTMLElement>("[title]");
    const name = [...(cell?.querySelectorAll("span") ?? [])].find(
      (el) => el.textContent === "Sprint 6",
    );
    const shown = () =>
      [...(name?.parentElement?.children ?? [])]
        .filter((el) => getComputedStyle(el).display !== "none")
        .map((el) => el.textContent || "+");
    expect(shown()).not.toContain("+");
    // The button covers the whole cell, so a click anywhere on it counts.
    const [box, hit] = [cell!.getBoundingClientRect(), later!.getBoundingClientRect()];
    expect(hit.width).toBeGreaterThan(box.width - 3);
    expect(hit.height).toBeGreaterThan(box.height - 3);
    const background = getComputedStyle(cell!).backgroundColor;
    cell!.setAttribute("data-force", "hover");
    expect(shown()).toEqual(["Sprint 6", "+"]);
    expect(getComputedStyle(cell!).backgroundColor).toBe(background);
    await click(later);
    expect(h.posted.at(-1)).toMatchObject({ start: parseDay("2027-01-25") });
  });

  it("opens the dialog, creates, shows the progress and closes on the host's word", async () => {
    const h = await mount();
    await send(h, UNLOCKED);
    await click(create());
    expect(h.posted.at(-1)).toEqual({
      type: "openSprints",
      cadence: "2w",
      start: parseDay("2027-01-11"),
    });
    expect(host!.querySelector('[aria-label="Opening"]')).not.toBeNull();
    await send(h, { type: "sprintDialog", dialog: ONE });
    await click(submit());
    expect(h.posted.at(-1)).toMatchObject({ type: "createSprints" });
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
    await send(h, { type: "error", message: "Wait for the current move to finish." });
    expect(document.querySelector("[role=dialog]")?.textContent).toContain(
      "Wait for the current move to finish.",
    );
    await click(submit());
    await send(h, { type: "sprintDialog", dialog: null });
    await send(h, { type: "writeProgress", group: "g", done: 3, total: 8, what: "sprints" });
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(host!.textContent).toContain("Creating sprints · 3 of 8…");
    expect(host!.querySelector('[aria-label="Creating Sprint 5"]')).not.toBeNull();
  });

  it("Cancel closes the dialog and tells the host", async () => {
    const h = await mount();
    await send(h, UNLOCKED);
    await send(h, { type: "sprintDialog", dialog: ONE });
    const cancel = [...document.querySelectorAll("button")].find((b) => b.textContent === "Cancel");
    await click(cancel ?? null);
    expect(h.posted.at(-1)).toEqual({ type: "cancelSprints" });
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });
});
