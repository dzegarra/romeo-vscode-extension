import { describe, expect, it } from "vitest";
import { MAX_ID, MAX_LIST, parsePlannerMessage } from "./plannerProtocol";

describe("page messages of the Release planner are validated by the host (032 T010)", () => {
  it("accepts the known messages and returns them", () => {
    for (const m of [
      { type: "ready" },
      { type: "chooseRelease" },
      { type: "refresh" },
      { type: "lock" },
      { type: "unlock" },
      { type: "confirmMove" },
      { type: "cancelMove" },
      { type: "drop", id: 12, lane: "Team A", day: 20000 },
      { type: "undo", group: "g1" },
      { type: "setEpicColour", id: 3, colour: "#aabbcc" },
      { type: "openItem", id: 42 },
      {
        type: "setOptions",
        options: [
          { name: "levels", value: { cardId: "epic", groupId: null } },
          { name: "levels", value: { cardId: "feature", groupId: "epic" } },
          { name: "colourByEpic", value: true },
          { name: "hideTitlePrefixes", value: true },
          { name: "refreshOnReturn", value: false },
        ],
      },
      { type: "setOptions", options: [] },
    ]) {
      expect(parsePlannerMessage(m)).toEqual(m);
    }
  });

  it("drops fields that are not in the contract", () => {
    expect(parsePlannerMessage({ type: "undo", group: "g", extra: 1 })).toEqual({
      type: "undo",
      group: "g",
    });
  });

  it("rejects anything else", () => {
    const long = "x".repeat(MAX_ID + 1);
    for (const m of [
      null,
      "ready",
      42,
      {},
      { type: "nope" },
      { type: "drop", id: 1, lane: "A" },
      { type: "drop", id: 1, lane: "A", day: 1.5 },
      { type: "drop", id: 1, lane: "A", day: "5" },
      { type: "drop", id: "1", lane: "A", day: 5 },
      { type: "drop", id: 0, lane: "A", day: 5 },
      { type: "drop", id: -3, lane: "A", day: 5 },
      { type: "drop", id: 1.5, lane: "A", day: 5 },
      { type: "drop", id: 2 ** 53, lane: "A", day: 5 },
      { type: "drop", id: 1, lane: "", day: 5 },
      { type: "drop", id: 1, lane: long, day: 5 },
      { type: "undo" },
      { type: "undo", group: long },
      { type: "openItem", id: "7" },
      { type: "setEpicColour", id: 3, colour: "red; x:url(" + "a".repeat(40) },
      { type: "setEpicColour", id: 3, colour: 5 },
      { type: "setOptions" },
      { type: "setOptions", options: [{ name: "bogus", value: true }] },
      { type: "setOptions", options: [{ name: "refreshOnReturn", value: "yes" }] },
      { type: "setOptions", options: [{ name: "colourByEpic", value: 1 }] },
      { type: "setOptions", options: [{ name: "teams", value: ["A"] }] },
      { type: "setOptions", options: [{ name: "lockAfterMinutes", value: 10 }] },
      { type: "setOptions", options: [{ name: "levels", value: "epic" }] },
      { type: "setOptions", options: [{ name: "levels", value: { cardId: "e" } }] },
      { type: "setOptions", options: [{ name: "levels", value: { cardId: "", groupId: null } }] },
      { type: "setOptions", options: [{ name: "levels", value: { cardId: long, groupId: null } }] },
      { type: "setOptions", options: [{ name: "levels", value: { cardId: "e", groupId: long } }] },
      { type: "setOptions", options: [{ name: "levels", value: { cardId: "e", groupId: 3 } }] },
      {
        type: "setOptions",
        options: Array(MAX_LIST + 1).fill({ name: "refreshOnReturn", value: true }),
      },
    ]) {
      expect(parsePlannerMessage(m)).toBeUndefined();
    }
  });
});
