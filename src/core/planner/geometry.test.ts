import { describe, expect, it } from "vitest";
import {
  AXIS_H,
  boardX,
  boxInView,
  clampStep,
  DEFAULT_STEP,
  dayAtX,
  dayUnder,
  dayX,
  inWindow,
  INSET,
  isEagle,
  LABEL_W,
  parseWindowKey,
  percentOfDay,
  pxPerWeekOf,
  renderWindow,
  scrollAfterStep,
  scrollToDay,
  spanBox,
  spanOutOfView,
  sprintSpan,
  visibleDays,
  windowKey,
  ZOOM_STEPS,
} from "./geometry";

const START = 20_000;

describe("planner geometry in days", () => {
  it("x is (day - release start) x px per week / 7", () => {
    expect(dayX(START, START, 80)).toBe(0);
    expect(dayX(START + 7, START, 80)).toBe(80);
    expect(dayX(START + 14, START, 120)).toBe(240);
    expect(boardX(START + 7, START, 80)).toBe(LABEL_W + 80);
    expect(dayAtX(80, START, 80)).toBe(START + 7);
    expect(dayUnder(LABEL_W + 85, START, 80)).toBe(START + 7);
  });

  it("has eight zoom steps, 80 by default, eagle view below 80", () => {
    expect([...ZOOM_STEPS]).toEqual([30, 40, 60, 80, 120, 160, 200, 240]);
    expect(pxPerWeekOf(DEFAULT_STEP)).toBe(80);
    expect(isEagle(60)).toBe(true);
    expect(isEagle(80)).toBe(false);
    expect(clampStep(99)).toBe(7);
    expect(clampStep(-1)).toBe(0);
    expect(clampStep("x")).toBe(DEFAULT_STEP);
  });

  it("a sprint spans [start, finish + 1)", () => {
    const span = sprintSpan(START, START + 13);
    expect(span).toEqual({ from: START, to: START + 14 });
    const box = spanBox(span.from, span.to, START, 80, "item");
    expect(box.w).toBe(160 - 2 * INSET.item);
    expect(box.x).toBe(LABEL_W + INSET.item);
  });

  it("insets by level and never gives a negative width", () => {
    expect(spanBox(START, START + 7, START, 80, "epic")).toEqual({ x: LABEL_W + 2, w: 76 });
    expect(spanBox(START, START, START, 30, "item").w).toBe(0);
  });

  it("percentOfDay clamps to the strip", () => {
    expect(percentOfDay(START + 5, START, START + 10)).toBe(50);
    expect(percentOfDay(START - 5, START, START + 10)).toBe(0);
    expect(percentOfDay(START + 50, START, START + 10)).toBe(100);
    expect(percentOfDay(START, START, START)).toBe(0);
  });

  it("the label column covers the first pixels of the viewport", () => {
    const box = { left: 0, top: 0, width: LABEL_W + 160, height: 400 };
    expect(visibleDays(box, START, 80)).toEqual({ from: START, to: START + 14 });
    expect(scrollToDay(START + 14, START, 80, LABEL_W + 160)).toBe(160 - 80);
    expect(scrollToDay(START, START, 80, 100)).toBe(0);
    expect(spanOutOfView({ from: START + 20, to: START + 30 }, box, START, 80)).toBe(true);
    expect(spanOutOfView({ from: START + 10, to: START + 30 }, box, START, 80)).toBe(false);
  });

  it("the render window is the visible days +- 14 in 7-day buckets", () => {
    const box = { left: 80 * 10 + 40, top: 0, width: LABEL_W + 160, height: 500 };
    // visible: day 73.5 to 87.5 from the start
    const window = renderWindow(box, START, 80);
    expect(window.d0).toBe(START + 56);
    expect(window.d1).toBe(START + 105);
    expect((window.d0 - START) % 7).toBe(0);
    expect(window.y0).toBe(0);
    expect(window.y1).toBe(960);
    // a scroll of a few pixels changes nothing
    expect(windowKey(renderWindow({ ...box, left: box.left + 3 }, START, 80))).toBe(
      windowKey(window),
    );
    expect(parseWindowKey(windowKey(window))).toEqual(window);
  });

  it("inWindow tests days and heights", () => {
    const window = { d0: 100, d1: 200, y0: 0, y1: 500 };
    expect(inWindow(window, { y: 10, h: 20, from: 150, to: 160 })).toBe(true);
    expect(inWindow(window, { y: 10, h: 20, from: 200, to: 210 })).toBe(false);
    expect(inWindow(window, { y: 10, h: 20, from: 90, to: 100 })).toBe(false);
    expect(inWindow(window, { y: 600, h: 20, from: 150, to: 160 })).toBe(false);
  });

  it("zooming keeps the day under the cursor", () => {
    const cursor = 100;
    const before = dayAtX(50 + cursor - LABEL_W, START, 80);
    const left = scrollAfterStep(50, cursor, 80, 160);
    expect(dayAtX(left + cursor - LABEL_W, START, 160)).toBeCloseTo(before, 6);
  });

  it("boxInView ignores what is under the labels or the axis", () => {
    const view = { scrollLeft: 0, scrollTop: 0, width: 800, height: 600 };
    expect(boxInView({ x: LABEL_W, y: 0, w: 100, h: 20 }, view)).toBe(true);
    expect(boxInView({ x: 10, y: 0, w: 100, h: 20 }, view)).toBe(false);
    expect(boxInView({ x: LABEL_W, y: 0, w: 100, h: 20 }, { ...view, scrollTop: AXIS_H + 1 })).toBe(
      false,
    );
    expect(boxInView({ x: 600, y: 0, w: 100, h: 20 }, { ...view, covered: 300 })).toBe(false);
    // the real axis height replaces AXIS_H: a taller axis puts the box lower, so it can fall off the bottom
    const short = { ...view, height: 100 };
    expect(boxInView({ x: LABEL_W, y: 0, w: 100, h: 20 }, { ...short, axis: 20 })).toBe(true);
    expect(boxInView({ x: LABEL_W, y: 0, w: 100, h: 20 }, { ...short, axis: 90 })).toBe(false);
  });
});
