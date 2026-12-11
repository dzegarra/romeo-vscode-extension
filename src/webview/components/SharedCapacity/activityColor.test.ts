import { describe, expect, it } from "vitest";
import { activityColor } from "./activityColor.ts";

describe("activityColor", () => {
  it("maps the index to --activity-n", () => {
    expect(activityColor(0)).toBe("var(--activity-1)");
    expect(activityColor(5)).toBe("var(--activity-6)");
    expect(activityColor(9)).toBe("var(--activity-10)");
  });
  it("wraps after 10", () => {
    expect(activityColor(10)).toBe("var(--activity-1)");
    expect(activityColor(23)).toBe("var(--activity-4)");
  });
  it("is grey with no activity", () => {
    expect(activityColor(undefined)).toBe("var(--fg-muted)");
  });
});
