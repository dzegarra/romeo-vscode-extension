import { act, useState } from "react";
import { MotionConfig } from "motion/react-sync";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import { SidebarTabs, type SidebarTab } from "./SidebarTabs.tsx";

// The sliding underline (021 FR-002..FR-004): it starts at the bar's left edge, and with reduced
// motion it lands on the new tab at once.

const TABS: SidebarTab[] = ["now", "work", "prs"].map((id) => ({
  id,
  label: id,
  highlight: false,
  accessibleLabel: id,
}));

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

function Harness({ reduced }: { reduced: boolean }) {
  const [selected, setSelected] = useState("now");
  return (
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>
      <SidebarTabs tabs={TABS} selected={selected} onSelect={setSelected} />
    </MotionConfig>
  );
}

async function draw(reduced = false) {
  host = document.createElement("div");
  host.style.width = "300px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<Harness reduced={reduced} />));
}
const bar = () => document.querySelector<HTMLElement>('[role="tablist"]')!;
const indicator = () => document.querySelector<HTMLElement>("[data-tab-indicator]")!;
const tabs = () => [...document.querySelectorAll<HTMLElement>('[role="tab"]')];

describe("SidebarTabs underline", () => {
  it("the first tab's underline starts at the bar's left edge, no gap", async () => {
    await draw();
    expect(indicator().getBoundingClientRect().left).toBe(bar().getBoundingClientRect().left);
  });

  it("with reduced motion the underline moves without a transition", async () => {
    // The pages set it through MotionRoot ("user", the OS setting); forced here, as Motion reads the OS setting once.
    await draw(true);
    await act(async () => tabs()[2]!.click());
    // A spring takes ~300 ms to settle; with no transition it lands within a few frames.
    await vi.waitFor(
      () =>
        expect(indicator().getBoundingClientRect().left).toBeCloseTo(
          tabs()[2]!.getBoundingClientRect().left,
          1,
        ),
      { timeout: 100, interval: 10 },
    );
  });
});
