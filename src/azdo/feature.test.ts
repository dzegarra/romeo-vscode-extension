import { describe, expect, it } from "vitest";
import { currentFeature, named, withDefaultFeature, withFeature } from "./feature";

describe("feature names", () => {
  it("names an unnamed call with the default", async () => {
    expect(await withDefaultFeature("teamView", async () => currentFeature())).toBe("teamView");
  });

  it("keeps the caller's name over the default", () => {
    expect(withFeature("details", () => withDefaultFeature("teamView", currentFeature))).toBe(
      "details",
    );
  });

  it("wraps every function of a deps object and keeps the rest", async () => {
    const deps = named("branches", { read: async () => currentFeature(), size: 3 });
    expect(await deps.read()).toBe("branches");
    expect(deps.size).toBe(3);
  });
});
