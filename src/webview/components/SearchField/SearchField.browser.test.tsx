import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../fonts.ts";
import "../../tailwind.css";
import "../../tokens.css";
import { SearchField, type SearchFieldProps } from "./SearchField.tsx";
import { SearchMatches } from "./SearchMatches.tsx";

let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  el?.remove();
  el = root = undefined;
});

const draw = async (props: Partial<SearchFieldProps>) => {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  await act(async () => root!.render(<SearchField label="Search" {...props} />));
  return el.querySelector("input")!;
};
const esc = async (input: HTMLInputElement) => {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(async () => input.dispatchEvent(event));
};

describe("SearchField", () => {
  it("Esc empties the text and stops there; with no text it goes on", async () => {
    const outside = vi.fn();
    document.addEventListener("keydown", outside);
    const onValueChange = vi.fn();
    const input = await draw({ value: "saved", onValueChange });
    await esc(input);
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("");
    expect(outside).not.toHaveBeenCalled();
    await act(async () => root!.render(<SearchField label="Search" value="" />));
    await esc(input);
    expect(outside).toHaveBeenCalledOnce();
    document.removeEventListener("keydown", outside);
  });

  it("leaves Esc to a composite that handles it", async () => {
    const onValueChange = vi.fn();
    const input = await draw({
      value: "saved",
      onValueChange,
      onKeyDown: (event) => event.preventDefault(),
    });
    await esc(input);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("the clear button empties the text and gives the focus back", async () => {
    const onValueChange = vi.fn();
    const input = await draw({ value: "saved", onValueChange });
    await act(async () => el!.querySelector("button")!.click());
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("");
    expect(document.activeElement).toBe(input);
  });

  it("holds an example, erases it and types the next one; nothing once typed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const placeholder = ["#16", "Saved card"];
      await draw({ value: "", placeholder });
      const shown = () => el!.querySelector('[class*="SearchField__example"]')?.textContent;
      const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
      expect(shown()).toBe("#16");
      await wait(2000);
      expect(shown()).toBe("#1");
      await wait(2 * 32);
      expect(shown()).toBe("");
      await wait(400);
      expect(shown()).toBe("S");
      await wait(9 * 32);
      expect(shown()).toBe("Saved card");
      await wait(2000 + 9 * 32 + 400 + 2 * 32);
      expect(shown()).toBe("#16");
      await act(async () =>
        root!.render(<SearchField label="Search" value="a" placeholder={placeholder} />),
      );
      expect(shown()).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("says there is no match in the field, and has no arrows with nothing to walk", async () => {
    const shown = (count: number) => (
      <SearchMatches result={{ count, position: 0, undrawn: false }} />
    );
    await draw({ value: "", end: shown(0) });
    expect(el!.querySelector('[role="status"]')!.textContent).toBe("no match");
    await act(async () => root!.render(<SearchField label="Search" value="" end={shown(3)} />));
    expect(el!.querySelector('[role="status"]')!.textContent).toBe("3 matches");
    expect(el!.querySelector("button")).toBeNull();
  });

  it("one example stays still, with no cursor", async () => {
    await draw({ value: "", placeholder: ["#16"] });
    expect(el!.querySelector('[class*="SearchField__placeholder"]')!.textContent).toBe("#16");
  });

  it.each([
    [true, 24, 14],
    [false, 32, 16],
  ])("compact %s is %i px high, with a %i px glass", async (compact, height, glass) => {
    await draw({ compact });
    expect(el!.querySelector("svg")!.getBoundingClientRect().width).toBe(glass);
    expect(el!.querySelector<HTMLElement>('[data-slot="input-group"]')!.offsetHeight).toBe(height);
  });
});
