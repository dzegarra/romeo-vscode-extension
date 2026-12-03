import { describe, expect, it } from "vitest";
import { worstRunState } from "./worstRun";

describe("worstRunState", () => {
  it("takes the worst state, canceled runs aside", () => {
    expect(worstRunState([{ state: "succeeded" }, { state: "failed" }, { state: "running" }])).toBe(
      "failed",
    );
    expect(worstRunState([{ state: "canceled" }])).toBeUndefined();
    expect(worstRunState([])).toBeUndefined();
  });
});
