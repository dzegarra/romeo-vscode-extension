import { describe, expect, it } from "vitest";
import { applicableEntries, clearCandidates, entryFor, resolveFieldName } from "./entries";
import type { FillEntry } from "./settings";

const fields = [
  { name: "Integration Build", referenceName: "Microsoft.VSTS.Build.IntegrationBuild" },
  { name: "Other", referenceName: "Custom.Other" },
];
const entry = (over: Partial<FillEntry> = {}): FillEntry => ({
  field: "Integration Build",
  types: ["Bug"],
  states: ["Resolved"],
  source: { kind: "command", command: "x" },
  suffix: "",
  clearWhenReopened: false,
  ...over,
});
const item = (values: Record<string, unknown> = {}, type = "Bug", state = "Resolved") => ({
  type,
  state,
  values,
});

describe("resolveFieldName", () => {
  it("resolves by name or reference name, case ignored", () => {
    expect(resolveFieldName("integration build", fields)).toBe(
      "Microsoft.VSTS.Build.IntegrationBuild",
    );
    expect(resolveFieldName("custom.other", fields)).toBe("Custom.Other");
    expect(resolveFieldName("Nope", fields)).toBeUndefined();
  });
});

describe("applicableEntries", () => {
  it("applies when type, state match and the field is empty", () => {
    expect(entryFor([entry()], item(), fields)?.referenceName).toBe(
      "Microsoft.VSTS.Build.IntegrationBuild",
    );
  });
  it("not when the field has a value, the type or state differ, or the type lacks the field", () => {
    expect(
      entryFor([entry()], item({ "Microsoft.VSTS.Build.IntegrationBuild": "1" }), fields),
    ).toBeUndefined();
    expect(entryFor([entry()], item({}, "Task"), fields)).toBeUndefined();
    expect(entryFor([entry()], item({}, "Bug", "Active"), fields)).toBeUndefined();
    expect(entryFor([entry({ field: "Missing" })], item(), fields)).toBeUndefined();
    expect(entryFor([entry()], item(), undefined)).toBeUndefined();
  });
  it("empty types and states match any; whitespace counts as empty", () => {
    const e = entry({ types: [], states: [] });
    expect(
      entryFor([e], item({ "Microsoft.VSTS.Build.IntegrationBuild": "  " }, "X", "Y"), fields),
    ).toBeDefined();
  });
  it("first entry wins per field; different fields are all listed", () => {
    const a = entry({ suffix: "a" });
    const b = entry({ suffix: "b" });
    const c = entry({ field: "Custom.Other" });
    const all = applicableEntries([a, b, c], item(), fields);
    expect(all.map((x) => x.entry)).toEqual([a, c]);
    expect(entryFor([a, b], item(), fields)?.entry).toBe(a);
  });
});

describe("clearCandidates", () => {
  it("lists opted-in entries whose field has a value", () => {
    const e = entry({ clearWhenReopened: true });
    const v = { "Microsoft.VSTS.Build.IntegrationBuild": "1.0+" };
    expect(clearCandidates([e], item(v, "Bug", "Active"), fields)).toHaveLength(1);
    expect(clearCandidates([entry()], item(v), fields)).toHaveLength(0);
    expect(clearCandidates([e], item({}), fields)).toHaveLength(0);
  });
});
