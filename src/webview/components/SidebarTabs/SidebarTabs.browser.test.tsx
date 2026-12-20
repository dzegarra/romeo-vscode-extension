import { act, useState } from "react";
import { MotionConfig } from "motion/react-sync";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import { SidebarTabs, type SidebarTab } from "./SidebarTabs.tsx";

// The sliding underline (021 FR-002..FR-004): it starts at the bar's left edge and follows the selected tab.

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
const indicator = () => document.querySelector<HTMLElement>('[data-slot="tabs-indicator"]')!;
const tabs = () => [...document.querySelectorAll<HTMLElement>('[role="tab"]')];

describe("SidebarTabs underline", () => {
  it("the first tab's underline starts at the bar's left edge, no gap", async () => {
    await draw();
    expect(indicator().getBoundingClientRect().left).toBe(bar().getBoundingClientRect().left);
  });

  it("the underline follows the selected tab", async () => {
    await draw(true);
    await act(async () => tabs()[2]!.click());
    // The kit slides it over 200 ms.
    await vi.waitFor(
      () =>
        expect(indicator().getBoundingClientRect().left).toBeCloseTo(
          tabs()[2]!.getBoundingClientRect().left,
          0,
        ),
      { timeout: 1000, interval: 20 },
    );
  });
});
