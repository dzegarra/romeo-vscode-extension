import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import "../../tokens.css";
import { SidebarView } from "./SidebarView.tsx";

// The overlay scrollbar (022 FR-016): the native bar is hidden, the thumb shows only on overflow
// and the content is as wide with it as without it.

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
  await page.viewport(414, 896);
});

async function mount(lines: number) {
  await page.viewport(300, 400);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <SidebarView>
        {Array.from({ length: lines }, (_, n) => (
          <p key={n} data-line="" style={{ margin: 0 }}>
            Line {n}
          </p>
        ))}
      </SidebarView>,
    ),
  );
}
const thumb = () => document.querySelector<HTMLElement>("[data-scroll-thumb]");
const width = () =>
  document.querySelector<HTMLElement>("[data-line]")!.getBoundingClientRect().width;

describe("SidebarView overlay scrollbar", () => {
  it("shows no thumb and no native bar while the content fits", async () => {
    await mount(2);
    expect(thumb()).toBeNull();
    expect(getComputedStyle(document.documentElement).scrollbarWidth).toBe("none");
  });

  it("shows a thumb on overflow and keeps the content width", async () => {
    await mount(2);
    const fits = width();
    await act(async () => root?.unmount());
    host?.remove();
    await mount(60);
    await expect.poll(() => thumb()).not.toBeNull();
    expect(width()).toBe(fits);
    expect(document.documentElement.clientWidth).toBe(window.innerWidth);
    const t = thumb()!.getBoundingClientRect();
    expect(t.height).toBeGreaterThan(0);
    expect(t.right).toBeCloseTo(window.innerWidth, 0);
    await act(async () => {
      window.scrollTo({ top: 200, behavior: "instant" });
    });
    await expect.poll(() => thumb()!.getBoundingClientRect().top).toBeGreaterThan(t.top);
  });
});
