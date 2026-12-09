import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it } from "vitest";
import "../tokens.css";
import "./page.css";
import { installHarness } from "../testing/harness.ts";
import type { PlannerHostMessage } from "../plannerProtocol.ts";
import { CAPACITY_BY_PERSON } from "./capacityFixtures.ts";
import { TODAY } from "./fixtures.ts";
import { CapacityPlanner } from "./CapacityPlanner.tsx";

// 037 FR-006: 500 people (the board sorts them by name: "Person 99" is last), fewer than 100 lanes mounted; scrolling mounts the lanes in view.

MotionGlobalConfig.skipAnimations = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const MANY = 500;
const messages = (): PlannerHostMessage[] =>
  CAPACITY_BY_PERSON.map((m) => {
    if (m.type !== "capacity") return m;
    const people = Array.from({ length: MANY }, (_, i) => ({ key: `p${i}`, name: `Person ${i}` }));
    return {
      ...m,
      people,
      availability: people.map((p) => ({
        person: p.key,
        team: "Team A",
        sprint: "Project\\Sprint 42",
        hours: { Development: 40 },
        daysOff: [],
      })),
    };
  });

const lanes = () => host!.querySelectorAll<HTMLElement>("[data-lane]");

async function mount() {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = "900px";
  host.style.height = "600px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<CapacityPlanner today={TODAY} />));
  for (const m of messages()) await act(async () => h.send(m));
}

describe("Capacity planner with 500 people", () => {
  it("mounts only the lanes in view, and the right ones after a scroll", async () => {
    await mount();
    const board = host!.querySelector<HTMLElement>(".pl-capacity-board")!;
    expect(lanes().length).toBeGreaterThan(0);
    expect(lanes().length).toBeLessThan(100);
    expect(host!.textContent).toContain("Person 0");
    expect(host!.textContent).not.toContain("Person 99");
    await act(async () => {
      board.scrollTop = board.scrollHeight;
      board.dispatchEvent(new Event("scroll"));
    });
    await act(async () => new Promise((r) => setTimeout(r, 200)));
    expect(lanes().length).toBeLessThan(100);
    expect(host!.textContent).toContain("Person 99");
    expect(host!.textContent).not.toContain("Person 0");
  });
});
