import { describe, expect, it } from "vitest";
import {
  clampLabelWidth,
  maxLabelWidth,
  sanitizeLabelWidth,
  widthAfterKey,
} from "./labelWidth";

describe("the label column width (014 T040)", () => {
  it("keeps the width between 200 px and 60% of the panel", () => {
    expect(clampLabelWidth(100, 1000)).toBe(200);
    expect(clampLabelWidth(450, 1000)).toBe(450);
    expect(clampLabelWidth(900, 1000)).toBe(600);
    expect(maxLabelWidth(1000)).toBe(600);
  });

  it("lets the minimum win in a panel under 334 px", () => {
    expect(maxLabelWidth(333)).toBe(200);
    expect(clampLabelWidth(300, 333)).toBe(200);
    expect(maxLabelWidth(334)).toBe(200);
    expect(maxLabelWidth(400)).toBe(240);
  });

  it("accepts only sane stored values", () => {
    expect(sanitizeLabelWidth(320.4)).toBe(320);
    for (const v of [undefined, "300", NaN, 50, 99999, null])
      expect(sanitizeLabelWidth(v)).toBe(300);
  });

  it("moves 16 px with the arrows, to the ends with Home/End, resets with Enter", () => {
    expect(widthAfterKey("ArrowRight", 300, 1000)).toBe(316);
    expect(widthAfterKey("ArrowLeft", 300, 1000)).toBe(284);
    expect(widthAfterKey("ArrowLeft", 205, 1000)).toBe(200);
    expect(widthAfterKey("ArrowRight", 595, 1000)).toBe(600);
    expect(widthAfterKey("Home", 400, 1000)).toBe(200);
    expect(widthAfterKey("End", 400, 1000)).toBe(600);
    expect(widthAfterKey("Enter", 400, 1000)).toBe(300);
    expect(widthAfterKey("a", 400, 1000)).toBeUndefined();
  });
});
