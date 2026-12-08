import { describe, expect, it } from "vitest";
import { lookupState, parseStateMap } from "./stateOverrides";

const text = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

describe("state override walk", () => {
  it("lower-cases and trims names, and skips what validate refuses", () => {
    const map = parseStateMap(
      { " ORG/Proj ": { " Bug ": { " Ready ": "a", Bad: 3 } }, junk: 1, other: [] },
      text,
    );
    expect(map.size).toBe(1);
    expect(lookupState(map, "org", "proj", "bug", "ready")).toBe("a");
  });

  it("returns an empty map for anything that is not an object", () => {
    for (const raw of [undefined, null, 7, "x", []]) expect(parseStateMap(raw, text).size).toBe(0);
  });

  it("precedence: project+type, project+*, *+type, *+*", () => {
    const map = parseStateMap(
      {
        "o/p": { t: { s: "1" }, "*": { s: "2" } },
        "*": { t: { s: "3" }, "*": { s: "4" } },
      },
      text,
    );
    expect(lookupState(map, "o", "p", "t", "s")).toBe("1");
    expect(lookupState(map, "o", "p", "u", "s")).toBe("2");
    expect(lookupState(map, "o", "q", "t", "s")).toBe("3");
    expect(lookupState(map, "o", "q", "u", "s")).toBe("4");
    expect(lookupState(map, "o", "q", "u", "other")).toBeUndefined();
  });

  it("lookup ignores case", () => {
    const map = parseStateMap({ "o/p": { t: { s: "1" } } }, text);
    expect(lookupState(map, "O", "P", "T", "S")).toBe("1");
  });
});
