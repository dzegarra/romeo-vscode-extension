import { describe, expect, it } from "vitest";
import type { Availability } from "./availability";
import type { ActivityRule } from "./settings";
import { peopleActivities, activityOf, unmatchedCount, type ActivityItem } from "./activities";

const acts = ["Design", "Development", "Testing"];
const item = (over: Partial<ActivityItem> = {}): ActivityItem => ({
  tags: [],
  title: "x",
  fields: {},
  ...over,
});

describe("activityOf", () => {
  it("a tag names the activity of the same name, case ignored", () => {
    const r: ActivityRule[] = [{ source: "tag", value: "Design" }];
    expect(activityOf(item({ tags: ["design"] }), r, acts)).toBe("Design");
  });
  it("a rule's activity wins over the value", () => {
    const r: ActivityRule[] = [{ source: "tag", value: "ui", activity: "design" }];
    expect(activityOf(item({ tags: ["UI"] }), r, acts)).toBe("Design");
  });
  it("tagPrefix takes the rest of the tag", () => {
    const r: ActivityRule[] = [{ source: "tagPrefix", value: "activity:" }];
    expect(activityOf(item({ tags: ["activity:testing"] }), r, acts)).toBe("Testing");
  });
  it("an area covers its children", () => {
    const r: ActivityRule[] = [{ source: "area", value: "P\\Web", activity: "Development" }];
    expect(activityOf(item({ areaPath: "P\\Web\\Api" }), r, acts)).toBe("Development");
    expect(activityOf(item({ areaPath: "P\\Webby" }), r, acts)).toBeUndefined();
  });
  it("a field value equals", () => {
    const r: ActivityRule[] = [
      { source: "field", field: "X.Kind", value: "ui", activity: "Design" },
    ];
    expect(activityOf(item({ fields: { "X.Kind": "UI" } }), r, acts)).toBe("Design");
    expect(activityOf(item({ fields: { "X.Kind": "api" } }), r, acts)).toBeUndefined();
  });
  it("a title pattern: the capture, else the rule's activity", () => {
    const tag: ActivityRule[] = [{ source: "title", value: "^\\[UI\\]", activity: "Design" }];
    expect(activityOf(item({ title: "[UI] x" }), tag, acts)).toBe("Design");
    expect(activityOf(item({ title: "UID generator" }), tag, acts)).toBeUndefined();
    const cap: ActivityRule[] = [{ source: "title", value: "^\\[(\\w+)\\]" }];
    expect(activityOf(item({ title: "[testing] y" }), cap, acts)).toBe("Testing");
  });
  it("the first rule wins", () => {
    const r: ActivityRule[] = [
      { source: "tag", value: "a", activity: "Testing" },
      { source: "tag", value: "a", activity: "Design" },
    ];
    expect(activityOf(item({ tags: ["a"] }), r, acts)).toBe("Testing");
  });
  it("none, or an unknown activity, gives no activity", () => {
    expect(activityOf(item(), [{ source: "tag", value: "design" }], acts)).toBeUndefined();
    expect(
      activityOf(item({ tags: ["ops"] }), [{ source: "tag", value: "ops" }], acts),
    ).toBeUndefined();
  });
});

describe("unmatchedCount", () => {
  it("counts the items with no activity", () => {
    const r: ActivityRule[] = [{ source: "tag", value: "design" }];
    expect(unmatchedCount([item({ tags: ["design"] }), item(), item()], r, acts)).toBe(2);
  });
});

describe("peopleActivities", () => {
  it("lists the activities with hours per person and team", () => {
    const a = [
      { person: "p", team: "T", hours: { Design: 10, Testing: 0, "": 5 } },
    ] as unknown as Availability[];
    const m = peopleActivities(a);
    expect([...(m.get("p")?.activities["T"] ?? [])]).toEqual(["Design"]);
    expect([...(m.get("p")?.teams ?? [])]).toEqual(["T"]);
  });
});
