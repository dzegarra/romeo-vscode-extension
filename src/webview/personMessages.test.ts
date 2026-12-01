import { describe, expect, it } from "vitest";
import { MAX_EMAIL, parseCopyEmail, parsePersonWanted } from "./personMessages";

describe("personWanted and copyEmail (018 FR-011)", () => {
  it("accepts a key and a name", () => {
    expect(parsePersonWanted({ key: "aad.u2", name: "User 2" })).toEqual({
      type: "personWanted",
      key: "aad.u2",
      name: "User 2",
    });
  });

  it("rejects a missing, empty, non-string or huge key or name", () => {
    for (const bad of [
      {},
      { key: "k" },
      { name: "n" },
      { key: "", name: "n" },
      { key: "k", name: "  " },
      { key: 1, name: "n" },
      { key: "k".repeat(513), name: "n" },
      { key: "k", name: "n".repeat(201) },
    ])
      expect(parsePersonWanted(bad), JSON.stringify(bad)).toBeUndefined();
  });

  it("accepts an email of reasonable length only", () => {
    expect(parseCopyEmail({ email: "user2@example.org" })).toEqual({
      type: "copyEmail",
      email: "user2@example.org",
    });
    for (const bad of [
      {},
      { email: "" },
      { email: " " },
      { email: 3 },
      { email: "a".repeat(MAX_EMAIL + 1) },
    ])
      expect(parseCopyEmail(bad), JSON.stringify(bad)).toBeUndefined();
  });
});
