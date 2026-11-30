import { describe, expect, it } from "vitest";
import { menuFlagsOf } from "./menuFlagsMessage";

describe("the menuFlags message (017 T006)", () => {
  it("gives the map of a well-formed message", () => {
    const flags = { "workItem:24": { sameProject: true, canAddTask: true }, "branch:r/x": {} };
    expect(menuFlagsOf({ type: "menuFlags", flags })).toEqual(flags);
    expect(menuFlagsOf({ type: "menuFlags", flags: {} })).toEqual({});
  });

  it("gives nothing for another message or a malformed one", () => {
    for (const bad of [
      undefined,
      null,
      "menuFlags",
      { type: "state" },
      { type: "menuFlags" },
      { type: "menuFlags", flags: null },
      { type: "menuFlags", flags: [] },
      { type: "menuFlags", flags: { "workItem:1": true } },
      { type: "menuFlags", flags: { "workItem:1": null } },
    ])
      expect(menuFlagsOf(bad), JSON.stringify(bad)).toBeUndefined();
  });
});
