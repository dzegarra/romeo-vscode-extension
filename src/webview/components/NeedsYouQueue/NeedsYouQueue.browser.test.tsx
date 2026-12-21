import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { cdp } from "vitest/browser";
import "../../tokens.css";
import { NeedsYouQueue } from "./NeedsYouQueue.tsx";

// The line of a source being read again (019 T030, FR-009): under 340 px of sidebar only the turning
// glyph is drawn; the word stays for screen readers and as the tooltip.

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
  await cdp().send("Emulation.setEmulatedMedia", { features: [] });
});

async function draw(width: number, retrying = true) {
  host = document.createElement("div");
  host.style.width = `${width}px`;
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <NeedsYouQueue
        missing={["reviews", "pullRequests"]}
        retrying={retrying ? ["reviews"] : []}
        onRetry={() => {}}
      />,
    ),
  );
}
const status = () => document.querySelector<HTMLElement>('[role="status"]')!;
const word = () => status().querySelector<HTMLElement>(":scope > span:last-child")!;
const lines = () => [...document.querySelectorAll<HTMLElement>('[aria-label="Not loaded"] li')];

describe("NeedsYouQueue Retrying line (019 T030)", () => {
  it("at 300 px only the glyph is visible: the word is clipped to 1x1 but still there, and is the tooltip", async () => {
    await draw(300);
    const box = word().getBoundingClientRect();
    expect([box.width, box.height]).toEqual([1, 1]);
    expect(status().textContent).toBe("Retrying…");
    expect(status().title).toBe("Retrying…");
    // The box around the turning drawing, whose own rectangle grows as it turns.
    const glyph = status().querySelector("svg")!.parentElement!.getBoundingClientRect();
    expect(glyph.width).toBe(12);
    // No trailing gap: the status is the glyph and its padding only.
    expect(status().getBoundingClientRect().width).toBeLessThanOrEqual(glyph.width + 8);
  });

  it("at 340 px the word is visible, and the title is there too", async () => {
    await draw(340);
    expect(word().getBoundingClientRect().width).toBeGreaterThan(30);
    expect(status().title).toBe("Retrying…");
  });

  it("the container's own width decides: 324 px shows the word, 323 px does not", async () => {
    await draw(324);
    expect(word().getBoundingClientRect().width).toBeGreaterThan(1);
    await act(async () => root!.unmount());
    host!.remove();
    await draw(323);
    expect(word().getBoundingClientRect().width).toBe(1);
  });

  it("the row keeps its height and the message is cut no more than needed", async () => {
    await draw(300);
    const [busy, failed] = lines();
    expect(busy!.getBoundingClientRect().height).toBe(failed!.getBoundingClientRect().height);
    const text = busy!.querySelector<HTMLElement>("span")!;
    // The row's 16 px of padding, the 13 px icon and two 6 px gaps are the rest of the line.
    const rest = 16 + 13 + 12 + status().getBoundingClientRect().width;
    expect(text.getBoundingClientRect().width).toBeCloseTo(300 - rest, 0);
    expect(busy!.scrollWidth).toBeLessThanOrEqual(busy!.clientWidth);
  });

  it("the spinner turns, and slows down with reduced motion (emulated media, not a stub)", async () => {
    await draw(300);
    const turn = () =>
      status()
        .querySelector("svg")!
        .getAnimations()
        .map((a) => a.effect!.getTiming().duration);
    expect(turn()).toEqual([850]);
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    expect(turn()).toEqual([2000]);
  });

  it("the failed line is the same at every width: Retry stays and the text ellipsizes", async () => {
    await draw(260, false);
    const row = lines()[0]!;
    expect(row.querySelector("button")!.textContent).toBe("Retry");
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  });
});
