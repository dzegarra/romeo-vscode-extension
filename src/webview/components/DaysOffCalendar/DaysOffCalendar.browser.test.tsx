import { composeStories } from "@storybook/react-vite";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import * as stories from "./DaysOffCalendar.stories.tsx";

const { Default, TogglesHeld } = composeStories(stories);

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

async function draw(node: React.ReactElement) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(node));
  return host;
}

const button = (h: HTMLElement, name: string) =>
  [...h.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);
const cell = (h: HTMLElement, date: string) =>
  [...h.querySelectorAll<HTMLElement>("button[data-day]")].find(
    (c) => c.textContent === date && c.dataset.out !== "true",
  );

describe("DaysOffCalendar", () => {
  it("saves the clicked days; clicking again undoes; Save is off with no toggles", async () => {
    const onSave = vi.fn();
    const h = await draw(<Default onSave={onSave} />);
    expect(button(h, "Save")?.disabled).toBe(true);
    const target = [...h.querySelectorAll<HTMLElement>("button[data-day]")].find(
      (c) => c.dataset.out !== "true",
    )!;
    await act(async () => target.click());
    expect(button(h, "Save")?.disabled).toBe(false);
    expect(h.textContent).toContain("1 day changed");
    await act(async () => target.click());
    expect(button(h, "Save")?.disabled).toBe(true);
    await act(async () => target.click());
    await act(async () => button(h, "Save")!.click());
    expect(onSave).toHaveBeenCalledWith([expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)]);
  });

  it("Cancel and Esc call onCancel without saving", async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const h = await draw(<TogglesHeld onSave={onSave} onCancel={onCancel} />);
    expect(h.textContent).toContain("2 days changed");
    await act(async () => button(h, "Cancel")!.click());
    await act(async () =>
      h
        .querySelector("[role=dialog]")!
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
    );
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onSave).not.toHaveBeenCalled();
    expect(cell(h, "13")).toBeTruthy();
  });

  it("offers to compare only when asked to, and keeps the toggled days (061)", async () => {
    const onCompare = vi.fn();
    const onCancel = vi.fn();
    const link = "Compare with my calendar…";
    const h = await draw(<TogglesHeld onCompareCalendar={onCompare} onCancel={onCancel} />);
    await act(async () => button(h, link)!.click());
    expect(onCompare).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();
    expect(h.textContent).toContain("2 days changed");
    await act(async () => root!.render(<TogglesHeld />));
    expect(button(h, link)).toBeUndefined();
  });
});
