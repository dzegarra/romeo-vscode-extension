import { describe, expect, it } from "vitest";
import { tagGroupMessages } from "./tagGroups";

const group = { name: "stretch", tags: ["stretch-a", "stretch-b"], titleText: "[Stretched]" };

describe("tagGroupMessages", () => {
  it("is silent without groups or with a correct item", () => {
    expect(tagGroupMessages({ title: "x", tags: ["a"] }, [])).toEqual([]);
    expect(tagGroupMessages({ title: "Do it [Stretched]", tags: ["Stretch-A"] }, [group])).toEqual(
      [],
    );
  });

  it("flags more than one tag of a group, only that message", () => {
    expect(
      tagGroupMessages({ title: "x", tags: ["stretch-a", "stretch-b", "other"] }, [group]),
    ).toEqual(["Has 2 stretch tags (stretch-a, stretch-b): keep one"]);
  });

  it("checks the title text anywhere in the title, case ignored, in both directions", () => {
    expect(tagGroupMessages({ title: "Fix [stretched] flow", tags: [] }, [group])).toEqual([
      'Title has "[Stretched]" but no stretch tag (one of stretch-a, stretch-b)',
    ]);
    expect(tagGroupMessages({ title: "Fix flow", tags: ["stretch-b"] }, [group])).toEqual([
      'Has the stretch tag stretch-b but the title does not have "[Stretched]"',
    ]);
  });

  it("says nothing about the title when it was not read, or without titleText", () => {
    expect(tagGroupMessages({ tags: ["stretch-b"] }, [group])).toEqual([]);
    expect(tagGroupMessages({ title: "x", tags: ["a"] }, [{ name: "g", tags: ["a"] }])).toEqual([]);
  });

  it("checks groups independently", () => {
    const other = { name: "area", tags: ["fe", "be"] };
    expect(
      tagGroupMessages({ title: "x", tags: ["fe", "be", "stretch-a"] }, [other, group]),
    ).toEqual([
      "Has 2 area tags (fe, be): keep one",
      'Has the stretch tag stretch-a but the title does not have "[Stretched]"',
    ]);
  });
});
