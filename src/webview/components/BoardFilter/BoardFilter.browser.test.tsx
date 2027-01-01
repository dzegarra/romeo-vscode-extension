import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../../fonts.ts";
import "../../tailwind.css";
import "../../tokens.css";
import { Board, type BoardProps } from "./storyBoard.tsx";

// 062 FR-001 to FR-008: the Filter button and its panel.
let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  el?.remove();
  el = root = undefined;
});

async function draw(props: BoardProps = { chips: false }) {
  el = document.createElement("div");
  el.style.width = "700px";
  document.body.append(el);
  root = createRoot(el);
  await act(async () => root!.render(<Board {...props} />));
  await document.fonts.ready;
  return el.querySelector("button")!;
}

const click = (node: HTMLElement) => act(() => userEvent.click(node));
const press = (keys: string) => act(() => userEvent.keyboard(keys));
const panel = () => document.querySelector<HTMLElement>('[role="dialog"]');
const property = (id: string) => panel()!.querySelector<HTMLElement>(`[data-property="${id}"]`)!;
const boxes = () => [...panel()!.querySelectorAll<HTMLElement>('[role="checkbox"]')];
const names = () => boxes().map((box) => box.closest("label")!.textContent);
const button = (text: string) =>
  [...panel()!.querySelectorAll("button")].find((b) => (b.ariaLabel ?? b.textContent) === text)!;

describe("BoardFilter", () => {
  it("counts the properties in use, stays open while ticking and keeps its width", async () => {
    const trigger = await draw();
    const width = () => trigger.getBoundingClientRect().width;
    expect(width()).toBe(112);
    await click(trigger);
    expect(property("type").offsetWidth).toBe(296);
    await click(property("type"));
    await click(boxes()[0]!);
    await click(boxes()[1]!);
    expect(trigger.ariaLabel).toBe("Filter: 1 in use");
    await click(button("All properties"));
    expect(property("type").textContent).toBe("Type2");
    await click(property("state"));
    await click(boxes()[0]!);
    expect(trigger.ariaLabel).toBe("Filter: 2 in use");
    expect(width()).toBe(112);
    expect(trigger.scrollWidth).toBeLessThanOrEqual(trigger.clientWidth);
    await click(button("Clear"));
    expect(trigger.ariaLabel).toBe("Filter: 1 in use");
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(button("All properties"));
  });

  it("works with the keyboard, and Esc closes back to the button", async () => {
    const trigger = await draw();
    trigger.focus();
    await press("{Enter}");
    await expect.poll(() => document.activeElement).toBe(property("type"));
    await press("{Enter}");
    await expect.poll(() => document.activeElement).toBe(boxes()[0]);
    await press(" ");
    expect(boxes()[0]!.ariaChecked).toBe("true");
    button("All properties").focus();
    await press("{Enter}");
    await expect.poll(() => document.activeElement).toBe(property("type"));
    await press("{Escape}");
    await expect.poll(panel).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("puts what was ticked at open first in a long list, moves nothing and searches", async () => {
    await draw({ chips: false, view: "tags", filters: [{ property: "tags", values: ["web"] }] });
    await expect.poll(panel).not.toBeNull();
    expect(names()[0]).toBe("web14");
    expect(names().at(-1)).toBe("None18");
    await click(boxes()[2]!);
    expect(names().slice(0, 3)).toEqual(["web14", "accessibility3", "api21"]);
    const search = panel()!.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(() => userEvent.fill(search, "DOC"));
    expect(names()).toEqual(["docs2"]);
    await act(() => userEvent.fill(search, "infra"));
    expect(panel()!.querySelector('[role="status"]')!.textContent).toBe("No tag matches “infra”.");
    // Esc empties the search first.
    search.focus();
    await press("{Escape}");
    expect(panel()).not.toBeNull();
    expect(search.value).toBe("");
  });

  it("takes a number range, and says when From is after To", async () => {
    await draw({ chips: false, view: "effort" });
    await expect.poll(panel).not.toBeNull();
    const [from, to] = [
      ...panel()!.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]'),
    ];
    await act(() => userEvent.fill(from!, "8"));
    await act(() => userEvent.fill(to!, "5"));
    expect(panel()!.querySelector('[role="alert"]')!.textContent).toContain("From is after To");
    expect(from!.getAttribute("aria-invalid")).toBe("true");
    await act(() => userEvent.fill(to!, "13"));
    expect(panel()!.querySelector('[role="alert"]')).toBeNull();
    await click(button("All properties"));
    expect(property("effort").textContent).toBe("Effort8–13");
    await click(property("effort"));
    await click(button("Clear"));
    expect(
      [...panel()!.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]')]
        .map((i) => i.value)
        .join(""),
    ).toBe("");
  });

  it("is disabled with nothing to filter", async () => {
    const trigger = await draw({ chips: false, disabled: true, view: "list" });
    expect(trigger.disabled).toBe(true);
    expect(panel()).toBeNull();
  });
});
