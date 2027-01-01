import { describe, expect, it } from "vitest";
import { matcher, MIN_QUERY } from "./query";

const entry = { id: 1234, title: "[Web] Rôle éditor", person: "Ana Núñez" };
const finds = (query: string): boolean => matcher(query)?.(entry) ?? false;

describe("matcher (042/FR-001)", () => {
  it("does not search under the minimum, the # not counted", () => {
    expect(MIN_QUERY).toBe(2);
    for (const query of ["", " ", "a", " 1 ", "#1"]) expect(matcher(query)).toBeUndefined();
  });

  it("takes any part of the id, with or without #", () => {
    expect(finds("23")).toBe(true);
    expect(finds("#23")).toBe(true);
    expect(finds("99")).toBe(false);
  });

  it("ignores capitals and accents in the title and the person", () => {
    expect(finds("ROLE EDI")).toBe(true);
    expect(finds("núnez")).toBe(true);
    expect(finds("nunez")).toBe(true);
    expect(finds("[web]")).toBe(true);
  });

  it("works without an id or a person", () => {
    expect(matcher("ana")?.({ title: "Banana" })).toBe(true);
    expect(matcher("12")?.({ title: "none" })).toBe(false);
  });
});
