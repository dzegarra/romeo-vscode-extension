import { describe, expect, it } from "vitest";
import { person } from "./fields";
import type { WorkItem } from "./model";

const item = (assigned: unknown): WorkItem => ({
  id: 1,
  fields: { "System.AssignedTo": assigned },
});

describe("person (016 FR-003)", () => {
  it("carries the descriptor of the identity as personKey", () => {
    expect(
      person(item({ id: "u1", displayName: "Ana", descriptor: "aad.abc" }), "System.AssignedTo"),
    ).toEqual({ id: "u1", displayName: "Ana", personKey: "aad.abc" });
  });
  it("keeps the uniqueName of the identity when it has one (018 T007)", () => {
    expect(
      person(
        item({ id: "u1", displayName: "User 1", uniqueName: "user-1@example.test" }),
        "System.AssignedTo",
      ),
    ).toEqual({ id: "u1", displayName: "User 1", uniqueName: "user-1@example.test" });
    expect(
      person(item({ id: "u1", displayName: "User 1" }), "System.AssignedTo"),
    ).not.toHaveProperty("uniqueName");
  });
  it("a name with no identity has no key: two of one name stay apart", () => {
    const a = person(
      item({ id: "u1", displayName: "Ana", descriptor: "aad.one" }),
      "System.AssignedTo",
    );
    const b = person(
      item({ id: "u2", displayName: "Ana", descriptor: "aad.two" }),
      "System.AssignedTo",
    );
    expect([a?.personKey, b?.personKey]).toEqual(["aad.one", "aad.two"]);
    expect(person(item({ id: "u3", displayName: "Ana" }), "System.AssignedTo")).not.toHaveProperty(
      "personKey",
    );
    expect(
      person(item({ displayName: "Ana", descriptor: "Ana" }), "System.AssignedTo"),
    ).not.toHaveProperty("personKey");
  });
  it("a field read as a bare string has no person", () => {
    expect(person(item("Ana"), "System.AssignedTo")).toBeUndefined();
  });
});
