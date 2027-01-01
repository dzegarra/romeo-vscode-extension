import { describe, expect, it } from "vitest";
import { loadFixture } from "../../../test/fixtures";
import {
  filterFields,
  offeredFields,
  type SourceField,
  type SourceTypeField,
} from "./filterFields";

interface List {
  value: (SourceTypeField & { name: string })[];
}

// No project field list is recorded: the `type` of each recorded field is given here (API-WI-14).
const TYPES: Record<string, string> = {
  "System.Id": "integer",
  "System.AreaPath": "treePath",
  "System.IterationPath": "treePath",
  "System.CreatedDate": "dateTime",
  "System.Description": "html",
  "System.History": "history",
  "Microsoft.VSTS.Common.Priority": "integer",
};

const PROCESSES = [
  ["basic", "Issue", "issue", "Microsoft.VSTS.Scheduling.Effort"],
  ["agile", "User Story", "user-story", "Microsoft.VSTS.Scheduling.StoryPoints"],
  ["scrum", "Product Backlog Item", "product-backlog-item", "Microsoft.VSTS.Scheduling.Effort"],
  ["cmmi", "Requirement", "requirement", "Microsoft.VSTS.Scheduling.Size"],
] as const;

const projectField = (ref: string, type: string, name = ref): SourceField => ({
  referenceName: ref,
  name,
  type,
});
const info = (ref: string, allowedValues: string[] = []): SourceTypeField => ({
  referenceName: ref,
  allowedValues,
});

describe("filterFields (062/FR-019)", () => {
  it.each(PROCESSES)("%s: offers the fields of %s", (slug, type, file, effortRef) => {
    const recorded = (loadFixture(`${slug}/type-fields/${file}.json`) as List).value;
    const fields = recorded.map((f) =>
      projectField(
        f.referenceName,
        f.referenceName === effortRef ? "double" : (TYPES[f.referenceName] ?? "string"),
        f.name,
      ),
    );
    const types = [{ name: type, fields: recorded }];
    const refs = (all: { ref: string }[]) => all.map((f) => f.ref);

    const planner = refs(filterFields([{ fields, types, effortRef }]));
    expect(planner).toEqual(
      expect.arrayContaining([
        "System.AreaPath",
        "System.IterationPath",
        "System.CreatedDate",
        "Microsoft.VSTS.Common.Priority",
      ]),
    );
    for (const ref of [
      "System.Id",
      "System.Title",
      "System.WorkItemType",
      "System.State",
      "System.Tags",
      "System.AssignedTo",
      "System.Description",
      "System.History",
      effortRef,
    ])
      expect(planner).not.toContain(ref);
    expect(new Set(planner).size).toBe(planner.length);

    // The timeline has no Effort property: its field is offered here.
    expect(refs(filterFields([{ fields, types }]))).toContain(effortRef);
  });

  const fields = [
    projectField("Custom.Size", "string", "Size"),
    projectField("Custom.OtherSize", "integer", "Size"),
    projectField("Custom.Ok", "boolean", "Ok"),
    projectField("Custom.Due", "dateTime", "Due"),
    projectField("Custom.Who", "identity", "Who"),
    projectField("Custom.Notes", "plainText", "Notes"),
    projectField("Custom.Unused", "string", "Unused"),
  ];
  const one = {
    fields,
    types: [
      { name: "A", fields: [info("Custom.Size", ["S", "L"]), info("Custom.OtherSize")] },
      {
        name: "B",
        fields: [
          info("custom.size", ["S", "M", "L"]),
          info("Custom.Ok"),
          info("Custom.Due"),
          info("Custom.Who"),
          info("Custom.Notes"),
          info("Custom.Unknown"),
        ],
      },
    ],
  };

  it("gives kinds, types, picklist order and the reference name of same names", () => {
    expect(filterFields([one])).toEqual([
      { ref: "Custom.Due", name: "Due", kind: "date", types: ["B"], typeName: "Date" },
      {
        ref: "Custom.Ok",
        name: "Ok",
        kind: "values",
        types: ["B"],
        typeName: "Yes/No",
        order: ["Yes", "No"],
      },
      {
        ref: "Custom.OtherSize",
        name: "Size (Custom.OtherSize)",
        kind: "number",
        types: ["A"],
        typeName: "Number",
      },
      {
        ref: "Custom.Size",
        name: "Size (Custom.Size)",
        kind: "values",
        types: ["A", "B"],
        typeName: "Text",
        order: ["S", "M", "L"],
      },
      { ref: "Custom.Who", name: "Who", kind: "values", types: ["B"], typeName: "Person" },
    ]);
  });

  it("lists a field of several projects once, with all their types (FR-021)", () => {
    const two = {
      fields,
      types: [{ name: "C", fields: [info("Custom.Ok"), info("Custom.Unused")] }],
    };
    const all = filterFields([one, two]);
    expect(all.filter((f) => f.ref === "Custom.Ok")).toEqual([
      {
        ref: "Custom.Ok",
        name: "Ok",
        kind: "values",
        types: ["B", "C"],
        typeName: "Yes/No",
        order: ["Yes", "No"],
      },
    ]);
    expect(all.map((f) => f.ref)).toContain("Custom.Unused");
  });

  it("offers what is not added, and keeps the names", () => {
    const offered = offeredFields(filterFields([one]), ["custom.othersize", "Custom.Gone"]);
    expect(offered.map((f) => f.name)).toEqual(["Due", "Ok", "Size (Custom.Size)", "Who"]);
  });
});
