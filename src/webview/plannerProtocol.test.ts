// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (034)
import { describe, expect, it } from "vitest";
import {
  applySharedProblem,
  MAX_CALENDAR_DAYS,
  MAX_ID,
  MAX_LIST,
  parsePlannerMessage,
} from "./plannerProtocol";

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
      { type: "assignDrop", ids: [12], person: "ann@x", sprint: "P\\R\\S1" },
      { type: "assignDrop", ids: [12], sprint: "P\\R\\S1" },
      { type: "assignWrite" },
      { type: "estimateWrite", id: 12, value: 5 },
      { type: "estimateWrite", id: 12, value: null },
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
      { type: "assignDrop", ids: [1] },
      { type: "assignDrop", ids: [], person: "a" },
      { type: "assignDrop", ids: [1], person: "" },
      { type: "assignDrop", ids: [1], sprint: 3 },
      { type: "estimateWrite", id: 1, value: -1 },
      { type: "estimateWrite", id: 1, value: "3" },
      { type: "estimateWrite", id: 0, value: 3 },
      { type: "estimateWrite", id: 1 },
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

describe("assignDrop (035/FR-015)", () => {
  it("drops repeated ids and keeps only what is given", () => {
    expect(parsePlannerMessage({ type: "assignDrop", ids: [3, 3, 4], person: "ann@x" })).toEqual({
      type: "assignDrop",
      ids: [3, 4],
      person: "ann@x",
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

describe("Capacity planner messages (035)", () => {
  it("keeps the grouping as an option", () => {
    expect(
      parsePlannerMessage({ type: "setOptions", options: [{ name: "grouping", value: "person" }] }),
    ).toEqual({ type: "setOptions", options: [{ name: "grouping", value: "person" }] });
    expect(
      parsePlannerMessage({ type: "setOptions", options: [{ name: "grouping", value: "x" }] }),
    ).toBeUndefined();
    // "Everyone" is gone: the filter of hidden people replaced it.
    expect(
      parsePlannerMessage({ type: "setOptions", options: [{ name: "everyone", value: true }] }),
    ).toBeUndefined();
  });

  it("keeps the folded lists as options (051)", () => {
    const ok = { type: "setOptions", options: [{ name: "foldedPeople", value: ["a", "b"] }] };
    expect(parsePlannerMessage(ok)).toEqual(ok);
    const acts = { type: "setOptions", options: [{ name: "foldedActivities", value: [] }] };
    expect(parsePlannerMessage(acts)).toEqual(acts);
    const members = { type: "setOptions", options: [{ name: "openMembers", value: ["u1"] }] };
    expect(parsePlannerMessage(members)).toEqual(members);
    expect(
      parsePlannerMessage({ type: "setOptions", options: [{ name: "openMembers", value: [1] }] }),
    ).toBeUndefined();
    const bad = (value: unknown) =>
      parsePlannerMessage({ type: "setOptions", options: [{ name: "foldedActivities", value }] });
    expect(bad("a")).toBeUndefined();
    expect(bad([1])).toBeUndefined();
    expect(bad([""])).toBeUndefined();
    expect(bad(Array.from({ length: 500 }, (_, i) => `k${i}`))).toBeDefined();
    expect(bad(Array.from({ length: 501 }, (_, i) => `k${i}`))).toBeUndefined();
  });

  it("opens the Capacity planner and a guide section", () => {
    expect(parsePlannerMessage({ type: "openCapacityPlanner" })).toEqual({
      type: "openCapacityPlanner",
    });
    expect(parsePlannerMessage({ type: "openGuide", anchor: "why" })).toEqual({
      type: "openGuide",
      anchor: "why",
    });
    expect(parsePlannerMessage({ type: "openGuide", anchor: "" })).toBeUndefined();
  });
});

describe("capacitySettings (035/FR-005)", () => {
  it("cleans the value like a hand edit", () => {
    expect(
      parsePlannerMessage({
        type: "capacitySettings",
        value: {
          mode: "taskHours",
          activityRules: [
            { source: "tag", value: "fe", activity: "Dev" },
            { source: "x", value: "y" },
          ],
        },
      }),
    ).toEqual({
      type: "capacitySettings",
      value: {
        mode: "taskHours",
        conversion: { kind: "velocity", sprints: 3 },
        activityRules: [{ source: "tag", value: "fe", activity: "Dev" }],
      },
    });
  });

  it("cleans the unit fields (048/FR-009): unknown unit, bad target, long names", () => {
    const msg = parsePlannerMessage({
      type: "capacitySettings",
      value: {
        mode: "pbiEstimates",
        timeUnit: "weeks",
        dailyTarget: -1,
        estimateUnit: { plural: "  story points and more words ", short: " SPSPSPSP " },
      },
    });
    expect(msg).toMatchObject({
      type: "capacitySettings",
      value: { estimateUnit: { plural: "story points and mor", short: "SPSPSP" } },
    });
    const value = (msg as unknown as { value: Record<string, unknown> }).value;
    expect(value).not.toHaveProperty("timeUnit");
    expect(value).not.toHaveProperty("dailyTarget");
  });

  it("refuses a value that is not an object", () => {
    expect(parsePlannerMessage({ type: "capacitySettings", value: "x" })).toBeUndefined();
    expect(parsePlannerMessage({ type: "capacitySettings" })).toBeUndefined();
  });
});

describe("activityUnmatched (035/FR-011)", () => {
  it("accepts a sequence number and the rules, cleaned; refuses a bad one", () => {
    expect(
      parsePlannerMessage({
        type: "activityUnmatched",
        seq: 3,
        rules: [{ source: "tag", value: "ui", activity: "Design" }, { source: "nope" }],
      }),
    ).toEqual({
      type: "activityUnmatched",
      seq: 3,
      rules: [{ source: "tag", value: "ui", activity: "Design" }],
    });
    expect(parsePlannerMessage({ type: "activityUnmatched", seq: "3", rules: [] })).toBeUndefined();
    expect(parsePlannerMessage({ type: "activityUnmatched", seq: 1 })).toBeUndefined();
  });
});

describe("ruleValues (035/FR-020)", () => {
  it("accepts a source, with a field for a Field rule", () => {
    expect(parsePlannerMessage({ type: "ruleValues", source: "tag" })).toEqual({
      type: "ruleValues",
      source: "tag",
    });
    expect(parsePlannerMessage({ type: "ruleValues", source: "field", field: "Custom.X" })).toEqual(
      { type: "ruleValues", source: "field", field: "Custom.X" },
    );
  });

  it("refuses an unknown source or an empty field", () => {
    expect(parsePlannerMessage({ type: "ruleValues", source: "x" })).toBeUndefined();
    expect(parsePlannerMessage({ type: "ruleValues", source: "field", field: "" })).toBeUndefined();
  });
});

describe("Shared capacity messages (045)", () => {
  const edits = {
    hours: { ana: { "A/s1": { Dev: 4 } } },
    daysOff: { ana: [{ start: "2026-12-22", end: "2027-01-06" }] },
    join: [{ personId: "ana", teamId: "B", fromSprintId: "s2", onlyThis: true }],
    leave: [],
  };
  it("accepts well-formed messages", () => {
    expect(parsePlannerMessage({ type: "sharedNeeded" })).toEqual({ type: "sharedNeeded" });
    expect(parsePlannerMessage({ type: "confirmApply" })).toBeUndefined();
  });
  it("validates writeShared: seq, edits and base", () => {
    const base = { ana: { "A/s1": { activities: { Dev: 2 }, daysOff: [] } } };
    expect(parsePlannerMessage({ type: "writeShared", seq: 1, edits, base })).toEqual({
      type: "writeShared",
      seq: 1,
      edits,
      base,
    });
    const refuse = (m: object) => parsePlannerMessage({ type: "writeShared", ...m });
    expect(refuse({ edits, base })).toBeUndefined();
    expect(refuse({ seq: -1, edits, base })).toBeUndefined();
    expect(refuse({ seq: 1, edits: { hours: 1 }, base })).toBeUndefined();
    expect(refuse({ seq: 1, edits })).toBeUndefined();
    expect(
      refuse({
        seq: 1,
        edits,
        base: { ana: { "A/s1": { activities: { Dev: -1 }, daysOff: [] } } },
      }),
    ).toBeUndefined();
    expect(
      refuse({
        seq: 1,
        edits,
        base: { ana: { "A/s1": { activities: {}, daysOff: [{ start: "x", end: "y" }] } } },
      }),
    ).toBeUndefined();
    expect(applySharedProblem({ type: "writeShared", seq: 1, edits, base })).toBeUndefined();
    expect(applySharedProblem({ type: "writeShared", seq: 1, edits, base: 3 })).toBe(
      "the base is malformed",
    );
  });
  it("accepts days off as plain days or Azure DevOps timestamps", () => {
    const ts = { start: "2026-12-15T00:00:00Z", end: "2026-12-16T00:00:00Z" };
    const base = { ana: { "A/s1": { activities: { Dev: 2 }, daysOff: [ts] } } };
    const mixed = { ...edits, daysOff: { ana: [ts, { start: "2026-12-22", end: "2026-12-22" }] } };
    expect(parsePlannerMessage({ type: "writeShared", seq: 1, edits: mixed, base })).toEqual({
      type: "writeShared",
      seq: 1,
      edits: mixed,
      base,
    });
    const bad = { ...edits, daysOff: { ana: [{ start: "2026-12-15Tfoo", end: "2026-12-16" }] } };
    expect(
      parsePlannerMessage({ type: "writeShared", seq: 1, edits: bad, base: {} }),
    ).toBeUndefined();
  });
  it("refuses edits of the wrong shape", () => {
    expect(
      parsePlannerMessage({ type: "writeShared", seq: 1, edits: { hours: 1 }, base: {} }),
    ).toBeUndefined();
    const bad = { ...edits, daysOff: { ana: [{ start: "x", end: "y" }] } };
    expect(
      parsePlannerMessage({ type: "writeShared", seq: 1, edits: bad, base: {} }),
    ).toBeUndefined();
  });
  it("says why a writeShared was refused, so the panel can answer it", () => {
    expect(applySharedProblem({ type: "writeShared", seq: 1, edits, base: {} })).toBeUndefined();
    expect(applySharedProblem({ type: "confirmApply" })).toBeUndefined();
    // A total across teams may pass 24 h a day (10 h in each of three teams).
    const acrossTeams = {
      ...edits,
      hours: { ana: { "A/s1": { Dev: 30 } } },
    };
    expect(
      applySharedProblem({ type: "writeShared", seq: 1, base: {}, edits: acrossTeams }),
    ).toBeUndefined();
    const tooMany = {
      ...edits,
      hours: { ana: { "A/s1": { Dev: 1001 } } },
    };
    expect(applySharedProblem({ type: "writeShared", seq: 1, base: {}, edits: tooMany })).toBe(
      'ana: 1001 h of "Dev" a day in A/s1 (0 to 1000 h)',
    );
    // NaN reaches the host as null (the message is JSON).
    const nan = JSON.parse(
      JSON.stringify({
        ...edits,
        hours: { ana: { "A/s1": { Dev: NaN } } },
      }),
    );
    expect(applySharedProblem({ type: "writeShared", seq: 1, base: {}, edits: nan })).toBe(
      'ana: null h of "Dev" a day in A/s1 (0 to 1000 h)',
    );
  });
});

describe("sprint messages (040)", () => {
  it("keeps only the names and dates of the drafts", () => {
    expect(parsePlannerMessage({ type: "openSprints", cadence: "k", start: 9 })).toEqual({
      type: "openSprints",
      cadence: "k",
      start: 9,
    });
    const iterations = [{ name: "S 2", parent: "P", teams: ["A"], after: "P\\S 1" }];
    expect(
      parsePlannerMessage({ type: "createSprints", drafts: [{ start: 1, end: 2, iterations }] }),
    ).toEqual({
      type: "createSprints",
      drafts: [{ start: 1, end: 2, iterations: [{ name: "S 2" }] }],
    });
    expect(parsePlannerMessage({ type: "cancelSprints" })).toEqual({ type: "cancelSprints" });
  });

  it("refuses anything else", () => {
    for (const bad of [
      { type: "openSprints", cadence: "", start: 9 },
      { type: "openSprints", cadence: "k" },
      { type: "createSprints", drafts: [] },
      { type: "createSprints", drafts: [{ start: "x", iterations: [] }] },
      { type: "createSprints", drafts: [{ iterations: [{ name: 3 }] }] },
    ])
      expect(parsePlannerMessage(bad)).toBeUndefined();
  });
});

describe("calendar messages (061)", () => {
  it("accepts them", () => {
    for (const m of [
      { type: "calendarConnect" },
      { type: "calendarRetry" },
      { type: "calendarIgnore", days: ["2026-12-24", "2027-01-04"] },
      { type: "calendarRestore", days: ["2026-12-24"] },
    ])
      expect(parsePlannerMessage(m)).toEqual(m);
  });

  it("rejects anything but a bounded list of YYYY-MM-DD dates", () => {
    const tooMany = Array.from({ length: MAX_CALENDAR_DAYS + 1 }, () => "2026-12-24");
    for (const days of [
      undefined,
      "2026-12-24",
      [],
      [20000],
      ["24/12/2026"],
      ["2026-12-24T00:00:00Z"],
      ["2026-13-01"],
      tooMany,
    ])
      for (const type of ["calendarIgnore", "calendarRestore"])
        expect(parsePlannerMessage({ type, days })).toBeUndefined();
  });
});
