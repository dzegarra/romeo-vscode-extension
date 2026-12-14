import { describe, expect, it } from "vitest";
import {
  CLICK_SLOP,
  GESTURE_PAUSE,
  isClick,
  NO_WHEEL,
  stepsFromPx,
  wheelEvent,
  type WheelInput,
} from "./barGesture.ts";

const ev = (over: Partial<WheelInput> = {}): WheelInput => ({
  at: 1000,
  deltaX: 0,
  deltaY: -100,
  deltaMode: 0,
  shift: false,
  ctrl: false,
  onActivity: true,
  ...over,
});

describe("wheelEvent", () => {
  it("a notch up on an activity raises one step, a notch down lowers one", () => {
    expect(wheelEvent(NO_WHEEL, ev())).toMatchObject({ action: "edit", notches: 1 });
    expect(wheelEvent(NO_WHEEL, ev({ deltaY: 100 }))).toMatchObject({
      action: "edit",
      notches: -1,
    });
  });
  it("line mode counts as notches too", () => {
    expect(wheelEvent(NO_WHEEL, ev({ deltaMode: 1, deltaY: -3 }))).toMatchObject({ notches: 1 });
  });
  it("small trackpad deltas add up to a notch", () => {
    let state = NO_WHEEL;
    const steps: number[] = [];
    for (let i = 0; i < 5; i++) {
      const out = wheelEvent(state, ev({ at: 1000 + i * 16, deltaY: -20 }));
      state = out.state;
      steps.push(out.notches);
    }
    expect(steps).toEqual([0, 0, 0, 1, 0]);
  });
  it("a gesture that started off the activity keeps scrolling until a 0.4 s pause", () => {
    const first = wheelEvent(NO_WHEEL, ev({ onActivity: false }));
    expect(first.action).toBe("scroll");
    const over = wheelEvent(first.state, ev({ at: 1100 }));
    expect(over).toMatchObject({ action: "scroll", notches: 0 });
    const later = wheelEvent(over.state, ev({ at: 1100 + GESTURE_PAUSE + 1 }));
    expect(later).toMatchObject({ action: "edit", notches: 1 });
  });
  it("Shift, Ctrl and horizontal moves never edit", () => {
    expect(wheelEvent(NO_WHEEL, ev({ shift: true })).action).toBe("scroll");
    expect(wheelEvent(NO_WHEEL, ev({ ctrl: true })).action).toBe("scroll");
    expect(wheelEvent(NO_WHEEL, ev({ deltaX: 150, deltaY: -10 })).action).toBe("scroll");
  });
});

describe("the repeat key (FR-009)", () => {
  it("Ctrl as the key: a mouse notch edits and repeats; a pinch never edits", () => {
    expect(wheelEvent(NO_WHEEL, ev({ ctrl: true, repeatKey: "ctrl" }))).toMatchObject({
      action: "edit",
      notches: 1,
      repeat: true,
    });
    expect(wheelEvent(NO_WHEEL, ev({ ctrl: true, repeatKey: "ctrl", deltaY: -2.5 })).action).toBe(
      "scroll",
    );
  });
  it("another key set: Ctrl no longer edits, the key itself repeats", () => {
    expect(wheelEvent(NO_WHEEL, ev({ ctrl: true, repeatKey: "alt" })).action).toBe("scroll");
    expect(wheelEvent(NO_WHEEL, ev({ alt: true, repeatKey: "alt" }))).toMatchObject({
      action: "edit",
      repeat: true,
    });
    expect(wheelEvent(NO_WHEEL, ev({ repeatKey: "alt" }))).toMatchObject({
      action: "edit",
      repeat: false,
    });
  });
  it("Shift as the key: Shift + wheel (even as a horizontal delta) edits instead of panning", () => {
    expect(
      wheelEvent(NO_WHEEL, ev({ shift: true, repeatKey: "shift", deltaX: -100, deltaY: 0 })),
    ).toMatchObject({ action: "edit", notches: 1, repeat: true });
    expect(wheelEvent(NO_WHEEL, ev({ shift: true, repeatKey: "ctrl" })).action).toBe("scroll");
  });
});

describe("stepsFromPx", () => {
  it("rounds to half hours", () => {
    expect(stepsFromPx(10, 20)).toBe(1);
    expect(stepsFromPx(4, 20)).toBe(0);
    expect(stepsFromPx(-21, 20)).toBe(-2);
    expect(stepsFromPx(5, 0)).toBe(0);
  });
});

describe("isClick (051/FR-018)", () => {
  const down = { x: 100, y: 20 };
  it("a press that stays put or moves under 3 px is a click", () => {
    expect(isClick(down, down)).toBe(true);
    expect(isClick(down, { x: 102, y: 20 })).toBe(true);
    expect(isClick(down, { x: 101, y: 22 })).toBe(true);
  });
  it("3 px or more, in any direction, is a drag", () => {
    expect(CLICK_SLOP).toBe(3);
    expect(isClick(down, { x: 103, y: 20 })).toBe(false);
    expect(isClick(down, { x: 97, y: 20 })).toBe(false);
    expect(isClick(down, { x: 100, y: 23 })).toBe(false);
    expect(isClick(down, { x: 102, y: 22 })).toBe(true);
    expect(isClick(down, { x: 103, y: 23 })).toBe(false);
  });
  it("with no recorded press it is a click (a keyboard or scripted click)", () => {
    expect(isClick(undefined, down)).toBe(true);
  });
});
