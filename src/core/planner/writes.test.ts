import { describe, expect, it } from "vitest";
import { pathName, restoreField, setField, withRevTest, writeRequest } from "./writes";

describe("writes", () => {
  it("test /rev comes first", () => {
    expect(withRevTest(3, [setField("A.B", 1)])).toEqual([
      { op: "test", path: "/rev", value: 3 },
      { op: "add", path: "/fields/A.B", value: 1 },
    ]);
    expect(writeRequest(9, 3, [], "x").ops).toHaveLength(1);
  });
  it("restore removes a field that had no value", () => {
    expect(restoreField("A.B", undefined)).toEqual({ op: "remove", path: "/fields/A.B" });
    expect(restoreField("A.B", "")).toEqual({ op: "remove", path: "/fields/A.B" });
    expect(restoreField("A.B", "v")).toEqual({ op: "add", path: "/fields/A.B", value: "v" });
  });
  it("pathName is the last node", () => {
    expect(pathName("P\\R\\Sprint 4")).toBe("Sprint 4");
  });
});
