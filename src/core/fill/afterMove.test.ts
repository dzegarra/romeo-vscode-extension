import { describe, expect, it } from "vitest";
import { afterMove } from "./afterMove";
import type { Classified } from "./reopened";
import type { FillEntry } from "./settings";

const REF = "Custom.Build";
const fields = [{ name: "Build", referenceName: REF }];
const cats: Record<string, Classified> = {
  New: "Proposed",
  Active: "InProgress",
  Ready: "Resolved",
  Tested: "Resolved",
  Done: "Completed",
  Gone: "Removed",
};
const categoryOf = (_t: string, s: string): Classified => cats[s] ?? "Unknown";
const entry: FillEntry = {
  field: "Build",
  types: ["Bug"],
  states: ["Ready"],
  source: { kind: "command", command: "x" },
  suffix: "",
  clearWhenReopened: true,
};
const move = (from: string, to: string, values: Record<string, unknown> = {}) =>
  afterMove(
    [entry],
    { type: "Bug", state: from },
    { type: "Bug", state: to, values },
    categoryOf,
    fields,
  );

describe("afterMove", () => {
  it("fills when moved into a listed state with the field empty", () => {
    expect(move("Active", "Ready").action).toBe("fill");
  });
  it("nothing when the field already has a value", () => {
    expect(move("Active", "Ready", { [REF]: "1" }).action).toBe("nothing");
  });
  it("clears when moved back before the entry's categories with a value", () => {
    expect(move("Ready", "Active", { [REF]: "1" }).action).toBe("clear");
    expect(move("Ready", "New", { [REF]: "1" }).action).toBe("clear");
  });
  it("same-category unlisted state, forward move, Removed: nothing", () => {
    expect(move("Ready", "Tested", { [REF]: "1" }).action).toBe("nothing");
    expect(move("Ready", "Done", { [REF]: "1" }).action).toBe("nothing");
    expect(move("Ready", "Gone", { [REF]: "1" }).action).toBe("nothing");
  });
  it("no clear without the opt-in or without a change of state", () => {
    const off = { ...entry, clearWhenReopened: false };
    expect(
      afterMove(
        [off],
        { type: "Bug", state: "Ready" },
        { type: "Bug", state: "Active", values: { [REF]: "1" } },
        categoryOf,
        fields,
      ).action,
    ).toBe("nothing");
    expect(move("Active", "Active", { [REF]: "1" }).action).toBe("nothing");
  });
  it("nothing when the type's fields are unread", () => {
    expect(
      afterMove(
        [entry],
        { type: "Bug", state: "Active" },
        { type: "Bug", state: "Ready", values: {} },
        categoryOf,
        undefined,
      ).action,
    ).toBe("nothing");
  });
});
