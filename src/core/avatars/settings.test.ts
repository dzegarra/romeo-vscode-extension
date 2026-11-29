import { describe, expect, it } from "vitest";
import { photosEnabled } from "./settings";

describe("photosEnabled", () => {
  it("is off only for false; anything else counts as on", () => {
    expect(photosEnabled(false)).toBe(false);
    for (const v of [true, undefined, null, "false", 0, "", {}, []])
      expect(photosEnabled(v)).toBe(true);
  });
});
