import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, type ProjectSlug } from "../../../test/fixtures";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { FIXTURES_DIR } from "../../../test/fixtures";
import { parseForm } from "./form";

function xmlFormOf(slug: ProjectSlug, name: string): string {
  const file = join(FIXTURES_DIR, slug, "type-layout", `${name}-xmlform.json`);
  return (JSON.parse(readFileSync(file, "utf8")) as { xmlForm: string }).xmlForm;
}

const shape = (xml: string) =>
  parseForm(xml)?.groups.map((g) => [g.label, g.fields.map((f) => f.ref)]);

describe("parseForm (012/FR-006, API-PROCX-24, 25)", () => {
  it("Scrum PBI: one Details group, rich text and links left out", () => {
    const form = parseForm(xmlFormOf("scrum", "product-backlog-item"))!;
    expect(form.groups).toEqual([
      {
        label: "Details",
        fields: [
          { ref: "Microsoft.VSTS.Common.Priority", label: "Priority" },
          { ref: "Microsoft.VSTS.Scheduling.Effort", label: "Effort" },
          {
            ref: "Microsoft.VSTS.Common.BusinessValue",
            label: "Business Value",
          },
          { ref: "Microsoft.VSTS.Common.ValueArea", label: "Value area" },
        ],
      },
    ]);
  });

  it("Agile User Story: Planning and Classification", () => {
    const form = parseForm(xmlFormOf("agile", "user-story"))!;
    expect(form.groups.map((g) => [g.label, g.fields.map((f) => f.label)])).toEqual([
      ["Planning", ["Story Points", "Priority", "Risk"]],
      ["Classification", ["Value area"]],
    ]);
  });

  it("Basic Issue: Planning", () => {
    expect(shape(xmlFormOf("basic", "issue"))).toEqual([
      ["Planning", ["Microsoft.VSTS.Common.Priority", "Microsoft.VSTS.Scheduling.Effort"]],
    ]);
  });

  it("CMMI Requirement: every group in order, read-only dates kept", () => {
    const form = parseForm(xmlFormOf("cmmi", "requirement"))!;
    expect(form.groups.map((g) => g.label)).toEqual([
      "Planning",
      "Effort (Hours)",
      "Classification",
      "Schedule",
      "Build and test",
      "Subject Matter Experts",
    ]);
    expect(form.groups.flatMap((g) => g.fields)).toHaveLength(15);
    expect(form.groups[3]!.fields.map((f) => f.ref)).toEqual([
      "Microsoft.VSTS.Scheduling.StartDate",
      "Microsoft.VSTS.Scheduling.FinishDate",
    ]);
  });

  it.each([
    ["scrum-custom", "product-backlog-item", 4],
    ["agile-custom", "spike", 0],
    ["basic-custom", "issue", 2],
  ] as const)("%s %s: %i fields, no skipped control", (slug, name, count) => {
    const form = parseForm(xmlFormOf(slug, name))!;
    expect(form).toBeDefined();
    const refs = form.groups.flatMap((g) => g.fields.map((f) => f.ref));
    expect(refs).toHaveLength(count);
    for (const bad of ["Deployments", "Development", "Related Work", "System.Description"]) {
      expect(refs).not.toContain(bad);
    }
  });

  it("every recorded form parses and lists no header field", () => {
    let seen = 0;
    for (const slug of PROJECT_SLUGS) {
      const dir = join(FIXTURES_DIR, slug, "type-layout");
      for (const f of readdirSync(dir).filter((n) => n.endsWith("-xmlform.json"))) {
        const name = f.replace(/-xmlform\.json$/, "");
        const form = parseForm(xmlFormOf(slug, name));
        expect(form, `${slug}/${name}`).toBeDefined();
        const refs = form!.groups.flatMap((g) => g.fields.map((x) => x.ref.toLowerCase()));
        expect(refs).not.toContain("system.title");
        expect(refs).not.toContain("system.state");
        expect(refs.every((r) => r !== "")).toBe(true);
        for (const g of form!.groups) expect(g.fields.length).toBeGreaterThan(0);
        seen++;
      }
    }
    expect(seen).toBe(7);
  });

  it("strips the & accelerator and decodes entities", () => {
    const xml = `<FORM><Layout><TabGroup><Tab Label="Details"><Group Label="Pla&amp;nning &amp;&amp; more"><Column><Control Label="Sto&amp;ry Points" FieldName="A.B" Type="FieldControl"/></Column></Group></Tab></TabGroup></Layout></FORM>`;
    expect(parseForm(xml)?.groups).toEqual([
      {
        label: "Planning & more",
        fields: [{ ref: "A.B", label: "Story Points" }],
      },
    ]);
  });

  it("the nearest labelled group names a field, whatever the nesting", () => {
    const xml = `<FORM><Layout><TabGroup><Tab Label="Details"><Group><Column><Group Label="Outer"><Column><Group><Column><Control FieldName="A.One" Label="One" Type="FieldControl"/></Column></Group><Group Label="Inner"><Column><Control FieldName="A.Two" Label="Two" Type="FieldControl"/></Column></Group><Control FieldName="A.Three" Label="Three" Type="FieldControl"/></Column></Group><Control FieldName="A.Loose" Label="Loose" Type="FieldControl"/></Column></Group></Tab></TabGroup></Layout></FORM>`;
    expect(shape(xml)).toEqual([
      ["Outer", ["A.One", "A.Three"]],
      ["Inner", ["A.Two"]],
      ["", ["A.Loose"]],
    ]);
  });

  it("only the first tab counts; header fields and non-field controls are skipped", () => {
    const xml = `<FORM><Layout><Group><Control FieldName="System.Title" Type="FieldControl"/></Group><TabGroup>
      <Tab Label="Details"><Group Label="G">
        <Control FieldName="System.AssignedTo" Label="Assigned" Type="FieldControl"/>
        <Control FieldName="System.Description" Type="HtmlFieldControl"/>
        <Control FieldName="Development" Type="LinksControl"><LinksControlOptions><Filter LinkType="x"/></LinksControlOptions></Control>
        <Control Type="LabelControl" Label=""/>
        <Control FieldName="X.Keep" Label="Keep" Type="FieldControl" ReadOnly="True"/>
        <Control FieldName="X.Keep" Label="Again" Type="FieldControl"/>
      </Group></Tab>
      <Tab Label="History"><Group Label="H"><Control FieldName="X.History" Type="FieldControl"/></Group></Tab>
    </TabGroup></Layout></FORM>`;
    expect(shape(xml)).toEqual([["G", ["X.Keep"]]]);
  });

  it("comments, attributes with > inside and single quotes do not confuse it", () => {
    const xml = `<?xml version="1.0"?><FORM><!-- <Tab Label="Fake"> --><Layout><TabGroup><Tab Label='Details'><Group Label='a > b'><Control Label='x' FieldName='X.Y' Type='FieldControl'/></Group></Tab></TabGroup></Layout></FORM>`;
    expect(parseForm(xml)?.groups).toEqual([
      { label: "a > b", fields: [{ ref: "X.Y", label: "x" }] },
    ]);
  });

  it("a form with no tab, or text that is not a form, is unreadable", () => {
    expect(parseForm("<FORM><Layout/></FORM>")).toBeUndefined();
    expect(parseForm("")).toBeUndefined();
    expect(parseForm("not xml at all")).toBeUndefined();
  });

  it("a truncated form keeps what was read before the cut", () => {
    const xml = `<FORM><Layout><TabGroup><Tab Label="Details"><Group Label="G"><Control FieldName="A.B" Label="B" Type="FieldControl"/><Control FieldName="C.D" Lab`;
    expect(shape(xml)).toEqual([["G", ["A.B"]]]);
  });
});
