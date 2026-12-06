// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (034)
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
      { type: "cancelLink" },
      { type: "linkDrop", from: 1, to: 2 },
      { type: "linkWrite", link: { kind: "dependency", first: 1, then: 2 } },
      { type: "linkWrite", link: { kind: "related", a: 1, b: 2 } },
      { type: "linkWrite", link: { kind: "duplicate", duplicate: 1, of: 2 } },
      { type: "drop", id: 12, lane: "Team A", day: 20000 },
      { type: "dropFeature", featureId: 20, lane: "Team A", grabDay: 20000, day: 20014 },
      { type: "dropOnFeature", ids: [12], featureId: 20, lane: "Team A" },
      { type: "dropSeveral", ids: [12, 13], day: 20000 },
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
      { type: "dropFeature", featureId: 20, lane: "A", day: 5 },
      { type: "dropFeature", featureId: 0, lane: "A", grabDay: 1, day: 5 },
      { type: "dropFeature", featureId: 20, lane: "A", grabDay: "1", day: 5 },
      { type: "dropOnFeature", ids: [], featureId: 20, lane: "A" },
      { type: "dropOnFeature", ids: [0], featureId: 20, lane: "A" },
      { type: "dropOnFeature", ids: [1], featureId: 20 },
      { type: "dropSeveral", ids: [], day: 5 },
      { type: "dropSeveral", ids: [0, 1], day: 5 },
      { type: "dropSeveral", ids: [1], day: 1.5 },
      { type: "dropSeveral", ids: [1] },
      { type: "linkDrop", from: 1 },
      { type: "linkDrop", from: 1, to: 1 },
      { type: "linkDrop", from: "1", to: 2 },
      { type: "linkDrop", from: 0, to: 2 },
      { type: "linkWrite" },
      { type: "linkWrite", link: { kind: "dependency", first: 1 } },
      { type: "linkWrite", link: { kind: "dependency", first: 1, then: 1 } },
      { type: "linkWrite", link: { kind: "related", a: 1.5, b: 2 } },
      { type: "linkWrite", link: { kind: "duplicate", duplicate: 1, of: "2" } },
      { type: "linkWrite", link: { kind: "parent", a: 1, b: 2 } },
      { type: "linkWrite", link: "dependency" },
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

describe("dropSeveral", () => {
  it("drops repeated ids", () => {
    expect(parsePlannerMessage({ type: "dropSeveral", ids: [3, 3, 4], day: 7 })).toEqual({
      type: "dropSeveral",
      ids: [3, 4],
      day: 7,
    });
  });
});

describe("capacityNeeded (035/FR-023)", () => {
  it("takes a boolean only", () => {
    expect(parsePlannerMessage({ type: "capacityNeeded", visible: true })).toEqual({
      type: "capacityNeeded",
      visible: true,
    });
    expect(parsePlannerMessage({ type: "capacityNeeded", visible: "yes" })).toBeUndefined();
    expect(parsePlannerMessage({ type: "capacityNeeded" })).toBeUndefined();
  });
});
