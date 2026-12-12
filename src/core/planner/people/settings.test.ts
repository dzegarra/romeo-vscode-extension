import { describe, expect, it } from "vitest";
import { cleanConversion, cleanSharedSettings, readCapacitySettings } from "./settings";

const KEY = "org/proj";

describe("readCapacitySettings", () => {
  it("no entry: no mode, defaults", () => {
    expect(readCapacitySettings(undefined, KEY)).toEqual({
      conversion: { kind: "velocity", sprints: 3 },
      skillRules: [],
    });
    expect(readCapacitySettings({ other: { mode: "taskHours" } }, KEY).mode).toBeUndefined();
  });

  it("reads a full entry", () => {
    const got = readCapacitySettings(
      {
        [KEY]: {
          mode: "pbiEstimates",
          estimateField: " X.Effort ",
          conversion: { kind: "ratio", unitsPerDay: 2, focus: 0.5, hoursPerDay: 6 },
          checkPersonActivities: true, // an old stored value: ignored
          skillRules: [
            { source: "tag", value: " fe ", activity: "Dev" },
            { source: "field", field: "X.Area", value: "Web" },
            { source: "title", value: "^\\[(\\w+)\\]" },
            { source: "tagPrefix", value: "skill:", activity: "" },
          ],
        },
      },
      KEY,
    );
    expect(got.mode).toBe("pbiEstimates");
    expect(got.estimateField).toBe("X.Effort");
    expect(got.conversion).toEqual({ kind: "ratio", unitsPerDay: 2, focus: 0.5, hoursPerDay: 6 });
    expect(got).not.toHaveProperty("checkPersonActivities");
    expect(got.skillRules).toEqual([
      { source: "tag", value: "fe", activity: "Dev" },
      { source: "field", field: "X.Area", value: "Web" },
      { source: "title", value: "^\\[(\\w+)\\]" },
      { source: "tagPrefix", value: "skill:" },
    ]);
  });

  it("cleans bad values to their defaults", () => {
    const got = readCapacitySettings(
      {
        [KEY]: {
          mode: "nope",
          conversion: { kind: "ratio", focus: -1 },
          skillRules: [
            { source: "field", value: "x" },
            { source: "title", value: "(" },
            { source: "nope", value: "x" },
            { source: "tag", value: " " },
            "junk",
          ],
        },
      },
      KEY,
    );
    expect(got.mode).toBeUndefined();
    expect(got.conversion).toEqual({ kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 });
    expect(got.skillRules).toEqual([]);
    expect(readCapacitySettings("junk", KEY).skillRules).toEqual([]);
  });

  it("cleans hiddenPeople: text keys, trimmed, once each; none when empty", () => {
    const got = readCapacitySettings(
      { [KEY]: { hiddenPeople: [" a@x.com ", "a@x.com", "", 3, null, "id-2"] } },
      KEY,
    );
    expect(got.hiddenPeople).toEqual(["a@x.com", "id-2"]);
    expect(readCapacitySettings({ [KEY]: { hiddenPeople: "junk" } }, KEY).hiddenPeople).toBe(
      undefined,
    );
    expect(readCapacitySettings({ [KEY]: { hiddenPeople: [] } }, KEY)).not.toHaveProperty(
      "hiddenPeople",
    );
  });

  it("the shared settings fall back to 8 h and Ctrl when invalid (045/FR-021)", () => {
    expect(cleanSharedSettings(undefined, undefined)).toEqual({
      dailyTarget: 8,
      repeatModifier: "ctrl",
    });
    expect(cleanSharedSettings(6.5, "shift")).toEqual({
      dailyTarget: 6.5,
      repeatModifier: "shift",
    });
    expect(cleanSharedSettings(0, "meta")).toEqual({ dailyTarget: 8, repeatModifier: "ctrl" });
    expect(cleanSharedSettings("9", "alt")).toEqual({ dailyTarget: 8, repeatModifier: "alt" });
  });

  it("velocity sprints are a whole number of at least 1", () => {
    expect(cleanConversion({ kind: "velocity", sprints: 2.9 })).toEqual({
      kind: "velocity",
      sprints: 2,
    });
    expect(cleanConversion({ kind: "velocity", sprints: 0 })).toEqual({
      kind: "velocity",
      sprints: 3,
    });
  });
});
