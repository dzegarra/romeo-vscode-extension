import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import type { IterationChoice } from "../../../core/timeline/types.ts";
import { IterationPicker } from "./IterationPicker.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

function many(n: number, ticked: number): IterationChoice[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `i${String(i)}`,
    name: `Sprint ${String(i + 1)}`,
    team: `Team ${String((i % 6) + 1)}`,
    start: "2026-11-02",
    finish: "2026-11-13",
    current: false,
    chosen: i >= n - ticked,
  }));
}

function Live({
  items,
  onChoose,
}: {
  items: IterationChoice[];
  onChoose?: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <IterationPicker
      iterations={items}
      open={open}
      onOpenChange={setOpen}
      onChoose={onChoose}
      today="2026-11-20"
    />
  );
}

async function draw(items: IterationChoice[], onChoose?: (ids: string[]) => void) {
  host = document.body.appendChild(document.createElement("div"));
  host.style.cssText = "position:relative;width:300px;height:560px;overflow:hidden";
  root = createRoot(host);
  await act(async () => root!.render(<Live items={items} onChoose={onChoose} />));
  return host;
}

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("IterationPicker", () => {
  it("reads Iterations N on one line and keeps the panel inside the window", async () => {
    const h = await draw(many(120, 22));
    const button = h.querySelector("button[aria-haspopup=dialog]") as HTMLButtonElement;
    expect(button.getAttribute("aria-label")).toBe("Iterations 22");
    expect(button.getBoundingClientRect().height).toBe(32);
    const panel = h.querySelector("[role=dialog]") as HTMLElement;
    const rect = panel.getBoundingClientRect();
    expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight);
    const list = [...panel.querySelectorAll<HTMLElement>("div")].find(
      (d) => getComputedStyle(d).overflowY === "auto",
    )!;
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    expect(getComputedStyle(list).overflowY).toBe("auto");
  });

  it("shows the name on the button when one is chosen", async () => {
    const h = await draw(many(6, 1));
    const button = h.querySelector("button[aria-haspopup=dialog]") as HTMLButtonElement;
    expect(button.textContent).toBe("Sprint 6");
    expect(button.getAttribute("aria-label")).toBe("Sprint 6");
  });

  it("lists the ticked ones first, under Chosen", async () => {
    const h = await draw(many(120, 22));
    const first = h.querySelector("[role=group][aria-label]") as HTMLElement;
    expect(first.getAttribute("aria-label")).toBe("Chosen");
    expect(first.querySelectorAll("[role=checkbox][aria-checked=true]")).toHaveLength(22);
  });

  it("filters by every word, and offers a way out when nothing matches", async () => {
    const h = await draw(many(120, 2));
    const input = h.querySelector("input[type=search]") as HTMLInputElement;
    await type(input, "sprint 17 team 5");
    expect(h.querySelectorAll("[role=checkbox]")).toHaveLength(1);
    await type(input, "sprint 400");
    expect(h.querySelectorAll("[role=checkbox]")).toHaveLength(0);
    expect(h.querySelector("[role=status]")?.textContent).toContain("sprint 400");
    const clear = [...h.querySelectorAll("button")].find(
      (b) => b.textContent === "Clear the filter",
    );
    await act(async () => clear?.click());
    expect(h.querySelectorAll("[role=checkbox]")).toHaveLength(120);
  });

  it("ticks post nothing, Apply posts once", async () => {
    const posted: string[][] = [];
    const h = await draw(many(6, 1), (ids) => posted.push(ids));
    const boxes = () => [...h.querySelectorAll<HTMLElement>("[role=checkbox]")];
    await act(async () =>
      boxes()
        .find((b) => b.getAttribute("aria-checked") !== "true")
        ?.click(),
    );
    await act(async () =>
      boxes()
        .find((b) => b.getAttribute("aria-checked") !== "true")
        ?.click(),
    );
    expect(posted).toHaveLength(0);
    expect(boxes().filter((b) => b.getAttribute("aria-checked") === "true")).toHaveLength(3);
    const button = (name: string) =>
      [...h.querySelectorAll("button")].find((b) => b.textContent === name);
    await act(async () => button("Apply")?.click());
    expect(posted).toHaveLength(1);
    expect(posted[0]).toHaveLength(3);
    await vi.waitFor(() => expect(h.querySelector("[role=dialog]")).toBeNull());
  });

  it("drops the draft when closed without Apply, Reset changes only the draft", async () => {
    const posted: string[][] = [];
    const h = await draw(many(6, 1), (ids) => posted.push(ids));
    const trigger = () => h.querySelector("button[aria-haspopup=dialog]") as HTMLButtonElement;
    const button = (name: string) =>
      [...h.querySelectorAll("button")].find((b) => b.textContent === name);
    await act(async () => button("Reset")?.click());
    expect(h.querySelectorAll("[role=checkbox][aria-checked=true]")).toHaveLength(0);
    await act(async () => trigger().click());
    await act(async () => trigger().click());
    expect(posted).toHaveLength(0);
    expect(h.querySelectorAll("[role=checkbox][aria-checked=true]")).toHaveLength(1);
  });
});
