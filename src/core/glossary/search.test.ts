import { describe, expect, it } from "vitest";
import type { BoardBlock, GlossaryField, GlossaryType } from "./model";
import { filterBoards, filterFields, filterTags, filterTypes, normalise } from "./search";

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

describe("filterFields", () => {
  const byType = {
    Bug: [
      field("Repro Steps", "Microsoft.VSTS.TCM.ReproSteps", { group: "Details" }),
      field("Severity", "Microsoft.VSTS.Common.Severity", {
        picklist: true,
        values: ["1 - Critical", "2 - High"],
      }),
    ],
    Task: [field("Remaining Work", "Microsoft.VSTS.Scheduling.RemainingWork")],
  };

  it("empty or blank query returns everything", () => {
    expect(filterFields("", byType)).toEqual(byType);
    expect(filterFields("   ", byType)).toEqual(byType);
  });

  it("matches label, reference name, group and values, case and accents ignored", () => {
    expect(Object.keys(filterFields("REPRO", byType))).toEqual(["Bug"]);
    expect(filterFields("repro", byType).Bug).toHaveLength(1);
    expect(filterFields("scheduling", byType).Task).toHaveLength(1);
    expect(filterFields("detaïls", byType).Bug?.[0]?.label).toBe("Repro Steps");
    expect(filterFields("critical", byType).Bug?.[0]?.label).toBe("Severity");
  });

  it("omits types without a match; nothing matching gives an empty result", () => {
    expect(filterFields("remaining", byType)).not.toHaveProperty("Bug");
    expect(filterFields("zzz", byType)).toEqual({});
  });
});

describe("filterTypes", () => {
  const types: GlossaryType[] = [
    {
      name: "Bug",
      referenceName: "Custom.Bug",
      hidden: false,
      disabled: false,
      states: [{ name: "Code Review", category: "InProgress" }],
    },
    {
      name: "Task",
      hidden: false,
      disabled: false,
      states: [{ name: "To Do", category: "Proposed" }],
    },
  ] as GlossaryType[];

  it("matches name, reference name and state names", () => {
    expect(filterTypes("", types)).toEqual(types);
    expect(filterTypes("task", types).map((t) => t.name)).toEqual(["Task"]);
    expect(filterTypes("custom.", types).map((t) => t.name)).toEqual(["Bug"]);
    expect(filterTypes("code review", types).map((t) => t.name)).toEqual(["Bug"]);
    expect(filterTypes("zzz", types)).toEqual([]);
  });
});

describe("filterBoards", () => {
  const blocks: BoardBlock[] = [
    {
      team: "Alpha",
      board: "Stories",
      columns: [
        { name: "New", kind: "incoming", split: false, states: { Bug: "New" } },
        { name: "Code Review", kind: "inProgress", split: false, states: { Bug: "In Review" } },
      ],
    },
    { team: "Beta", board: "Epics", columns: [] },
    { team: "Gamma", board: "", error: true },
  ];

  it("empty query returns everything", () => {
    expect(filterBoards("", blocks)).toEqual(blocks);
  });

  it("team or board match keeps the whole block", () => {
    expect(filterBoards("alpha", blocks)).toEqual([blocks[0]]);
    expect(filterBoards("epics", blocks)).toEqual([blocks[1]]);
    expect(filterBoards("gamma", blocks)).toEqual([blocks[2]]);
  });

  it("column or mapped state match keeps only those columns", () => {
    const r = filterBoards("code review", blocks);
    expect(r).toHaveLength(1);
    expect(r[0]?.columns?.map((c) => c.name)).toEqual(["Code Review"]);
    expect(filterBoards("in review", blocks)[0]?.columns?.map((c) => c.name)).toEqual([
      "Code Review",
    ]);
  });

  it("no match gives an empty result", () => {
    expect(filterBoards("zzz", blocks)).toEqual([]);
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
