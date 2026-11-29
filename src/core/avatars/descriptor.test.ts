import { describe, expect, it } from "vitest";
import { descriptorOf, isPersonKey } from "./descriptor";

describe("isPersonKey", () => {
  it("accepts graph descriptors", () => {
    expect(isPersonKey("msa.NDk2YjQ1")).toBe(true);
    expect(isPersonKey("aad.OTk4_-x")).toBe(true);
  });
  it("rejects anything else", () => {
    for (const bad of [
      "",
      "Ana Pérez",
      "abc",
      "msa.",
      ".abc",
      "a.b",
      "msa.a b",
      "msa.a/b",
      "x".repeat(300),
    ]) {
      expect(isPersonKey(bad)).toBe(false);
    }
    expect(isPersonKey(undefined)).toBe(false);
  });
});

describe("descriptorOf", () => {
  it("prefers the descriptor", () => {
    expect(
      descriptorOf({ descriptor: "msa.AAA", _links: { avatar: { href: "https://x/y/msa.BBB" } } }),
    ).toBe("msa.AAA");
  });
  it("falls back to the last segment of the avatar link", () => {
    expect(
      descriptorOf({
        _links: {
          avatar: {
            href: "https://dev.azure.com/o/_apis/GraphProfile/MemberAvatars/msa.BBB?size=2",
          },
        },
      }),
    ).toBe("msa.BBB");
  });
  it("is undefined without a valid key", () => {
    expect(descriptorOf({})).toBeUndefined();
    expect(descriptorOf({ descriptor: "not a key" })).toBeUndefined();
    expect(descriptorOf({ _links: { avatar: { href: "https://x/y/zzz" } } })).toBeUndefined();
    expect(descriptorOf({ _links: { avatar: {} } })).toBeUndefined();
    expect(descriptorOf(undefined)).toBeUndefined();
  });
});
