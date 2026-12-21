import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { PopoverPanel } from "./PopoverPanel.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

function Demo({ rows }: { rows: number }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div style={{ height: 300 }}>
      <button ref={trigger} onClick={() => setOpen(!open)}>
        Trigger
      </button>
      <button>Elsewhere</button>
      <PopoverPanel
        open={open}
        onOpenChange={setOpen}
        anchor={trigger}
        label="Panel"
        header={<b>Head</b>}
        footer={<button>Foot</button>}
      >
        {Array.from({ length: rows }, (_, i) => (
          <p key={i}>Row {i}</p>
        ))}
      </PopoverPanel>
    </div>
  );
}
async function render(rows = 3) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<Demo rows={rows} />));
}
const panel = () => document.querySelector<HTMLElement>("[role=dialog]");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;

describe("PopoverPanel", () => {
  it("the trigger toggles it, Escape closes it and gives the focus back", async () => {
    await render();
    expect(panel()).toBeNull();
    await userEvent.click(button("Trigger"));
    await wait(100);
    expect(panel()?.getAttribute("aria-label")).toBe("Panel");
    await userEvent.click(button("Trigger"));
    await wait(300);
    expect(panel()).toBeNull();
    await userEvent.click(button("Trigger"));
    await wait(100);
    await userEvent.keyboard("{Escape}");
    await wait(300);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button("Trigger"));
  });

  it("enters and leaves with the kit's transition", async () => {
    await render();
    const runs: string[] = [];
    const onRun = (e: TransitionEvent) => {
      if (e.target === panel() && e.propertyName === "opacity") runs.push("fade");
    };
    document.addEventListener("transitionrun", onRun);
    try {
      await userEvent.click(button("Trigger"));
      await wait(300);
      expect(runs).toEqual(["fade"]);
      expect(getComputedStyle(panel()!).opacity).toBe("1");
      await userEvent.click(button("Trigger"));
      await wait(300);
      expect(runs).toEqual(["fade", "fade"]);
      expect(panel()).toBeNull();
    } finally {
      document.removeEventListener("transitionrun", onRun);
    }
  });

  it("a press outside closes it and the focus stays where it went", async () => {
    await render();
    await userEvent.click(button("Trigger"));
    await wait(100);
    await userEvent.click(button("Elsewhere"));
    await wait(300);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button("Elsewhere"));
  });

  it("keeps the header and the footer in the window while the body scrolls", async () => {
    await render(80);
    await userEvent.click(button("Trigger"));
    await wait(200);
    const box = panel()!.getBoundingClientRect();
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(button("Foot").getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom);
    const body = [...panel()!.querySelectorAll<HTMLElement>("div")].find(
      (d) => getComputedStyle(d).overflowY === "auto",
    )!;
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
  });

  it("the body spans the panel, so its scrollbar sits at the panel's edge", async () => {
    await render(80);
    await userEvent.click(button("Trigger"));
    await wait(200);
    const box = panel()!.getBoundingClientRect();
    const body = [...panel()!.querySelectorAll<HTMLElement>("div")].find(
      (d) => getComputedStyle(d).overflowY === "auto",
    )!;
    expect(Math.abs(body.getBoundingClientRect().right - box.right)).toBeLessThanOrEqual(1);
    expect(Math.abs(body.getBoundingClientRect().left - box.left)).toBeLessThanOrEqual(1);
  });
});
