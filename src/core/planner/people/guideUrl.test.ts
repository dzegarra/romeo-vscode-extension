import { describe, expect, it } from "vitest";
import { guideUrl } from "./guideUrl";

const tail = "/blob/main/docs/guide/people-and-capacity.md#how-capacity-is-counted";

describe("guideUrl", () => {
  it("strips .git", () => {
    expect(guideUrl({ url: "https://example.com/o/r.git" }, "how-capacity-is-counted")).toBe(
      `https://example.com/o/r${tail}`,
    );
  });
  it("works without .git", () => {
    expect(guideUrl({ url: "https://example.com/o/r" }, "how-capacity-is-counted")).toBe(
      `https://example.com/o/r${tail}`,
    );
  });
  it("strips the git+ prefix", () => {
    expect(guideUrl({ url: "git+https://example.com/o/r.git" }, "how-capacity-is-counted")).toBe(
      `https://example.com/o/r${tail}`,
    );
  });
  it("accepts a plain string", () => {
    expect(guideUrl("https://example.com/o/r.git", "how-capacity-is-counted")).toBe(
      `https://example.com/o/r${tail}`,
    );
  });
  it("is undefined without a repository", () => {
    expect(guideUrl(undefined, "x")).toBeUndefined();
    expect(guideUrl({}, "x")).toBeUndefined();
    expect(guideUrl({ url: "" }, "x")).toBeUndefined();
    expect(guideUrl({ url: "git@host:o/r.git" }, "x")).toBeUndefined();
  });
});
