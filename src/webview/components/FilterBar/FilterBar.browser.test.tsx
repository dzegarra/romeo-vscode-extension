import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../fonts.ts";
import "../../tailwind.css";
import "../../tokens.css";
import { Bar, type BarProps } from "./storyBar.tsx";

// 062 FR-001, FR-016 to FR-018, FR-024: the bar's keys, ×, focus and sizes.
let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  el?.remove();
  el = root = undefined;
});

async function draw(props: BarProps = {}, width = 480) {
  el = document.createElement("div");
  el.style.width = `${String(width)}px`;
  document.body.append(el);
  root = createRoot(el);
  await act(async () => root!.render(<Bar {...props} />));
  await document.fonts.ready;
  return el.querySelector("input")!;
}

const click = (node: HTMLElement) => act(() => userEvent.click(node));
const press = (keys: string) => act(() => userEvent.keyboard(keys));
const panel = () => document.querySelector<HTMLElement>('[role="dialog"]');
const property = (id: string) => panel()!.querySelector<HTMLElement>(`[data-property="${id}"]`)!;
const named = (name: string) =>
  el!.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`)!;
const funnel = () => named("Choose filters");
const token = () => named("Filtered by");
const clearButton = () => named("Clear the text");
const bar = () => el!.querySelector<HTMLElement>('[role="search"] [data-slot="input-group"]')!;
const type: BarProps = { filters: [{ property: "type", values: ["Bug"] }] };
const found = { count: 5, position: 2, undrawn: false };

describe("FilterBar", () => {
  it("is 24 px high, up to 480, with 120 px of matches, whatever it holds", async () => {
    await draw({}, 700);
    expect(bar().getBoundingClientRect().height).toBe(24);
    expect(bar().getBoundingClientRect().width).toBe(480);
    expect(clearButton()).toBeNull();
    await act(async () => root!.unmount());
    el!.remove();
    await draw({ ...type, text: "saved", result: found }, 700);
    expect(bar().getBoundingClientRect().width).toBe(480);
    const up = named("Previous match");
    expect(up.parentElement!.getBoundingClientRect().width).toBe(120);
    expect(up.offsetWidth).toBe(24);
    expect(token().textContent).toBe("Type:Bug");
  });

  it("empty, types its own text and the examples in turn; filtered or with text, no examples", async () => {
    const examples = ["#16"];
    const shown = () => el!.querySelector('[class*="SearchField__example"]')?.textContent;
    vi.useFakeTimers();
    try {
      el = document.createElement("div");
      document.body.append(el);
      root = createRoot(el);
      await act(async () => root!.render(<Bar examples={examples} />));
      const own = "Filter by id, title, person…";
      expect(shown()).toBe(own);
      await act(async () => vi.advanceTimersByTime(2000 + own.length * 32 + 400 + 3 * 32));
      expect(shown()).toBe("#16");
      await act(async () => root!.render(<Bar key="text" examples={examples} text="a" />));
      expect(shown()).toBeUndefined();
      await act(async () => root!.render(<Bar key="type" examples={examples} {...type} />));
      await act(async () => vi.advanceTimersByTime(5000));
      expect(shown()).toBe("Id, title…");
    } finally {
      vi.useRealTimers();
    }
  });

  it("walks from the text with Enter, Up and Down while the list is closed", async () => {
    const onAction = vi.fn();
    const input = await draw({ text: "saved", result: found, onAction });
    input.focus();
    await press("{Enter}{Shift>}{Enter}{/Shift}{ArrowDown}{ArrowUp}");
    expect(onAction.mock.calls.flat()).toEqual(["next", "previous", "next", "previous"]);
    expect(panel()).toBeNull();
  });

  it("opens with Alt + Down, moves through the properties and closes back to the text", async () => {
    const onAction = vi.fn();
    const input = await draw({ ...type, onAction });
    input.focus();
    await press("{Alt>}{ArrowDown}{/Alt}");
    await expect.poll(() => document.activeElement).toBe(property("type"));
    await press("{ArrowDown}");
    expect(document.activeElement).toBe(property("state"));
    await press("{ArrowUp}{ArrowUp}");
    expect(document.activeElement).toBe(property("type"));
    for (let i = 0; i < 10; i++) await press("{ArrowDown}");
    expect(document.activeElement!.textContent).toBe("More filters…");
    await press("{Escape}");
    await expect.poll(panel).toBeNull();
    await expect.poll(() => document.activeElement).toBe(input);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("goes one step at a time with Esc: the list, the text, never the filters", async () => {
    const onAction = vi.fn();
    const input = await draw({ ...type, text: "saved", onAction });
    await click(funnel());
    await expect.poll(panel).not.toBeNull();
    await press("{Escape}");
    await expect.poll(panel).toBeNull();
    await expect.poll(() => document.activeElement).toBe(funnel());
    expect(input.value).toBe("saved");
    await press("{Escape}");
    expect(input.value).toBe("");
    await press("{Escape}");
    expect(token().textContent).toBe("Type:Bug");
    expect(onAction.mock.calls.flat()).toEqual(["escape", "escape"]);
  });

  it("closes the list when typing, and on Enter from the text", async () => {
    const onAction = vi.fn();
    const input = await draw({ view: "list", result: found, text: "sa", onAction });
    await expect.poll(panel).not.toBeNull();
    await click(input);
    await press("v");
    await expect.poll(panel).toBeNull();
    expect(input.value).toBe("sav");
    expect(document.activeElement).toBe(input);
    await click(funnel());
    await expect.poll(panel).not.toBeNull();
    await click(input);
    await press("{Enter}");
    await expect.poll(panel).toBeNull();
    expect(onAction).toHaveBeenLastCalledWith("next");
    expect(document.activeElement).toBe(input);
  });

  it("opens the list from what is filtered, and keeps the focus on a removed property's row", async () => {
    await draw(type);
    await click(token());
    await expect.poll(panel).not.toBeNull();
    expect([...panel()!.querySelectorAll("button")].map((b) => b.textContent)).not.toContain(
      "Clear all",
    );
    await click(panel()!.querySelector<HTMLElement>('[aria-label="Stop filtering by Type"]')!);
    expect(document.activeElement).toBe(property("type"));
    expect(token()).toBeNull();
  });

  it("ends the text, the filters and the chain with ×, and puts the focus in the text", async () => {
    const onAction = vi.fn();
    const input = await draw({
      ...type,
      text: "saved",
      focus: { id: 60295, chain: true },
      onAction,
    });
    await click(clearButton());
    expect(onAction).toHaveBeenCalledWith("clear");
    expect(input.value).toBe("");
    expect(token()).toBeNull();
    expect(el!.textContent).not.toContain("60295");
    expect(clearButton()).toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it("turns what is filtered into a number: three properties, or too little room", async () => {
    await draw({
      filters: [
        { property: "type", values: ["Bug"] },
        { property: "tags", values: ["api"] },
      ],
    });
    expect(token().textContent).toBe("Type, Tags");
    await act(async () => root!.unmount());
    el!.remove();
    await draw(
      {
        filters: [
          { property: "type", values: ["Bug"] },
          { property: "tags", values: ["api"] },
          { property: "effort", values: ["3"] },
        ],
      },
      480,
    );
    expect(token().textContent).toBe("3");
    await act(async () => root!.unmount());
    el!.remove();
    const input = await draw({ ...type, focus: { id: 60295, chain: true }, result: found }, 340);
    await expect.poll(() => token().textContent).toBe("1");
    expect(input.offsetWidth).toBeGreaterThan(0);
    el!.style.width = "480px";
    await expect.poll(() => token().textContent).toBe("Type:Bug");
    expect(input.offsetWidth).toBeGreaterThanOrEqual(80);
  });

  it("names the filters in a tooltip, and leaves out one not applied", async () => {
    await draw({
      filters: [
        { property: "type", values: ["Bug"] },
        { property: "effort", values: [], from: 8, to: 5 },
      ],
    });
    expect(token().textContent).toBe("Type:Bug");
    await act(() => userEvent.hover(token()));
    await expect.poll(() => document.querySelector('[role="tooltip"] dl')).not.toBeNull();
    expect(document.querySelector('[role="tooltip"] dl')!.textContent).toBe("TypeBug");
    expect(clearButton()).not.toBeNull();
  });

  it("fits the longest words of the matches", async () => {
    await draw({ text: "refund", result: { count: 0, position: 0, undrawn: true } });
    const words = el!.querySelector<HTMLElement>('[title="not shown on this board"]')!;
    expect(words.scrollWidth).toBeLessThanOrEqual(words.clientWidth);
  });

  it("says that the matches are similar, in 152 px that walking does not change", async () => {
    const similar = { count: 1240, position: 0, undrawn: false, similarTo: "mnitor" };
    await draw({ text: "mnitor", result: similar });
    const matches = () => named("Previous match").parentElement!;
    const words = () => matches().querySelector<HTMLElement>("span[aria-hidden]")!;
    const status = () => matches().querySelector('[role="status"]')!.textContent;
    expect(matches().getBoundingClientRect().width).toBe(152);
    expect([words().textContent, status()]).toEqual([
      "1240 similar",
      "No exact match, 1240 similar",
    ]);
    const left = named("Previous match").getBoundingClientRect().left;
    await act(() => userEvent.hover(words()));
    await expect
      .poll(() => document.querySelector('[role="tooltip"]')?.textContent)
      .toBe("Nothing on the board has “mnitor”. 1240 matches have similar words.");
    await act(async () => root!.unmount());
    el!.remove();
    await draw({ text: "mnitor", result: { ...similar, position: 120 } });
    expect([words().textContent, status()]).toEqual(["120 of 1240 similar", "120 of 1240 similar"]);
    expect(words().scrollWidth).toBeLessThanOrEqual(words().clientWidth);
    expect(named("Previous match").getBoundingClientRect().left).toBe(left);
  });

  it("is disabled with nothing to filter", async () => {
    const input = await draw({ disabled: true, view: "list" });
    expect(input.disabled).toBe(true);
    expect(funnel().disabled).toBe(true);
    expect(panel()).toBeNull();
  });
});
