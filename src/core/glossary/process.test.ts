import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FIXTURES_DIR, PROJECT_SLUGS } from "../../../test/fixtures";
import { type ProcessEntry, processLabel } from "./process";

const json = (...p: string[]) => JSON.parse(readFileSync(join(FIXTURES_DIR, ...p), "utf8"));
const processes = (json("_org", "processes.json") as { value: ProcessEntry[] }).value;
const templateOf = (slug: string) =>
  (
    json(slug, "project.json") as {
      capabilities: { processTemplate: { templateName: string; templateTypeId: string } };
    }
  ).capabilities.processTemplate;

const parents: Record<string, string | undefined> = {
  basic: undefined,
  agile: undefined,
  scrum: undefined,
  cmmi: undefined,
  "agile-custom": "Agile",
  "scrum-custom": "Scrum",
  "basic-custom": "Basic",
};

describe("processLabel (053/FR-002)", () => {
  it.each(PROJECT_SLUGS)("%s: name, and parent for an inherited process", (slug) => {
    const t = templateOf(slug);
    const label = processLabel(t.templateName, t.templateTypeId, processes);
    expect(label).toEqual(
      parents[slug] ? { name: t.templateName, parent: parents[slug] } : { name: t.templateName },
    );
  });

  it("Agile Custom inherits Agile", () => {
    const t = templateOf("agile-custom");
    expect(processLabel(t.templateName, t.templateTypeId, processes)).toEqual({
      name: "Agile Custom",
      parent: "Agile",
    });
  });

  it("without the process list the name stands alone", () => {
    const t = templateOf("agile-custom");
    expect(processLabel(t.templateName, t.templateTypeId, undefined)).toEqual({
      name: "Agile Custom",
    });
  });

  it("a missing name gives nothing", () => {
    expect(processLabel(undefined, processes[0]!.typeId, processes)).toBeUndefined();
    expect(processLabel("", processes[0]!.typeId, processes)).toBeUndefined();
  });
});
