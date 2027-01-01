import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../../fonts.ts";
import "../../tailwind.css";
import "../../tokens.css";
import type { Filter } from "../../../core/find/filters.ts";
import { Board } from "../BoardFilter/storyBoard.tsx";

// 062 FR-016 to FR-018, FR-024: the chip row.
let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  el?.remove();
  el = root = undefined;
});

async function draw(filters: Filter[]) {
  el = document.createElement("div");
  el.style.width = "700px";
  document.body.append(el);
  root = createRoot(el);
  await act(async () => root!.render(<Board filters={filters} />));
  await document.fonts.ready;
}

const press = (keys: string) => act(() => userEvent.keyboard(keys));
const row = () => el!.querySelector<HTMLElement>('[role="group"][aria-label="Filters"]');
const named = (name: string) =>
  [...el!.querySelectorAll("button")].find((b) => (b.ariaLabel ?? b.textContent) === name)!;

describe("FilterChips", () => {
  it("reads the filters in the order of the list, and moves the focus on a removal", async () => {
    await draw([
      { property: "effort", values: [], from: 5, to: 8 },
      { property: "badges", values: ["late", "noSprint"] },
      { property: "tags", values: ["web", "api", "data"] },
    ]);
    expect(row()!.children).toHaveLength(4);
    const tags = named("Tags: api, data, web");
    expect(tags.textContent).toBe("Tags: api, data +1");
    const badges = named("Badges: LATE, No sprint");
    expect(badges.textContent).toBe("Badges:LATENo sprint");
    named("Stop filtering by Tags").focus();
    await press("{Enter}");
    expect(document.activeElement).toBe(badges);
    named("Stop filtering by Effort").focus();
    await press("{Enter}");
    expect(document.activeElement).toBe(named("Filter: 1 in use"));
    named("Clear all").focus();
    await press("{Enter}");
    expect(row()).toBeNull();
    expect(document.activeElement).toBe(named("Filter"));
  });

  it("opens the values of a chip, and is 344 px at most", async () => {
    await draw([{ property: "tags", values: ["a very long tag ".repeat(8), "api"] }]);
    const chip = row()!.firstElementChild!;
    expect(chip.getBoundingClientRect().width).toBeLessThanOrEqual(344);
    await act(() => userEvent.click(chip.querySelector("button")!));
    await expect
      .poll(() => document.querySelector('[role="dialog"]')?.getAttribute("aria-label"))
      .toBe("Filter by Tags");
  });
});
