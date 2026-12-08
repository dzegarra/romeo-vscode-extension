import { describe, expect, it } from "vitest";
import { currentFeature, named, namedObject, withDefaultFeature, withFeature } from "./feature";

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

describe("namedObject", () => {
  it("names a class instance's method calls and keeps `this`", async () => {
    class Disk {
      kind = "disk";
      async read() {
        return `${this.kind}:${currentFeature()}`;
      }
    }
    const disk = namedObject("pull requests", new Disk());
    expect(await disk.read()).toBe("disk:pull requests");
    expect(disk.kind).toBe("disk");
  });
});
