import { describe, expect, it } from "vitest";
import {
  WIQL_CAP,
  feedOverflowed,
  feedWiql,
  idsToReread,
  nextWatermark,
  queriesToRerun,
} from "./changeFeed";

describe("change feed (036/FR-009)", () => {
  it("builds the changed-since WIQL and escapes quotes", () => {
    expect(feedWiql("P", "2026-01-02T03:04:05.678Z")).toBe(
      "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = 'P' AND [System.ChangedDate] >= '2026-01-02T03:04:05.678Z'",
    );
    expect(feedWiql("O'Neil", "x")).toContain("'O''Neil'");
  });

  it("re-reads only held ids, sorted and deduped", () => {
    expect(idsToReread([5, 3, 9, 3, 1], new Set([1, 3, 5]))).toEqual([1, 3, 5]);
    expect(idsToReread([4, 2, 4], (id) => id === 4)).toEqual([4]);
    expect(idsToReread([], new Set([1]))).toEqual([]);
  });

  it("re-runs queries of projects with any change, held or not", () => {
    const changed = new Map([
      ["A", [7]],
      ["B", []],
    ]);
    const queries = [
      { key: "q1", project: "A" },
      { key: "q2", project: "B" },
      { key: "q3", project: "C" },
      { key: "q4", project: "A" },
    ];
    expect(queriesToRerun(changed, queries)).toEqual(["q1", "q4"]);
    expect(queriesToRerun(new Map(), queries)).toEqual([]);
  });

  it("keeps the previous watermark on a failed or empty answer", () => {
    expect(nextWatermark("a", "b")).toBe("b");
    expect(nextWatermark("a", undefined)).toBe("a");
    expect(nextWatermark("a", "")).toBe("a");
    expect(nextWatermark(undefined, undefined)).toBeUndefined();
    expect(nextWatermark(undefined, "b")).toBe("b");
  });

  it("flags an answer at the cap", () => {
    expect(feedOverflowed(WIQL_CAP - 1)).toBe(false);
    expect(feedOverflowed(WIQL_CAP)).toBe(true);
  });
});
