import { describe, expect, it } from "vitest";
import { KIND_LABEL, KIND_ORDER } from "./types";

describe("the kinds", () => {
  it("are listed in the order of FR-001, each with a name", () => {
    expect(KIND_ORDER.map((k) => KIND_LABEL[k])).toEqual([
      "Dependency",
      "Capacity",
      "Parent",
      "Release fit",
    ]);
  });
});
