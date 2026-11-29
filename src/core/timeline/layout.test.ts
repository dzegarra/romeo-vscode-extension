import { describe, expect, it } from "vitest";
import { layoutMarks, marksAtRest, mergeSpans, notePosition, packMarks } from "./layout";
import type { Mark, Span } from "./types";

const span = (label: string, from: number, to: number, extra: Partial<Span> = {}): Span => ({
  kind: "phase",
  label,
  from,
  to,
  ...extra,
});

const mark = (kind: Mark["kind"], at: number, tone?: Mark["tone"]): Mark => ({
  kind,
  at,
  ...(tone ? { tone } : {}),
  count: 1,
  tooltip: [`${kind} ${String(at)}`],
});

describe("mergeSpans", () => {
  it("joins adjacent spans of the same station", () => {
    const merged = mergeSpans([span("a", 1, 2), span("a", 2, 4)]);
    expect(merged).toEqual([span("a", 1, 4)]);
  });

  it("widens the dates of a bar that absorbs spans", () => {
    const joined = mergeSpans([
      span("a", 1, 2, { start: 100, end: 200 }),
      span("a", 2, 4, { start: 200, end: 400 }),
    ]);
    expect(joined).toEqual([span("a", 1, 4, { start: 100, end: 400 })]);
    const blip = mergeSpans([
      span("a", 1, 2, { start: 100, end: 200 }),
      span("b", 2, 2.05, { start: 200, end: 210 }),
      span("c", 2.05, 4, { start: 210, end: 400 }),
    ]);
    expect(blip[0]).toMatchObject({ start: 100, end: 210 });
  });

  it("does not join other labels, dashed against solid, or a gap", () => {
    expect(mergeSpans([span("a", 1, 2), span("b", 2, 4)])).toHaveLength(2);
    expect(mergeSpans([span("a", 1, 2), span("a", 2, 4, { dashed: true })])).toHaveLength(2);
    expect(mergeSpans([span("a", 1, 2), span("a", 3, 4)])).toHaveLength(2);
  });

  it("absorbs a blip into the previous bar", () => {
    const merged = mergeSpans([span("a", 1, 3), span("b", 3, 3.04), span("a", 3.04, 5)]);
    expect(merged.map((s) => [s.label, s.from, s.to])).toEqual([["a", 1, 5]]);
  });

  it("never absorbs the last bar nor the first, nor an asleep one", () => {
    expect(mergeSpans([span("a", 1, 3), span("b", 3, 3.02)]).map((s) => s.label)).toEqual([
      "a",
      "b",
    ]);
    expect(mergeSpans([span("a", 0, 0.02), span("b", 0.02, 3)]).map((s) => s.label)).toEqual([
      "a",
      "b",
    ]);
    expect(
      mergeSpans([span("a", 0, 2), span("b", 2, 2.01, { asleep: true }), span("a", 2.01, 4)]).map(
        (s) => s.label,
      ),
    ).toEqual(["a", "b", "a"]);
  });

  it("does not change its input", () => {
    const input = [span("a", 1, 2), span("a", 2, 4)];
    mergeSpans(input);
    expect(input[0]?.to).toBe(2);
  });
});

describe("marksAtRest", () => {
  it("keeps conflicts and the latest CI when it failed", () => {
    const marks = [
      mark("ci", 1, "bad"),
      mark("ci", 2, "bad"),
      mark("conflict", 3),
      mark("push", 4),
    ];
    expect(marksAtRest(marks).map((m) => [m.kind, m.at])).toEqual([
      ["ci", 2],
      ["conflict", 3],
    ]);
  });
  it("shows no CI when the latest run passed or is going", () => {
    expect(marksAtRest([mark("ci", 1, "bad"), mark("ci", 2, "ok")])).toEqual([]);
    expect(marksAtRest([mark("ci", 1, "bad"), mark("ci", 2)])).toEqual([]);
  });
});

describe("layoutMarks", () => {
  it("merges marks of a kind and tone at one moment, with a count and their tooltips", () => {
    const [m, ...rest] = layoutMarks([
      mark("vote", 2, "ok"),
      mark("vote", 2.02, "ok"),
      mark("vote", 2.5, "ok"),
    ]);
    expect(rest).toHaveLength(1);
    expect(m).toMatchObject({
      kind: "vote",
      count: 2,
      tooltip: ["vote 2", "vote 2.02"],
    });
  });
  it("keeps other tones apart, and each reviewer its own mark", () => {
    expect(layoutMarks([mark("ci", 2, "ok"), mark("ci", 2, "bad")])).toHaveLength(2);
    expect(layoutMarks([mark("reviewer", 2), mark("reviewer", 2)])).toHaveLength(2);
  });
  it("a merged mark keeps the first person's key with the first person's name (016)", () => {
    const by = (person: string, personKey?: string) => ({
      ...mark("vote", 2, "ok"),
      person,
      ...(personKey ? { personKey } : {}),
    });
    const [m, ...rest] = layoutMarks([by("Ana", "aad.one"), by("Ana", "aad.two")]);
    expect(rest).toHaveLength(0);
    expect(m).toMatchObject({ person: "Ana", personKey: "aad.one", count: 2 });
  });
  it("groups pushes only within a ten-minute burst", () => {
    expect(layoutMarks([mark("push", 2), mark("push", 2.005)])).toHaveLength(1);
    expect(layoutMarks([mark("push", 2), mark("push", 2.02)])).toHaveLength(2);
  });
  it("sorts by moment and does not change its input", () => {
    const input = [mark("vote", 3), mark("push", 1)];
    expect(layoutMarks(input).map((m) => m.at)).toEqual([1, 3]);
    expect(input[0]?.at).toBe(3);
  });
});

describe("packMarks", () => {
  it("leaves marks that do not touch", () => {
    expect(
      packMarks(
        [
          { left: 0, width: 10 },
          { left: 50, width: 10 },
        ],
        2,
        100,
      ),
    ).toEqual([0, 50]);
  });
  it("pushes a mark after the previous one", () => {
    expect(
      packMarks(
        [
          { left: 0, width: 10 },
          { left: 5, width: 10 },
        ],
        2,
        100,
      ),
    ).toEqual([0, 12]);
  });
  it("packs back from the right edge", () => {
    expect(
      packMarks(
        [
          { left: 90, width: 10 },
          { left: 95, width: 10 },
        ],
        2,
        100,
      ),
    ).toEqual([78, 90]);
  });
  it("empty", () => {
    expect(packMarks([], 2, 100)).toEqual([]);
  });
});

describe("notePosition", () => {
  const base = { totalDays: 10, laneWidth: 1000, anchor: 2 };
  it("sits at its day", () => {
    expect(notePosition({ ...base, barEnd: 180, barDays: 1.8 })).toBe(200);
  });
  it("moves to the end of a short bar that runs past the anchor", () => {
    expect(notePosition({ ...base, barEnd: 230, barDays: 0.2 })).toBe(230);
    expect(notePosition({ ...base, barEnd: 150, barDays: 0.2 })).toBe(200);
  });
  it("a long bar going on deliberately is left alone", () => {
    expect(notePosition({ ...base, barEnd: 400, barDays: 4 })).toBe(200);
  });
});
