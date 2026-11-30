import { describe, expect, it } from "vitest";
import type { StateInfo } from "../process/model";
import { stateChoices } from "./stateChoices";

const states: StateInfo[] = [
  { name: "Alpha", category: "Proposed" },
  { name: "Beta", category: "InProgress" },
  { name: "Gamma", category: "Completed" },
];

describe("stateChoices (017 FR-006)", () => {
  it("lists the states of the type in process order and marks the current one", () => {
    const choices = stateChoices(states, "Beta");
    expect(choices.map((c) => c.name)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(choices.map((c) => c.current)).toEqual([false, true, false]);
    expect(choices[1]?.description).toBe("current");
    expect(choices[0]?.description).toBe("Proposed");
  });

  it("compares the current state without case", () => {
    expect(stateChoices(states, "gamma").find((c) => c.current)?.name).toBe("Gamma");
  });

  it("marks none when the current state is not in the list, and is empty without states", () => {
    expect(stateChoices(states, "Other").some((c) => c.current)).toBe(false);
    expect(stateChoices([], "Beta")).toEqual([]);
  });
});
