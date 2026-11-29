import { describe, expect, it } from "vitest";
import { descriptorOf, isPersonKey, keyOfUnknown } from "./descriptor";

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

describe("keyOfUnknown", () => {
  it("reads the descriptor, else the avatar link, of an unknown value", () => {
    expect(keyOfUnknown({ displayName: "A", descriptor: "aad.abc" })).toBe("aad.abc");
    expect(
      keyOfUnknown({ _links: { avatar: { href: "https://x/_apis/GraphProfile/aad.abc" } } }),
    ).toBe("aad.abc");
  });
  it("is undefined for a name, a bad shape or a junk key", () => {
    expect(keyOfUnknown("Ana Pérez")).toBeUndefined();
    expect(keyOfUnknown(null)).toBeUndefined();
    expect(keyOfUnknown({ displayName: "Ana" })).toBeUndefined();
    expect(keyOfUnknown({ descriptor: 5, _links: "x" })).toBeUndefined();
    expect(keyOfUnknown({ _links: { avatar: { href: 3 } } })).toBeUndefined();
    expect(keyOfUnknown({ descriptor: "Ana Pérez" })).toBeUndefined();
  });
});
