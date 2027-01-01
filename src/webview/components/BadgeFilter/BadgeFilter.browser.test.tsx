import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../fonts.ts";
import "../../tailwind.css";
import "../../tokens.css";
import type { FindBadge } from "../../../core/find/query.ts";
import { BadgeFilter } from "./BadgeFilter.tsx";

// 042 FR-008: the Badges button and its list.
let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  el?.remove();
  el = root = undefined;
});

function Filter() {
  const [ticked, setTicked] = useState<FindBadge[]>([]);
  return (
    <BadgeFilter
      rows={[
        { badge: "late", count: 4 },
        { badge: "sprint", count: 2 },
        { badge: "noSprint", count: 12 },
      ]}
      ticked={ticked}
      onToggle={(badge) =>
        setTicked((old) => (old.includes(badge) ? old.filter((b) => b !== badge) : [...old, badge]))
      }
    />
  );
}

const click = (node: HTMLElement) => act(async () => node.click());

describe("BadgeFilter", () => {
  it("keeps its width and the list open while ticking, and Clear unticks all", async () => {
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    await act(async () => root!.render(<Filter />));
    await document.fonts.ready;
    const trigger = el.querySelector("button")!;
    const width = () => trigger.getBoundingClientRect().width;
    expect(width()).toBe(112);
    await click(trigger);
    const boxes = () => [...document.querySelectorAll<HTMLElement>('[role="checkbox"]')];
    await click(boxes()[2]!);
    expect(trigger.ariaLabel).toBe("Badges: No sprint");
    expect(trigger.textContent).toContain("No sprint");
    await click(boxes()[0]!);
    await click(boxes()[1]!);
    expect(trigger.ariaLabel).toBe("Badges: late, sprint, No sprint");
    expect(trigger.textContent).toContain("LATE+2");
    expect(width()).toBe(112);
    expect(trigger.scrollWidth).toBeLessThanOrEqual(trigger.clientWidth);
    const clear = [...document.querySelectorAll("button")].find((b) => b.textContent === "Clear")!;
    await click(clear);
    expect(trigger.ariaLabel).toBe("Badges");
    expect(boxes()).toHaveLength(3);
  });
});
