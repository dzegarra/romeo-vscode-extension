import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it } from "vitest";
import "../tokens.css";
import "./page.css";
import { installHarness } from "../testing/harness.ts";
import { CAPACITY_BY_TEAM_ESTIMATES } from "./capacityFixtures.ts";
import { TODAY } from "./fixtures.ts";
import { CapacityPlanner } from "./CapacityPlanner.tsx";

// 051: a hidden panel is not retained, so its page starts again when shown and restores Members capacity. The host
// drops `sharedNeeded` while it has no plan, so the page asks again once the plan has come (else it stayed blank).

MotionGlobalConfig.skipAnimations = true;
let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const kinds = (posted: unknown[]) => posted.map((m) => (m as { type: string }).type);

describe("Capacity planner restored on Members capacity", () => {
  it("asks for the shared data again once the plan has arrived", async () => {
    const h = installHarness("dark", { members: true });
    host = document.createElement("div");
    host.style.width = "900px";
    host.style.height = "600px";
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<CapacityPlanner today={TODAY} />));
    // The host has no plan yet: that first request is dropped.
    expect(kinds(h.posted).filter((k) => k === "sharedNeeded")).toHaveLength(1);
    for (const m of CAPACITY_BY_TEAM_ESTIMATES) await act(async () => h.send(m));
    expect(kinds(h.posted).filter((k) => k === "sharedNeeded").length).toBeGreaterThan(1);
  });
});
