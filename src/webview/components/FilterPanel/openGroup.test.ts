import { describe, expect, it } from "vitest";
import { groupSummary, nextChoice, shownGroup } from "./openGroup.ts";

describe("shownGroup", () => {
  it("opens Type first when nothing was chosen and Type is drawn", () => {
    expect(shownGroup(undefined, ["state", "type", "prStatus"])).toBe("type");
  });
  it("opens the first drawn group when nothing was chosen and Type is not drawn", () => {
    expect(shownGroup(undefined, ["state", "prStatus"])).toBe("state");
  });
  it("none: no group is open", () => {
    expect(shownGroup("none", ["type", "state"])).toBeUndefined();
  });
  it("a chosen group that is drawn is the open one", () => {
    expect(shownGroup("prStatus", ["type", "prStatus"])).toBe("prStatus");
  });
  it("a chosen group that is not drawn falls back to the first drawn", () => {
    expect(shownGroup("waiting", ["state", "type"])).toBe("state");
  });
  it("nothing drawn: nothing open", () => {
    expect(shownGroup(undefined, [])).toBeUndefined();
    expect(shownGroup("type", [])).toBeUndefined();
  });
});

describe("nextChoice", () => {
  it("pressing the open group closes it", () => {
    expect(nextChoice("type", "type")).toBe("none");
  });
  it("pressing another group opens it", () => {
    expect(nextChoice("state", "type")).toBe("state");
    expect(nextChoice("state", undefined)).toBe("state");
  });
});

describe("groupSummary", () => {
  const v = (hidden: boolean) => ({ hidden });
  it("nothing hidden: n shown, regular weight", () => {
    expect(groupSummary([v(false), v(false), v(false)])).toEqual({ text: "3 shown", bold: false });
  });
  it("something hidden: k of n hidden, bold", () => {
    expect(groupSummary([v(true), v(false), v(false), v(false), v(false), v(false)])).toEqual({
      text: "1 of 6 hidden",
      bold: true,
    });
  });
});
