import { describe, expect, it } from "vitest";
import type { GlossaryField, GlossaryModel, GlossaryType } from "./model";
import { filterTags, filterTypeBlocks, normalise, searchHints } from "./search";

const field = (label: string, ref: string, extra: Partial<GlossaryField> = {}): GlossaryField => ({
  label,
  referenceName: ref,
  kind: "string",
  picklist: false,
  required: false,
  ...extra,
});

describe("normalise (030/FR-010)", () => {
  it("lowercases, strips accents and trims", () => {
    expect(normalise("  Revisión de Código ")).toBe("revision de codigo");
    expect(normalise("ÅNGSTRÖM")).toBe("angstrom");
  });
});

describe("filterTypeBlocks (053/FR-011)", () => {
  const types: GlossaryType[] = [
    {
      name: "Bug",
      referenceName: "Custom.Bug",
      hidden: false,
      disabled: false,
      states: [
        { name: "New", category: "Proposed" },
        { name: "Code Review", category: "InProgress" },
        { name: "Active", category: "InProgress" },
      ],
    },
    {
      name: "Task",
      hidden: false,
      disabled: false,
      states: [
        { name: "To Do", category: "Proposed" },
        { name: "Doing", category: "InProgress" },
      ],
    },
  ];
  const fields = {
    Bug: [
      field("Repro Steps", "Microsoft.VSTS.TCM.ReproSteps"),
      field("Severity", "Microsoft.VSTS.Common.Severity"),
    ],
    Task: [field("Remaining Work", "Microsoft.VSTS.Scheduling.RemainingWork")],
  };

  it("an empty query keeps every block whole", () => {
    const out = filterTypeBlocks("  ", types, fields);
    expect(out.map((b) => b.type.name)).toEqual(["Bug", "Task"]);
    expect(out[0]?.states).toHaveLength(3);
    expect(out[0]?.fields).toHaveLength(2);
  });

  it("a name or reference name match keeps the block whole", () => {
    const [b] = filterTypeBlocks("custom.", types, fields);
    expect(b?.type.name).toBe("Bug");
    expect(b?.states).toHaveLength(3);
    expect(b?.fields).toHaveLength(2);
    expect(filterTypeBlocks("TASK", types, fields).map((x) => x.type.name)).toEqual(["Task"]);
  });

  it("otherwise keeps the matching state and field rows, accents and case ignored", () => {
    const [b] = filterTypeBlocks("REPRO", types, fields);
    expect(b?.type.name).toBe("Bug");
    expect(b?.states).toEqual([]);
    expect(b?.fields?.map((f) => f.label)).toEqual(["Repro Steps"]);
    const s = filterTypeBlocks("code review", types, fields);
    expect(s[0]?.states.map((x) => x.name)).toEqual(["Code Review"]);
  });

  it("a category name matches its states in every block", () => {
    const out = filterTypeBlocks("inprogress", types, fields);
    expect(out.map((b) => b.states.map((s) => s.name))).toEqual([
      ["Code Review", "Active"],
      ["Doing"],
    ]);
  });

  it("fields not read yet: undefined; blocks without a match are left out", () => {
    const [b] = filterTypeBlocks("active", types, {});
    expect(b?.fields).toBeUndefined();
    expect(filterTypeBlocks("zzz", types, fields)).toEqual([]);
  });
});

describe("filterTags", () => {
  const tags = ["Release", "Café", "blocked"];
  it("matches the name, accents and case ignored", () => {
    expect(filterTags("", tags)).toEqual(tags);
    expect(filterTags("cafe", tags)).toEqual(["Café"]);
    expect(filterTags("BLOCK", tags)).toEqual(["blocked"]);
    expect(filterTags("zzz", tags)).toEqual([]);
  });
});

describe("searchHints (constitution I)", () => {
  it("takes the hints from the model, not from a process", () => {
    const model: GlossaryModel = {
      project: "P",
      types: {
        state: "ready",
        items: [
          { name: "Hidden", hidden: true, disabled: false, states: [] },
          {
            name: "Bug",
            hidden: false,
            disabled: false,
            states: [
              { name: "Proposed", category: "Proposed" },
              { name: "Triage", category: "Proposed" },
            ],
          },
        ],
      },
      fields: {
        Bug: { state: "ready", items: [field("Severity", "X.Severity"), field("Area", "X.Area")] },
      },
      tags: { state: "loading" },
      teams: { state: "loading" },
    };
    expect(searchHints(model)).toEqual(["Severity", "Bug", "Triage", "InProgress", "X.Area"]);
  });

  it("keeps only the category hint while nothing is loaded", () => {
    expect(searchHints(undefined)).toEqual(["InProgress"]);
  });
});
