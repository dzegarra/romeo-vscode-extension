import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../fonts.ts";
import "../../tailwind.css";
import "../../tokens.css";
import { FindBox } from "./FindBox.tsx";

// 042 FR-002, FR-003: the keys, the count and the chip of the search box.
let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  el?.remove();
  el = root = undefined;
});

const handlers = () => ({
  onChange: vi.fn(),
  onClear: vi.fn(),
  onEscape: vi.fn(),
  onNext: vi.fn(),
  onPrevious: vi.fn(),
});

const draw = async (props: Partial<ComponentProps<typeof FindBox>>, width = 320) => {
  el = document.createElement("div");
  el.style.width = `${String(width)}px`;
  document.body.append(el);
  root = createRoot(el);
  const all = { value: "saved", ...handlers(), ...props };
  await act(async () => root!.render(<FindBox {...all} />));
  await document.fonts.ready;
  return all;
};

const press = (key: string, shiftKey = false) => {
  const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  el!.querySelector("input")!.dispatchEvent(event);
  return event;
};

describe("FindBox", () => {
  it("walks with the arrows and Enter, and hands Esc to the page", async () => {
    const calls = await draw({});
    for (const [key, shift] of [
      ["ArrowDown", false],
      ["Enter", false],
      ["ArrowUp", false],
      ["Enter", true],
      ["Escape", false],
    ] as const)
      expect(press(key, shift).defaultPrevented).toBe(true);
    expect(calls.onNext).toHaveBeenCalledTimes(2);
    expect(calls.onPrevious).toHaveBeenCalledTimes(2);
    expect(calls.onEscape).toHaveBeenCalledTimes(1);
    // Shift + Down selects text.
    expect(press("ArrowDown", true).defaultPrevented).toBe(false);
  });

  it("says the count only while searching, and offers arrows only with matches", async () => {
    await draw({ value: "s" });
    const status = () => el!.querySelector('[role="status"]')!.textContent;
    const buttons = () => [...el!.querySelectorAll("button")].map((b) => b.ariaLabel);
    expect(status()).toBe("");
    expect(buttons()).toEqual(["Clear the search (Esc)"]);
    await act(async () =>
      root!.render(
        <FindBox
          {...handlers()}
          value="saved"
          result={{ count: 12, position: 3, undrawn: false }}
        />,
      ),
    );
    expect(status()).toBe("3 of 12");
    expect(buttons()).toHaveLength(3);
  });

  it.each([
    [250, false],
    [320, true],
  ])("at %i px shows the words of the chain chip: %s", async (width, words) => {
    await draw(
      { focus: { id: 60295, chain: true }, result: { count: 3, position: 2, undrawn: false } },
      width,
    );
    const chainOf = [...el!.querySelectorAll("span")].find((x) => x.textContent === "Chain of ")!;
    expect(getComputedStyle(chainOf).display !== "none").toBe(words);
    const frame = el!.querySelector<HTMLElement>('[data-slot="input-group"]')!;
    expect(frame.offsetHeight).toBe(24);
    expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
  });
});
