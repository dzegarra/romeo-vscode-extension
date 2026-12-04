import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FIXTURES_DIR } from "../../../test/fixtures";
import { parseForm } from "../details/form";
import { glossaryFields } from "./fields";

const json = (...p: string[]) => JSON.parse(readFileSync(join(FIXTURES_DIR, ...p), "utf8"));
const typeFieldsOf = (slug: string, file: string, dir = "type-fields") =>
  (
    json(slug, dir, file) as {
      value: { referenceName: string; name: string; alwaysRequired: boolean }[];
    }
  ).value;
const formOf = (slug: string, name: string) =>
  parseForm((json(slug, "type-layout", `${name}-xmlform.json`) as { xmlForm: string }).xmlForm);

// The project field list (API-WI-14) of what the tests look at.
const projectFields = [
  { referenceName: "System.Title", name: "Title", type: "string" },
  { referenceName: "System.State", name: "State", type: "string" },
  {
    referenceName: "Microsoft.VSTS.Common.Priority",
    name: "Priority",
    type: "integer",
    isPicklist: true,
  },
  { referenceName: "Microsoft.VSTS.TCM.ReproSteps", name: "Repro Steps", type: "html" },
  { referenceName: "Custom.Squad", name: "Squad", type: "string", isPicklist: true },
];

describe("glossaryFields (030/FR-004, FR-005)", () => {
  it("Agile User Story: header, then form groups in order, then the rest by label", () => {
    const rows = glossaryFields({
      projectFields,
      typeFields: typeFieldsOf("agile", "user-story.json"),
      form: formOf("agile", "user-story"),
    });
    const groups = rows.map((r) => r.group);
    const firstRest = groups.indexOf(undefined);
    expect(rows[0]!.group).toBe("Header");
    expect(rows.filter((r) => r.group === "Planning").map((r) => r.label)).toEqual([
      "Story Points",
      "Priority",
      "Risk",
    ]);
    expect(groups.slice(firstRest).every((g) => g === undefined)).toBe(true);
    const rest = rows.slice(firstRest).map((r) => r.label);
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
    expect(new Set(rows.map((r) => r.referenceName.toLowerCase())).size).toBe(rows.length);
  });

  it("kind and picklist from the project list, required from the type", () => {
    const rows = glossaryFields({
      projectFields,
      typeFields: typeFieldsOf("agile", "user-story.json"),
      form: formOf("agile", "user-story"),
    });
    const title = rows.find((r) => r.referenceName === "System.Title")!;
    expect(title).toMatchObject({ kind: "string", picklist: false, required: true });
    const priority = rows.find((r) => r.referenceName === "Microsoft.VSTS.Common.Priority")!;
    expect(priority).toMatchObject({ kind: "integer", picklist: true, group: "Planning" });
  });

  it("form unreadable: every field by label, no group; Repro Steps and a Custom field found", () => {
    const bug = typeFieldsOf("agile", "bug.json");
    const rows = glossaryFields({
      projectFields,
      typeFields: [
        ...bug,
        ...typeFieldsOf(
          "agile-custom",
          "type-fields-user-story-allowedvalues.json",
          "glossary",
        ).filter((f) => f.referenceName === "Custom.Squad"),
      ],
      form: undefined,
    });
    expect(rows.every((r) => r.group === undefined)).toBe(true);
    const labels = rows.map((r) => r.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
    expect(rows.find((r) => r.label === "Repro Steps")).toMatchObject({
      referenceName: "Microsoft.VSTS.TCM.ReproSteps",
      kind: "html",
    });
    expect(rows.find((r) => r.referenceName === "Custom.Squad")).toMatchObject({
      label: "Squad",
      picklist: true,
    });
  });

  it.each([
    ["scrum", "product-backlog-item"],
    ["cmmi", "requirement"],
    ["basic", "issue"],
  ])("%s %s: every form field first, in form order", (slug, type) => {
    const form = formOf(slug, type)!;
    const rows = glossaryFields({
      projectFields: [],
      typeFields: typeFieldsOf(slug, `${type}.json`),
      form,
    });
    const refs = form.groups.flatMap((g) => g.fields.map((f) => f.ref));
    const start = rows.findIndex((r) => r.referenceName === refs[0]);
    expect(rows.slice(start, start + refs.length).map((r) => r.referenceName)).toEqual(refs);
    expect(rows.every((r) => r.kind === "unknown")).toBe(true);
  });

  it("fills values from allowedValues of picklist rows only (030 US4)", () => {
    const typeFields = (
      json("agile-custom", "glossary", "type-fields-user-story-allowedvalues.json") as {
        value: {
          referenceName: string;
          name: string;
          alwaysRequired: boolean;
          allowedValues?: string[];
        }[];
      }
    ).value;
    const rows = glossaryFields({
      projectFields: [
        ...projectFields,
        { referenceName: "Custom.Squad", name: "Squad", type: "string", isPicklist: true },
        {
          referenceName: "Microsoft.VSTS.Common.Priority",
          name: "Priority",
          type: "integer",
          isPicklist: true,
        },
        { referenceName: "System.State", name: "State", type: "string", isPicklist: true },
      ],
      typeFields,
      form: undefined,
    });
    expect(rows.find((r) => r.referenceName === "Custom.Squad")?.values).toEqual([
      "Payments",
      "Growth",
      "Platform",
    ]);
    expect(rows.find((r) => r.referenceName === "Microsoft.VSTS.Common.Priority")?.values).toEqual([
      "1",
      "2",
      "3",
      "4",
    ]);
    expect(rows.find((r) => r.referenceName === "System.Title")).not.toHaveProperty("values");
    const none = glossaryFields({
      projectFields: [
        { referenceName: "Custom.Squad", name: "Squad", type: "string", isPicklist: true },
      ],
      typeFields: [{ referenceName: "Custom.Squad", alwaysRequired: false, allowedValues: [] }],
      form: undefined,
    });
    expect(none[0]).not.toHaveProperty("values");
  });
});
