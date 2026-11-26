import { describe, expect, it } from "vitest";
import { detailsInputsOf } from "../../../test/support/detailsFixtures";
import type { DetailsInputs, FieldMeta } from "./inputs";
import { buildFields } from "./fields";

const meta = (referenceName: string, name: string, type = "string"): FieldMeta => ({
  referenceName,
  name,
  type,
});

function fieldsOf(i: DetailsInputs, fields: Record<string, unknown> = {}) {
  const item = { ...i.item!, fields: { ...i.item!.fields, ...fields } };
  return buildFields(item, { ...i, item });
}

describe("buildFields (012/FR-006)", () => {
  const base = () =>
    detailsInputsOf("agile", 12, {
      fieldMeta: [
        meta("Microsoft.VSTS.Common.Priority", "Priority", "integer"),
        meta("System.Description", "Description", "html"),
        meta("System.History", "History", "history"),
        meta("Microsoft.VSTS.Common.ValueArea", "Value Area"),
        meta("Microsoft.VSTS.Scheduling.StoryPoints", "Story Points", "double"),
        meta("System.Title", "Title"),
      ],
    });

  it("area, iteration, roles, created, changed, then the others", () => {
    const i = base();
    const m = fieldsOf(i, {
      "Microsoft.VSTS.Scheduling.StoryPoints": 5,
      "Microsoft.VSTS.Common.Priority": 2,
      "System.Description": "<p>x</p>",
      "System.History": "h",
    });
    expect(m.map((f) => f.label)).toEqual([
      "Area",
      "Iteration",
      "Story Points",
      "Created",
      "Changed",
      "Priority",
      "Value Area",
    ]);
    expect(m.find((f) => f.label === "Story Points")?.value).toBe("5");
    const created = m.find((f) => f.label === "Created")!.value;
    expect(created).toMatch(/^User 1 · \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/);
  });

  it("html and history fields are never listed; fields without a value are left out", () => {
    const m = fieldsOf(base(), { "System.Description": "<p>x</p>", "System.History": "h" });
    const labels = m.map((f) => f.label);
    expect(labels).not.toContain("Description");
    expect(labels).not.toContain("History");
    expect(labels).not.toContain("Title");
  });

  it("a role field the process lacks is left out", () => {
    const i = { ...base(), fieldMeta: [] };
    const item = {
      ...i.item!,
      fields: { ...i.item!.fields, "Microsoft.VSTS.Scheduling.StoryPoints": 5 },
    };
    expect(buildFields(item, { ...i, item }).map((f) => f.label)).toContain("StoryPoints");
    const lacking = { ...i, item, team: { ...i.team!, fieldRoles: {} } };
    expect(buildFields(item, lacking).map((f) => f.label)).not.toContain("StoryPoints");
  });

  it("an identity value is its display name", () => {
    const m = fieldsOf(base(), { "Microsoft.VSTS.Common.ValueArea": { displayName: "Ana" } });
    expect(m.find((f) => f.label === "Value Area")?.value).toBe("Ana");
  });
});
