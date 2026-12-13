import { describe, expect, it } from "vitest";
import { cleanConversion, cleanSharedSettings, readCapacitySettings } from "./settings";

const KEY = "org/proj";

describe("readCapacitySettings", () => {
  it("no entry: no mode, defaults", () => {
    expect(readCapacitySettings(undefined, KEY)).toEqual({
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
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
          activityRules: [
            { source: "tag", value: " fe ", activity: "Dev" },
            { source: "field", field: "X.Area", value: "Web" },
            { source: "title", value: "^\\[(\\w+)\\]" },
            { source: "tagPrefix", value: "activity:", activity: "" },
          ],
        },
      },
      KEY,
    );
    expect(got.mode).toBe("pbiEstimates");
    expect(got.estimateField).toBe("X.Effort");
    expect(got.conversion).toEqual({ kind: "ratio", unitsPerDay: 2, focus: 0.5, hoursPerDay: 6 });
    expect(got).not.toHaveProperty("checkPersonActivities");
    expect(got.activityRules).toEqual([
      { source: "tag", value: "fe", activity: "Dev" },
      { source: "field", field: "X.Area", value: "Web" },
      { source: "title", value: "^\\[(\\w+)\\]" },
      { source: "tagPrefix", value: "activity:" },
    ]);
  });

  it("cleans bad values to their defaults", () => {
    const got = readCapacitySettings(
      {
        [KEY]: {
          mode: "nope",
          conversion: { kind: "ratio", focus: -1 },
          activityRules: [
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
    expect(got.activityRules).toEqual([]);
    expect(readCapacitySettings("junk", KEY).activityRules).toEqual([]);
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

  it("the shared settings fall back to Ctrl when invalid (045/FR-021)", () => {
    expect(cleanSharedSettings(undefined)).toEqual({ repeatModifier: "ctrl" });
    expect(cleanSharedSettings("shift")).toEqual({ repeatModifier: "shift" });
    expect(cleanSharedSettings("meta")).toEqual({ repeatModifier: "ctrl" });
    expect(cleanSharedSettings("alt")).toEqual({ repeatModifier: "alt" });
  });

  it("reads the units: time unit, estimate unit and daily target (048/FR-009)", () => {
    const got = readCapacitySettings(
      {
        [KEY]: {
          timeUnit: "days",
          dailyTarget: 0.8,
          estimateUnit: {
            plural: "  story points of the team that is very long ",
            short: " pointsxyz ",
          },
        },
      },
      KEY,
    );
    expect(got.timeUnit).toBe("days");
    expect(got.dailyTarget).toBe(0.8);
    expect(got.estimateUnit).toEqual({ plural: "story points of the", short: "points" });
    expect(got.estimateUnit?.plural.length).toBeLessThanOrEqual(20);
  });

  it("bad units are dropped (048/FR-009)", () => {
    for (const bad of [0, -2, "8", NaN, null]) {
      expect(readCapacitySettings({ [KEY]: { dailyTarget: bad } }, KEY)).not.toHaveProperty(
        "dailyTarget",
      );
    }
    const got = readCapacitySettings(
      { [KEY]: { timeUnit: "weeks", estimateUnit: { plural: "  ", short: "p" } } },
      KEY,
    );
    expect(got).not.toHaveProperty("timeUnit");
    expect(got).not.toHaveProperty("estimateUnit");
    expect(readCapacitySettings({ [KEY]: { timeUnit: "hours" } }, KEY)).not.toHaveProperty(
      "timeUnit",
    );
    expect(
      readCapacitySettings({ [KEY]: { estimateUnit: { plural: "pts", short: " " } } }, KEY)
        .estimateUnit,
    ).toEqual({ plural: "pts" });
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
