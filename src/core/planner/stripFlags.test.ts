import { describe, expect, it } from "vitest";
import { createdLabelFits, placeFlags, textWidthIn, type StripMark } from "./stripFlags";

// Ten days on 1000 px: one day is 100 px, and a character 10 px (a flag adds 16 px)
const range = { start: 100, end: 110, today: 105 };
const width = (text: string): number => text.length * 10;
const mark = (offset: number, label: string): StripMark => ({ day: 100 + offset, label });
const place = (marks: StripMark[], stripWidth = 1000) =>
  placeFlags(marks, range, stripWidth, width);

describe("placeFlags", () => {
  it("hangs a flag to the right of its pole", () => {
    expect(place([mark(0, "Kickoff")]).marks[0]?.flag).toEqual({
      side: "right",
      left: 0,
      right: 86,
    });
  });

  it("hangs it to the left when it would leave the strip", () => {
    const [last] = place([mark(10, "Release end")]).marks;
    expect(last?.pct).toBe(100);
    expect(last?.flag).toEqual({ side: "left", left: 874, right: 1000 });
  });

  it("writes no flag that fits on neither side", () => {
    expect(
      place([mark(1, "A name far too long for this strip")], 200).marks[0]?.flag,
    ).toBeUndefined();
  });

  it("keeps flags apart, in day order; the hidden one stays in the list", () => {
    const { marks } = place([mark(2, "Second one"), mark(0, "First one has a long name")]);
    expect(marks.map((m) => [m.mark.label, m.flag !== undefined])).toEqual([
      ["First one has a long name", true],
      ["Second one", false],
    ]);
  });

  it("keeps flags off the today flag", () => {
    const { today, marks } = place([mark(4, "Just before today"), mark(7, "After")]);
    expect(today).toEqual({ side: "right", left: 500, right: 566 });
    expect(marks.map((m) => m.flag !== undefined)).toEqual([false, true]);
  });
});

describe("createdLabelFits", () => {
  const edges = { start: "Start text", end: "End text" };
  it("writes the text with room on both sides, not when it touches an edge text", () => {
    expect(createdLabelFits({ text: "created", pct: 50 }, edges, 1000, width)).toBe(true);
    expect(createdLabelFits({ text: "created", pct: 10 }, edges, 1000, width)).toBe(false);
    expect(createdLabelFits({ text: "created", pct: 90 }, edges, 1000, width)).toBe(false);
  });
});

describe("textWidthIn", () => {
  it("estimates without a canvas and measures with one", () => {
    expect(textWidthIn(null, "12px x")("abcd")).toBeCloseTo(22.8);
    const context = { font: "", measureText: (t: string) => ({ width: t.length + 0.2 }) };
    expect(textWidthIn(context, "12px x")("abc")).toBe(4);
    expect(context.font).toBe("12px x");
  });
});
