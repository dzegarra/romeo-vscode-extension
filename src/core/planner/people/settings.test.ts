import { describe, expect, it } from "vitest";
import { cleanConversion, readCapacitySettings } from "./settings";

const KEY = "org/proj";

describe("readCapacitySettings", () => {
  it("no entry: no mode, defaults", () => {
    expect(readCapacitySettings(undefined, KEY)).toEqual({
      conversion: { kind: "velocity", sprints: 3 },
      checkPersonActivities: false,
      teams: {},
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
          checkPersonActivities: true,
          teams: {
            A: {
              source: { kind: "tags", tags: ["fe", ""], prefix: "skill:" },
              map: { fe: "Dev", x: 3 },
            },
          },
        },
      },
      KEY,
    );
    expect(got.mode).toBe("pbiEstimates");
    expect(got.estimateField).toBe("X.Effort");
    expect(got.conversion).toEqual({ kind: "ratio", unitsPerDay: 2, focus: 0.5, hoursPerDay: 6 });
    expect(got.checkPersonActivities).toBe(true);
    expect(got.teams.A).toEqual({
      source: { kind: "tags", tags: ["fe"], prefix: "skill:" },
      map: { fe: "Dev" },
    });
  });

  it("cleans bad values to their defaults", () => {
    const got = readCapacitySettings(
      {
        [KEY]: {
          mode: "nope",
          conversion: { kind: "ratio", focus: -1 },
          teams: { B: { source: { kind: "field" } } },
        },
      },
      KEY,
    );
    expect(got.mode).toBeUndefined();
    expect(got.conversion).toEqual({ kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 });
    expect(got.teams.B).toEqual({ map: {} });
    expect(readCapacitySettings("junk", KEY).teams).toEqual({});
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
