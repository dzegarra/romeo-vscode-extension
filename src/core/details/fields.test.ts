import { describe, expect, it } from "vitest";
import { detailsInputsOf } from "../../../test/support/detailsFixtures";
import { parseForm, type TypeForm } from "./form";
import type { DetailsInputs, FieldMeta } from "./inputs";
import { buildFields } from "./fields";

const meta = (referenceName: string, name: string, type = "string"): FieldMeta => ({
  referenceName,
  name,
  type,
});

/** The item with only its System fields (the fixture has values of its own), plus `fields`. */
function fieldsOf(i: DetailsInputs, fields: Record<string, unknown> = {}) {
  const system = Object.fromEntries(
    Object.entries(i.item!.fields).filter(([k]) => k.startsWith("System.")),
  );
  const item = { ...i.item!, fields: { ...system, ...fields } };
  return buildFields(item, { ...i, item });
}

const text = (t: string) => ({ kind: "text", text: t });

const FORM: TypeForm = {
  groups: [
    {
      label: "Planning",
      fields: [
        { ref: "Microsoft.VSTS.Scheduling.StoryPoints", label: "Story Points" },
        { ref: "Microsoft.VSTS.Common.Priority", label: "Priority" },
        { ref: "Microsoft.VSTS.Common.Risk", label: "Risk" },
      ],
    },
    {
      label: "Classification",
      fields: [{ ref: "Microsoft.VSTS.Common.ValueArea", label: "" }],
    },
  ],
};

describe("buildFields (012/FR-006)", () => {
  const base = (extra: Partial<DetailsInputs> = {}) =>
    detailsInputsOf("agile", 12, {
      fieldMeta: [
        meta("Microsoft.VSTS.Common.Priority", "Priority", "integer"),
        meta("System.Description", "Description", "html"),
        meta("System.History", "History", "history"),
        meta("Microsoft.VSTS.Common.ValueArea", "Value Area"),
        meta("Microsoft.VSTS.Scheduling.StoryPoints", "Story Points", "double"),
        meta("Microsoft.VSTS.Scheduling.StartDate", "Start Date", "dateTime"),
        meta("Microsoft.VSTS.Common.ClosedBy", "Closed By", "identity"),
        meta("Custom.Other", "Other thing"),
        meta("System.Title", "Title"),
      ],
      form: FORM,
      ...extra,
    });

  it("the form's groups in order with the fields that have a value, then History", () => {
    const m = fieldsOf(base(), {
      "Microsoft.VSTS.Scheduling.StoryPoints": 5,
      "Microsoft.VSTS.Common.ValueArea": "Business",
    });
    expect(m.groups.map((g) => g.label)).toEqual(["Planning", "Classification", "History"]);
    expect(m.groups[0]!.rows).toEqual([{ label: "Story Points", value: text("5") }]);
    // A form without a label falls back to the field's name.
    expect(m.groups[1]!.rows).toEqual([{ label: "Value Area", value: text("Business") }]);
    expect(m.groups[2]!.rows.map((r) => r.label)).toEqual(["Created", "Changed"]);
  });

  it("a group with no value is dropped", () => {
    const m = fieldsOf(base(), {
      "Microsoft.VSTS.Common.ValueArea": "Business",
    });
    expect(m.groups.map((g) => g.label)).toEqual(["Classification", "History"]);
  });

  it("created and changed are a person with the short and the full date", () => {
    const i = base();
    const m = fieldsOf(i, {
      "System.CreatedBy": {
        displayName: "Ana",
        imageUrl: "https://x/a.png",
        descriptor: "aad.ana",
      },
      "System.CreatedDate": "2026-11-27T11:48:00.000Z",
      "System.ChangedBy": { displayName: "Ben" },
      "System.ChangedDate": undefined,
    });
    const history = m.groups.find((g) => g.label === "History")!;
    const created = history.rows.find((r) => r.label === "Created")!.value;
    expect(created).toMatchObject({
      kind: "person",
      name: "Ana",
      personKey: "aad.ana",
    });
    expect(created).not.toHaveProperty("avatar");
    expect(created).toHaveProperty("dateText");
    expect(created).toHaveProperty("dateFull");
    // 12 minutes before `now` (12:00 UTC).
    expect((created as { dateText: string }).dateText).toBe("12 min ago");
    const changed = history.rows.find((r) => r.label === "Changed")!.value;
    expect(changed).toMatchObject({ kind: "person", name: "Ben" });
    expect(changed).not.toHaveProperty("dateText");
    expect(changed).not.toHaveProperty("personKey");
  });

  it("a date without a person is a date value", () => {
    const m = fieldsOf(base(), {
      "System.CreatedBy": undefined,
      "System.CreatedDate": "2026-11-27T11:48:00.000Z",
    });
    const history = m.groups.find((g) => g.label === "History")!;
    expect(history.rows[0]).toMatchObject({
      label: "Created",
      value: { kind: "date", text: "12 min ago" },
    });
  });

  it("identity values are people; datetime fields are dates, date-only ones without a time", () => {
    const form: TypeForm = {
      groups: [
        {
          label: "People",
          fields: [
            { ref: "Microsoft.VSTS.Common.ClosedBy", label: "Closed by" },
            { ref: "Microsoft.VSTS.Scheduling.StartDate", label: "Start" },
            { ref: "Microsoft.VSTS.Common.ValueArea", label: "Who" },
          ],
        },
      ],
    };
    const m = fieldsOf(base({ form }), {
      "Microsoft.VSTS.Common.ClosedBy": "Carla",
      "Microsoft.VSTS.Scheduling.StartDate": "2026-12-04T00:00:00Z",
      "Microsoft.VSTS.Common.ValueArea": { displayName: "Dan" },
    });
    expect(m.groups[0]!.rows).toEqual([
      { label: "Closed by", value: { kind: "person", name: "Carla" } },
      {
        label: "Start",
        value: { kind: "date", text: "4 Dec", full: "Friday 4 December 2026" },
      },
      { label: "Who", value: { kind: "person", name: "Dan" } },
    ]);
  });

  it("other non-rich-text fields with a value, not on the form, are in more", () => {
    const m = fieldsOf(base(), {
      "Microsoft.VSTS.Scheduling.StoryPoints": 5,
      "Microsoft.VSTS.Common.Priority": 2,
      "Custom.Other": "x",
      "System.Description": "<p>x</p>",
      "System.History": "h",
      "System.Title": "T",
    });
    expect(m.more).toEqual([{ label: "Other thing", value: text("x") }]);
    // Priority is on the form, so it is not repeated.
    expect(m.groups[0]!.rows.map((r) => r.label)).toEqual(["Story Points", "Priority"]);
  });

  it("area and iteration are never in the box", () => {
    const m = fieldsOf(base({ form: undefined }), {});
    const all = [...m.groups.flatMap((g) => g.rows), ...m.more].map((r) => r.label);
    expect(all).not.toContain("Area");
    expect(all).not.toContain("Iteration");
  });

  it("no form: one plain group without a label with roles, created, changed and the others", () => {
    const m = fieldsOf(base({ form: undefined }), {
      "Microsoft.VSTS.Scheduling.StoryPoints": 5,
      "Microsoft.VSTS.Common.Priority": 2,
      "System.Description": "<p>x</p>",
    });
    expect(m.more).toEqual([]);
    expect(m.groups).toHaveLength(1);
    expect(m.groups[0]!.label).toBe("");
    expect(m.groups[0]!.rows.map((r) => r.label)).toEqual([
      "Story Points",
      "Created",
      "Changed",
      "Priority",
    ]);
  });

  it("a role field the process lacks is left out of the plain list", () => {
    const i = { ...base({ form: undefined }), fieldMeta: [] };
    const item = {
      ...i.item!,
      fields: { "Microsoft.VSTS.Scheduling.StoryPoints": 5 },
    };
    const labels = (x: DetailsInputs) =>
      buildFields(item, x).groups.flatMap((g) => g.rows.map((r) => r.label));
    expect(labels({ ...i, item })).toContain("StoryPoints");
    expect(labels({ ...i, item, team: { ...i.team!, fieldRoles: {} } })).not.toContain(
      "StoryPoints",
    );
  });

  it("an item with nothing to show has no group", () => {
    const i = base({ form: undefined });
    const item = { ...i.item!, fields: {} };
    expect(buildFields(item, { ...i, item })).toEqual({ groups: [], more: [] });
  });

  it("a real form (Agile user story) over the item's fields", () => {
    const form = parseForm(
      `<FORM><Layout><TabGroup><Tab Label="Details"><Group Label="Planning"><Control FieldName="Microsoft.VSTS.Common.Priority" Label="Priority" Type="FieldControl"/></Group></Tab></TabGroup></Layout></FORM>`,
    )!;
    const m = fieldsOf(base({ form }), { "Microsoft.VSTS.Common.Priority": 1 });
    expect(m.groups[0]).toEqual({
      label: "Planning",
      rows: [{ label: "Priority", value: text("1") }],
    });
  });
});
