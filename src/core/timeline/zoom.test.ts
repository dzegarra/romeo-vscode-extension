import { describe, expect, it } from "vitest";
import {
  canZoomOut,
  dayMinWidth,
  drawnDayWidth,
  effectiveZoom,
  fitZoom,
  isOwnZoomEcho,
  isZoomWheel,
  scrollForNow,
  MAX_ZOOM,
  nextZoomIn,
  nextZoomOut,
  normalizeZoom,
  normalizeZoomModifier,
  scrollAfterZoom,
  wheelZoom,
  zoomKeyName,
} from "./zoom";

describe("zoom", () => {
  it("normalizes the stored value to 50..1000", () => {
    expect(normalizeZoom(10)).toBe(50);
    expect(normalizeZoom(5000)).toBe(1000);
    expect(normalizeZoom(120.4)).toBe(120);
    expect(normalizeZoom("x")).toBe(100);
    expect(dayMinWidth(200)).toBe(128);
  });

  it("fit: whole axis in the lanes, rounded down; unknown sizes give the minimum", () => {
    expect(fitZoom(640, 10)).toBe(100);
    expect(fitZoom(1000, 10)).toBe(156);
    expect(fitZoom(0, 10)).toBe(50);
    expect(fitZoom(500, 0)).toBe(50);
  });

  it("a stored zoom at or below fit draws as fit", () => {
    expect(effectiveZoom(100, 156)).toBe(156);
    expect(effectiveZoom(300, 156)).toBe(300);
    expect(effectiveZoom(100, 5000)).toBe(MAX_ZOOM);
    expect(drawnDayWidth(100, 156)).toBeCloseTo(99.84);
  });

  it("− and + step by 1.25 within [max(fit, 50), 1000]", () => {
    expect(nextZoomIn(100, 50)).toBe(125);
    expect(nextZoomOut(125, 50)).toBe(100);
    expect(nextZoomOut(100, 90)).toBe(90);
    expect(nextZoomOut(90, 90)).toBe(90);
    expect(nextZoomIn(900, 50)).toBe(1000);
    expect(nextZoomIn(1000, 50)).toBe(1000);
    // First + below fit grows what is seen
    expect(nextZoomIn(100, 160)).toBe(200);
  });

  it("always moves at least one point", () => {
    expect(nextZoomIn(50, 50)).toBe(63);
    expect(nextZoomOut(51, 50)).toBe(50);
  });

  it("zoom out is useful only above fit", () => {
    expect(canZoomOut(100, 100)).toBe(false);
    expect(canZoomOut(101, 100)).toBe(true);
    expect(canZoomOut(50, 20)).toBe(false);
  });

  it("a wheel notch is one step; small deltas add up; positive zooms out", () => {
    expect(wheelZoom(100, 50, -100)).toBe(125);
    expect(wheelZoom(125, 50, 100)).toBe(100);
    expect(wheelZoom(100, 50, -10)).toBeGreaterThan(100);
  });

  it("keeps the day under the pointer", () => {
    expect(scrollAfterZoom(0, 300, 200, 2)).toBe(100);
    expect(scrollAfterZoom(0, 100, 200, 0.5)).toBe(50);
  });

  it("modifier: ctrl (or cmd on macOS) vs shift", () => {
    const none = { ctrlKey: false, metaKey: false, shiftKey: false };
    expect(normalizeZoomModifier("shift")).toBe("shift");
    expect(normalizeZoomModifier("alt")).toBe("ctrl");
    expect(isZoomWheel({ ...none, ctrlKey: true }, "ctrl", false)).toBe(true);
    expect(isZoomWheel({ ...none, metaKey: true }, "ctrl", false)).toBe(false);
    expect(isZoomWheel({ ...none, metaKey: true }, "ctrl", true)).toBe(true);
    expect(isZoomWheel({ ...none, ctrlKey: true, shiftKey: true }, "ctrl", false)).toBe(false);
    expect(isZoomWheel({ ...none, shiftKey: true }, "shift", false)).toBe(true);
    expect(isZoomWheel({ ...none, shiftKey: true, ctrlKey: true }, "shift", false)).toBe(false);
    expect(zoomKeyName("ctrl", true)).toBe("Cmd");
    expect(zoomKeyName("ctrl", false)).toBe("Ctrl");
    expect(zoomKeyName("shift", true)).toBe("Shift");
  });

  it("recognises the echo of its own write only when recent and equal", () => {
    expect(isOwnZoomEcho({ zoom: 150, at: 1000 }, 3000, 150)).toBe(true);
    expect(isOwnZoomEcho({ zoom: 150, at: 1000 }, 9000, 150)).toBe(false);
    expect(isOwnZoomEcho({ zoom: 150, at: 1000 }, 3000, 200)).toBe(false);
    expect(isOwnZoomEcho(undefined, 3000, 150)).toBe(false);
  });

  it("scrollForNow puts the now line 200 px from the right edge", () => {
    // label 300, view 1000 wide, now at day 20 of 56 px: the line is at 1420 in the content.
    expect(scrollForNow(20, 56, 300, 1000)).toBe(300 + 1120 - (1000 - 200));
    // A narrow view (lanes 300 wide): half of the lanes at most.
    expect(scrollForNow(20, 56, 300, 600)).toBe(300 + 1120 - (600 - 150));
    expect(scrollForNow(0.5, 56, 300, 1000)).toBe(0);
  });
});
