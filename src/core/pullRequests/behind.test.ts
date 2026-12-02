import { describe, expect, it } from "vitest";
import { behindNote } from "./behind";

const held = { count: 3, target: "main" };

describe("behindNote (020 FR-002)", () => {
  it("is the held count of an active PR without conflicts", () => {
    expect(behindNote({ status: "active", conflicts: false }, held)).toEqual(held);
  });
  it("is none on a PR in conflict: the conflict says more", () => {
    expect(behindNote({ status: "active", conflicts: true }, held)).toBeUndefined();
  });
  it("is none when the count is unknown or 0", () => {
    expect(behindNote({ status: "active", conflicts: false }, undefined)).toBeUndefined();
    expect(
      behindNote({ status: "active", conflicts: false }, { count: 0, target: "main" }),
    ).toBeUndefined();
  });
  it("is none on a closed PR", () => {
    expect(behindNote({ status: "completed", conflicts: false }, held)).toBeUndefined();
  });
});
