import { describe, expect, it } from "vitest";
import type { ActivityEvent, ActivityKind } from "../../detailsProtocol.ts";
import { activityRows } from "./activityRows.ts";

const ev = (n: number, group: ActivityKind = "states", year = 2026): ActivityEvent => ({
  date: `${year}-01-${String(n).padStart(2, "0")}`,
  dateText: `${n} Jan`,
  day: "Monday",
  year,
  kind: "state",
  group,
  text: `event ${n}`,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => ev(i + 1));
const texts = (r: ReturnType<typeof activityRows>) =>
  r.rows.map((x) => (x.type === "year" ? `y${x.year}` : x.event.text));

describe("activityRows", () => {
  it("shows the first five and counts the rest", () => {
    const r = activityRows(many(8), "all", false, false);
    expect(r.rows).toHaveLength(5);
    expect(r.total).toBe(8);
    expect(r.hidden).toBe(3);
  });
  it("shows everything with showAll", () => {
    const r = activityRows(many(8), "all", true, false);
    expect(r.rows).toHaveLength(8);
    expect(r.hidden).toBe(0);
  });
  it("has no fold for five or fewer", () => {
    expect(activityRows(many(5), "all", false, false).hidden).toBe(0);
  });
  it("filters by kind before folding", () => {
    const events = [ev(1, "ci"), ev(2), ev(3, "ci"), ev(4, "reviews")];
    const r = activityRows(events, "ci", false, false);
    expect(texts(r)).toEqual(["event 1", "event 3"]);
    expect(r.total).toBe(2);
  });
  it("puts a year mark before the first event of an older year", () => {
    const events = [ev(3, "states", 2026), ev(2, "states", 2026), ev(1, "states", 2025)];
    expect(texts(activityRows(events, "all", true, true))).toEqual([
      "event 3",
      "event 2",
      "y2025",
      "event 1",
    ]);
  });
  it("draws no year mark unless the events span years", () => {
    const events = [ev(2, "states", 2026), ev(1, "states", 2025)];
    expect(texts(activityRows(events, "all", true, false))).toEqual(["event 2", "event 1"]);
  });
  it("marks years between shown events only (a filter can hide the change)", () => {
    const events = [ev(3, "states", 2026), ev(2, "ci", 2025), ev(1, "states", 2025)];
    expect(texts(activityRows(events, "states", true, true))).toEqual([
      "event 3",
      "y2025",
      "event 1",
    ]);
  });
  it("returns nothing for no events", () => {
    expect(activityRows([], "all", false, true)).toEqual({
      rows: [],
      total: 0,
      hidden: 0,
    });
  });
});
