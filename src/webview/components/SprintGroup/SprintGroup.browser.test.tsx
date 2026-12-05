import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { SprintGroup } from "./SprintGroup.tsx";

// The unfold motion of the sprint's cards in a real browser (031 FR-014).

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

let bulk: (() => void) | undefined;
let extra: (() => void) | undefined;
function Fixture({ startCollapsed = true }: { startCollapsed?: boolean }) {
  const [collapsed, setCollapsed] = useState(startCollapsed);
  const [n, setN] = useState(7);
  bulk = () => setCollapsed((c) => !c);
  extra = () => setN((x) => x + 1);
  return (
    <SprintGroup title="S" done={1} inProgress={1} total={n} collapsed={collapsed} onToggle={bulk}>
      {Array.from({ length: n }, (_, i) => (
        <li key={i} style={{ height: 30 }}>
          card {i}
        </li>
      ))}
    </SprintGroup>
  );
}

async function draw(startCollapsed = true) {
  host = document.body.appendChild(document.createElement("div"));
  host.style.width = "300px";
  root = createRoot(host);
  await act(async () => root!.render(<Fixture startCollapsed={startCollapsed} />));
}
const list = () => host!.querySelector<HTMLElement>('[role="group"]');
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("SprintGroup unfold motion (031 FR-014)", () => {
  it("its own toggle cascades the cards, 35 ms apart (capped), from 5 px above", async () => {
    await draw();
    expect(list()).toBeNull();
    await act(async () => host!.querySelector<HTMLElement>("[data-toggle]")!.click());
    expect(list()!.dataset.enter).toBe("cascade");
    const delays = [...list()!.children].map((c) =>
      Math.round(Number(getComputedStyle(c).animationDelay.replace("s", "")) * 1000),
    );
    expect(delays).toEqual([30, 65, 100, 135, 170, 170, 170]);
    const from = getComputedStyle(list()!.children[0]!).animationName;
    expect(from).toContain("drop");
    await pause(600);
    expect(list()!.dataset.enter).toBeUndefined();
  });

  it("a bulk expand drops the cards together; cards added later do not animate", async () => {
    await draw();
    await act(async () => bulk!());
    expect(list()!.dataset.enter).toBe("together");
    for (const c of list()!.children) expect(getComputedStyle(c).animationDelay).toBe("0s");
    await pause(600);
    await act(async () => extra!());
    expect(list()!.dataset.enter).toBeUndefined();
    expect(getComputedStyle(list()!.lastElementChild!).animationName).toBe("none");
  });

  it("the first render does not animate", async () => {
    await draw(false);
    expect(list()!.dataset.enter).toBeUndefined();
  });
});
