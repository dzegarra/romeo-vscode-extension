import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { TimelineLegend } from "./TimelineLegend.tsx";

// tokens.css reads the VS Code theme at :root; give it a dark one.
document.documentElement.style.setProperty("--vscode-sideBar-background", "#181818");
document.documentElement.style.setProperty("--vscode-foreground", "#cccccc");

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = host = undefined;
});

describe("TimelineLegend days", () => {
  it("is the last group, with the two keys and 30 x 16 swatches", async () => {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => root!.render(<TimelineLegend />));
    const dialog = host.querySelector("[role=dialog]")!;
    const titles = [...dialog.querySelectorAll("span")].filter((e) => e.textContent === "Days");
    expect(titles).toHaveLength(1);
    const group = titles[0]!.parentElement!;
    expect(group).toBe(dialog.lastElementChild);
    const keys = [...group.querySelectorAll("div > span")].filter((e) => e.children.length === 1);
    expect(keys.map((k) => k.textContent)).toEqual([
      "day off of a person",
      "weekend or team day off",
    ]);
    for (const k of keys) {
      const sw = k.firstElementChild as HTMLElement;
      const r = sw.getBoundingClientRect();
      expect([r.width, r.height]).toEqual([30, 16]);
      expect(getComputedStyle(sw).borderTopWidth).toBe("1px");
    }
    const [stripes, band] = keys.map((k) => getComputedStyle(k.firstElementChild!).backgroundImage);
    expect(stripes).toContain("repeating-linear-gradient(45deg");
    expect(band).toContain("linear-gradient");
    expect(band).not.toContain("repeating");
    // The shared band value resolves outside the grid, in the swatch itself.
    expect(band).toMatch(/7px.*21px/);
  });
});
