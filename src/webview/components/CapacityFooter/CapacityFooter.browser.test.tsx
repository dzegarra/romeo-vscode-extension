import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cdp } from "vitest/browser";
import "../../tailwind.css";
import "../../tokens.css";
import { EditingLine } from "../EditingLine/EditingLine.tsx";
import { CapacityFooter } from "./CapacityFooter.tsx";

// 059 FR-004, FR-017: the footer's change of mode, in a real browser (transitions need CSS).
let root: Root | undefined;
let el: HTMLDivElement;

// No VS Code theme here: the two colours the tint is mixed from, set on the root where the tokens resolve.
const THEME = {
  "--vscode-sideBar-background": "#181818",
  "--vscode-editorWarning-foreground": "#cca700",
};

const draw = async (editing: boolean) => {
  if (!root) {
    for (const [k, v] of Object.entries(THEME)) document.documentElement.style.setProperty(k, v);
    el = document.createElement("div");
    el.style.width = "700px";
    document.body.append(el);
    root = createRoot(el);
  }
  await act(async () =>
    root!.render(<CapacityFooter upToDate editing={editing} line={<EditingLine minutes={4} />} />),
  );
};
const reduce = (value: "reduce" | "no-preference") =>
  cdp().send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value }],
  });
const footer = () => el.querySelector("footer")!;
const layers = () => [...el.querySelectorAll<HTMLElement>("[data-shown]")];
const settle = () => Promise.all(document.getAnimations().map((a) => a.finished));
const look = () => ({
  background: getComputedStyle(footer()).backgroundColor,
  layers: layers().map((l) => getComputedStyle(l).opacity),
  inert: layers().map((l) => l.inert),
  height: footer().getBoundingClientRect().height,
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  el.remove();
  for (const k of Object.keys(THEME)) document.documentElement.style.removeProperty(k);
  await cdp().send("Emulation.setEmulatedMedia", { features: [] });
});

describe("edit mode transition", () => {
  it("settles in both modes and keeps the footer's size", async () => {
    await reduce("no-preference");
    await draw(false);
    const locked = look();
    expect(locked).toMatchObject({ layers: ["1", "0"], inert: [false, true] });

    await draw(true);
    expect(document.getAnimations().length).toBeGreaterThan(0);
    const ends = document.getAnimations().map((a) => Number(a.effect!.getComputedTiming().endTime));
    expect(Math.max(...ends)).toBeLessThan(500);
    await settle();
    expect(look()).toMatchObject({
      layers: ["0", "1"],
      inert: [true, false],
      height: locked.height,
    });
    expect(look().background).not.toBe(locked.background);

    await draw(false);
    await settle();
    expect(look()).toEqual(locked);
  });

  it("is instant with reduced motion", async () => {
    await reduce("reduce");
    await draw(false);
    const locked = look();
    await draw(true);
    expect(look()).toMatchObject({ layers: ["0", "1"] });
    expect(look().background).not.toBe(locked.background);
    expect(document.getAnimations()).toHaveLength(0);
    await draw(false);
    expect(look()).toEqual(locked);
  });
});

describe("calendar notes", () => {
  it("answer the click, and Retry waits while it reads (061)", async () => {
    const show = vi.fn();
    const retry = vi.fn();
    const reconnect = vi.fn();
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    const render = (retrying: boolean) =>
      act(async () =>
        root!.render(
          <CapacityFooter
            calendarDays={8}
            onShowCalendarDays={show}
            calendarUnread={{ since: "Dec 8", retrying }}
            onRetryCalendar={retry}
            onReconnectCalendar={reconnect}
          />,
        ),
      );
    const click = (text: string) =>
      act(async () =>
        [...el.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!.click(),
      );
    await render(false);
    await click("8 possible days off");
    await click("Retry");
    await click("Connect again");
    expect([show, retry, reconnect].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);

    await render(true);
    await click("Reading");
    expect(retry).toHaveBeenCalledOnce();
  });
});
