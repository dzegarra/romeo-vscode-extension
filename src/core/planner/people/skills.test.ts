import { describe, expect, it } from "vitest";
import type { Availability } from "./availability";
import type { SkillRule } from "./settings";
import { peopleSkills, skillOf, unmatchedCount, type SkillItem } from "./skills";

const acts = ["Design", "Development", "Testing"];
const item = (over: Partial<SkillItem> = {}): SkillItem => ({
  tags: [],
  title: "x",
  fields: {},
  ...over,
});

describe("skillOf", () => {
  it("a tag names the activity of the same name, case ignored", () => {
    const r: SkillRule[] = [{ source: "tag", value: "Design" }];
    expect(skillOf(item({ tags: ["design"] }), r, acts)).toBe("Design");
  });
  it("a rule's activity wins over the value", () => {
    const r: SkillRule[] = [{ source: "tag", value: "ui", activity: "design" }];
    expect(skillOf(item({ tags: ["UI"] }), r, acts)).toBe("Design");
  });
  it("tagPrefix takes the rest of the tag", () => {
    const r: SkillRule[] = [{ source: "tagPrefix", value: "skill:" }];
    expect(skillOf(item({ tags: ["skill:testing"] }), r, acts)).toBe("Testing");
  });
  it("an area covers its children", () => {
    const r: SkillRule[] = [{ source: "area", value: "P\\Web", activity: "Development" }];
    expect(skillOf(item({ areaPath: "P\\Web\\Api" }), r, acts)).toBe("Development");
    expect(skillOf(item({ areaPath: "P\\Webby" }), r, acts)).toBeUndefined();
  });
  it("a field value equals", () => {
    const r: SkillRule[] = [{ source: "field", field: "X.Kind", value: "ui", activity: "Design" }];
    expect(skillOf(item({ fields: { "X.Kind": "UI" } }), r, acts)).toBe("Design");
    expect(skillOf(item({ fields: { "X.Kind": "api" } }), r, acts)).toBeUndefined();
  });
  it("a title pattern: the capture, else the rule's activity", () => {
    const tag: SkillRule[] = [{ source: "title", value: "^\\[UI\\]", activity: "Design" }];
    expect(skillOf(item({ title: "[UI] x" }), tag, acts)).toBe("Design");
    expect(skillOf(item({ title: "UID generator" }), tag, acts)).toBeUndefined();
    const cap: SkillRule[] = [{ source: "title", value: "^\\[(\\w+)\\]" }];
    expect(skillOf(item({ title: "[testing] y" }), cap, acts)).toBe("Testing");
  });
  it("the first rule wins", () => {
    const r: SkillRule[] = [
      { source: "tag", value: "a", activity: "Testing" },
      { source: "tag", value: "a", activity: "Design" },
    ];
    expect(skillOf(item({ tags: ["a"] }), r, acts)).toBe("Testing");
  });
  it("none, or an unknown activity, gives no skill", () => {
    expect(skillOf(item(), [{ source: "tag", value: "design" }], acts)).toBeUndefined();
    expect(
      skillOf(item({ tags: ["ops"] }), [{ source: "tag", value: "ops" }], acts),
    ).toBeUndefined();
  });
});

describe("unmatchedCount", () => {
  it("counts the items with no skill", () => {
    const r: SkillRule[] = [{ source: "tag", value: "design" }];
    expect(unmatchedCount([item({ tags: ["design"] }), item(), item()], r, acts)).toBe(2);
  });
});

describe("peopleSkills", () => {
  it("lists the activities with hours per person and team", () => {
    const a = [
      { person: "p", team: "T", hours: { Design: 10, Testing: 0, "": 5 } },
    ] as unknown as Availability[];
    const m = peopleSkills(a);
    expect([...(m.get("p")?.skills["T"] ?? [])]).toEqual(["Design"]);
    expect([...(m.get("p")?.teams ?? [])]).toEqual(["T"]);
  });
});
