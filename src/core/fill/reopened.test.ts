import { describe, expect, it } from "vitest";
import type { ProcessModel, StateCategory } from "../process/model";
import { isReopened, statePosition } from "./reopened";

const states: [string, StateCategory][] = [
  ["New", "Proposed"],
  ["Approved", "Proposed"],
  ["Committed", "InProgress"],
  ["Ready-to-test", "InProgress"],
  ["Resolved", "Resolved"],
  ["Done", "Completed"],
  ["Removed", "Removed"],
];
// Listed out of category order on purpose: the category decides first.
const process: ProcessModel = {
  types: [
    {
      name: "Bug",
      disabled: false,
      states: [states[5]!, ...states.slice(0, 5), states[6]!].map(([name, category]) => ({
        name,
        category,
      })),
    },
  ],
  bugTypes: ["Bug"],
  hiddenTypes: [],
};
const pos = (state: string) => statePosition(process, "Bug", state);
const reopened = (entryStates: string[], current: string) =>
  isReopened(entryStates.map(pos), pos(current));

describe("statePosition", () => {
  it("orders by category, then by the process order inside a category", () => {
    const order = ["New", "Approved", "Committed", "Ready-to-test", "Resolved", "Done"].map(pos);
    expect(order).toEqual([...order].sort((a, b) => a! - b!));
    expect(new Set(order).size).toBe(6);
  });
  it("Removed, unknown states and types, no process: none", () => {
    expect(pos("Removed")).toBeUndefined();
    expect(pos("Nope")).toBeUndefined();
    expect(statePosition(process, "Story", "New")).toBeUndefined();
    expect(statePosition(undefined, "Bug", "New")).toBeUndefined();
  });
  it("matches names without regard to case", () => {
    expect(pos("ready-TO-test")).toBe(pos("Ready-to-test"));
  });
});

describe("isReopened", () => {
  it("is true for an earlier state of the same category", () => {
    expect(reopened(["Ready-to-test"], "Committed")).toBe(true);
  });
  it("is true for an earlier category", () => {
    expect(reopened(["Ready-to-test"], "New")).toBe(true);
    expect(reopened(["Resolved"], "Ready-to-test")).toBe(true);
    expect(reopened(["Done"], "Resolved")).toBe(true);
  });
  it("is false for the same or a later state", () => {
    expect(reopened(["Ready-to-test"], "Ready-to-test")).toBe(false);
    expect(reopened(["Ready-to-test"], "Resolved")).toBe(false);
    expect(reopened(["Committed"], "Ready-to-test")).toBe(false);
  });
  it("uses the earliest of the entry's states", () => {
    expect(reopened(["Done", "Ready-to-test"], "Resolved")).toBe(false);
    expect(reopened(["Done", "Ready-to-test"], "Committed")).toBe(true);
  });
  it("Removed and unknown states never count", () => {
    expect(reopened(["Ready-to-test"], "Removed")).toBe(false);
    expect(reopened(["Ready-to-test"], "Nope")).toBe(false);
    expect(reopened(["Removed"], "New")).toBe(false);
    expect(reopened(["Nope", "Ready-to-test"], "Committed")).toBe(true);
    expect(reopened([], "New")).toBe(false);
  });
});
