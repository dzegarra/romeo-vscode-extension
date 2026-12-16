import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURES_DIR } from "../../../test/fixtures";
import { makeGateway } from "../../../test/support/fakeGateway";
import { projectTags, typeFields } from "./wit";
import { processes } from "./process";

const fixture = (...p: string[]) => JSON.parse(readFileSync(join(FIXTURES_DIR, ...p), "utf8"));

describe("projectTags (API-WI-13) and typeFields allowedValues (API-PROCX-26)", () => {
  it("returns the tag names", async () => {
    const answer = fixture("agile", "glossary", "tags.json");
    const { gateway, calls } = makeGateway([{ body: answer }]);
    const out = await projectTags(gateway, "o", "My Project");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/tags");
    expect(out).toEqual(answer.value.map((t: { name: string }) => t.name));
  });

  it("keeps allowedValues per field, [] when none", async () => {
    const answer = fixture("agile", "glossary", "type-fields-bug-allowedvalues.json");
    const out = await typeFields(makeGateway([{ body: answer }]).gateway, "o", "p", "Bug");
    expect(out).toHaveLength(answer.value.length);
    expect(out.every((f) => Array.isArray(f.allowedValues))).toBe(true);
    expect(out.some((f) => f.allowedValues.length > 0)).toBe(true);
    expect(out.some((f) => f.allowedValues.length === 0)).toBe(true);
  });
});

describe("processes (API-PROCX-1)", () => {
  it("returns typeId, name and parent, no parent for a system process", async () => {
    const answer = fixture("_org", "processes.json");
    const { gateway, calls } = makeGateway([{ body: answer }]);
    const out = await processes(gateway, "o");
    expect(calls[0]!.url.pathname).toBe("/o/_apis/work/processes");
    expect(out).toHaveLength(answer.count);
    expect(out.find((p) => p.name === "Scrum")).toEqual({
      typeId: "6b724908-ef14-45cf-84f8-768b5384da45",
      name: "Scrum",
      parentProcessTypeId: "00000000-0000-0000-0000-000000000000",
    });
    expect(out.some((p) => p.parentProcessTypeId === undefined)).toBe(false);
  });
});
