import { composeStories } from "@storybook/react-vite";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import * as stories from "./DaysOffCalendar.stories.tsx";

const { RangeSelected } = composeStories(stories);

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

async function draw(onChange: () => void) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<RangeSelected onChange={onChange} />));
  return host;
}

const removeShown = (h: HTMLElement) =>
  [...h.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Remove");

async function click(el: Element) {
  const r = el.getBoundingClientRect();
  const at = { bubbles: true, button: 0, pointerId: 1, clientX: r.x + 2, clientY: r.y + 2 };
  await act(async () => el.dispatchEvent(new PointerEvent("pointerdown", at)));
  await act(async () => el.dispatchEvent(new PointerEvent("pointerup", at)));
}

describe("DaysOffCalendar: a click on the selected range", () => {
  for (const which of ["first", "last", "middle"] as const) {
    it(`on its ${which} day unselects it, with no change`, async () => {
      const onChange = vi.fn();
      const h = await draw(onChange);
      expect(removeShown(h)).toBe(true);
      const days = [...h.querySelectorAll<HTMLElement>("[data-day]")].filter((c) =>
        c.className.includes("sel"),
      );
      const cell = which === "first" ? days[0] : which === "last" ? days.at(-1) : days[1];
      await click(cell!);
      expect(onChange).not.toHaveBeenCalled();
      expect(removeShown(h)).toBe(false);
    });
  }
});
