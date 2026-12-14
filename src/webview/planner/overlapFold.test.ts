import { describe, expect, it } from "vitest";
import { isOverlapFolded, nestedKey, overlapKey } from "./overlapFold";

const ov = (kept: string) => ({
  team: "T",
  kind: "same" as const,
  kept,
  others: ["B"],
  from: 1,
  to: 2,
});

describe("overlap fold", () => {
  it("keys by the overlaps' text", () => {
    expect(overlapKey([ov("A")])).toBe(overlapKey([ov("A")]));
    expect(overlapKey([ov("A")])).not.toBe(overlapKey([ov("C")]));
  });
  it("stays folded while the overlaps read the same, unfolds on other overlaps", () => {
    const key = overlapKey([ov("A")]);
    expect(isOverlapFolded(key, [ov("A")])).toBe(true);
    expect(isOverlapFolded(key, [ov("C")])).toBe(false);
    expect(isOverlapFolded(undefined, [ov("A")])).toBe(false);
  });
});

describe("nested fold key", () => {
  it("changes with the pair", () => {
    const a = [{ team: "T", outer: "P\\A", inner: "P\\A\\S" }];
    expect(nestedKey(a)).toBe(nestedKey([...a]));
    expect(nestedKey(a)).not.toBe(nestedKey([{ ...a[0]!, inner: "P\\A\\S2" }]));
  });
});
