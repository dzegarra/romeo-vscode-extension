import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tailwind.css";
import "../../tokens.css";
import { Select } from "./Select.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
});

describe("Select", () => {
  it.each([true, false])(
    "cuts a label that does not fit with an ellipsis, on one line (compact: %s)",
    async (compact) => {
      host = document.createElement("div");
      host.style.width = "90px";
      document.body.append(host);
      root = createRoot(host);
      await act(async () =>
        root!.render(
          <Select
            label="Activity"
            hideLabel
            compact={compact}
            value="a"
            options={[{ value: "a", label: "Same name as the value" }]}
          />,
        ),
      );
      const trigger = host.querySelector<HTMLElement>("[data-slot=select-trigger]")!;
      const label = host.querySelector<HTMLElement>("[data-slot=select-value]")!;
      const icon = host.querySelector<HTMLElement>("[data-slot=select-icon]")!;
      const box = trigger.getBoundingClientRect();
      expect(box.width).toBeLessThanOrEqual(90);
      expect(getComputedStyle(label).textOverflow).toBe("ellipsis");
      expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
      expect(label.getBoundingClientRect().height).toBeLessThanOrEqual(box.height);
      expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(
        icon.getBoundingClientRect().left,
      );
      expect(icon.getBoundingClientRect().right).toBeLessThanOrEqual(box.right);
    },
  );
});
