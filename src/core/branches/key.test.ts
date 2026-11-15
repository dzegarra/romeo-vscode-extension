import { describe, expect, it } from "vitest";
import { branchKey, headsName } from "./key";

describe("branch keys (007 data-model)", () => {
  it("repository id in lower case, branch case kept", () => {
    expect(branchKey("A1B2", "Feature/X")).toBe("a1b2/Feature/X");
  });
  it("heads names", () => {
    expect(headsName("refs/heads/feature/16-store-cards")).toBe("feature/16-store-cards");
    expect(headsName("refs/tags/v1")).toBeUndefined();
    expect(headsName("refs/pull/3/merge")).toBeUndefined();
  });
});
