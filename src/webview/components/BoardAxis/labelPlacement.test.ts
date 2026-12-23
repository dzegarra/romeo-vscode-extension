import { describe, expect, it } from "vitest";
import { withMonth } from "./labelPlacement.ts";

describe("withMonth", () => {
  it("puts the month in place of a day label's weekday, and before a week label's number", () => {
    expect(withMonth("Mo 4", "Jan")).toBe("Jan 4");
    expect(withMonth("14", "Dec")).toBe("Dec 14");
  });
});
