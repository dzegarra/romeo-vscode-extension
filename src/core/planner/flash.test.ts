import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FLASH_CLASS,
  FLASH_MS,
  findCard,
  flashAfterScroll,
  flashCard,
  type FlashArea,
  type FlashElement,
} from "./flash";

const element = (token: string, x = 0): FlashElement & { lit: () => boolean } => {
  const classes = new Set<string>();
  return {
    getBoundingClientRect: () => ({ left: x, top: 0, width: 10, height: 10 }),
    getAttribute: (name) => (name === "data-hover" ? token : null),
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
    offsetWidth: 0,
    lit: () => classes.has(FLASH_CLASS),
  };
};

const areaOf = (elements: ReturnType<typeof element>[]) => {
  const listeners: (() => void)[] = [];
  const area: FlashArea = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    querySelectorAll: (selector) =>
      selector.startsWith(".") ? elements.filter((e) => e.lit()) : elements,
    addEventListener: (_type, listener) => listeners.push(listener),
    removeEventListener: () => undefined,
  };
  return { area, listeners };
};

describe("flash (PLANNER-67)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("finds the card nearest the middle of the view, none when not drawn", () => {
    const far = element("feat:3", 900);
    const near = element("feat:3", 40);
    const { area } = areaOf([far, near, element("pbi:1")]);
    expect(findCard(area, "feat:3")).toBe(near);
    expect(findCard(area, "pbi:99")).toBeUndefined();
  });

  it("flashes one card for 10 s and takes the highlight off the previous one", () => {
    const a = element("pbi:1");
    const b = element("feat:3");
    const { area } = areaOf([a, b]);
    expect(flashCard(area, "pbi:1")).toBe(true);
    expect(a.lit()).toBe(true);
    expect(flashCard(area, "feat:3")).toBe(true);
    expect(a.lit()).toBe(false);
    expect(b.lit()).toBe(true);
    vi.advanceTimersByTime(FLASH_MS + 200);
    expect(b.lit()).toBe(false);
    expect(flashCard(area, undefined)).toBe(false);
  });

  it("flashes after scrollend, or after a second without it", () => {
    const a = element("pbi:1");
    const { area, listeners } = areaOf([a]);
    flashAfterScroll(area, "pbi:1", true);
    expect(a.lit()).toBe(false);
    listeners[0]?.();
    vi.advanceTimersByTime(20);
    expect(a.lit()).toBe(true);
    const b = element("pbi:2");
    flashAfterScroll(areaOf([b]).area, "pbi:2", true);
    vi.advanceTimersByTime(1100);
    expect(b.lit()).toBe(true);
  });

  it("does not wait when there is no scroll, and gives up after ten frames", () => {
    const c = element("pbi:3");
    flashAfterScroll(areaOf([c]).area, "pbi:3", false);
    vi.advanceTimersByTime(20);
    expect(c.lit()).toBe(true);
    flashAfterScroll(areaOf([]).area, "pbi:9", false);
    vi.advanceTimersByTime(1000);
    expect(vi.getTimerCount()).toBeLessThanOrEqual(1);
  });
});
