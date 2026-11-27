import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURES_DIR } from "../../../test/fixtures";
import { makeGateway } from "../../../test/support/fakeGateway";
import { typeRules } from "./process";
import { typeFields, typeXmlForm } from "./wit";

describe("typeXmlForm (API-PROCX-22)", () => {
  it("asks the project's one type by name and returns its xmlForm", async () => {
    const answer = JSON.parse(
      readFileSync(join(FIXTURES_DIR, "agile", "type-layout", "user-story-xmlform.json"), "utf8"),
    ) as { xmlForm: string };
    const { gateway, calls } = makeGateway([{ body: answer }]);
    expect(await typeXmlForm(gateway, "o", "My Project", "User Story")).toBe(answer.xmlForm);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workitemtypes/User%20Story");
    expect(calls[0]!.url.searchParams.get("api-version")).toBe("7.1");
  });

  it("an answer without a form is undefined; a failed request throws", async () => {
    expect(await typeXmlForm(makeGateway([{ body: {} }]).gateway, "o", "p", "T")).toBeUndefined();
    expect(
      await typeXmlForm(makeGateway([{ body: { xmlForm: "" } }]).gateway, "o", "p", "T"),
    ).toBeUndefined();
    await expect(
      typeXmlForm(makeGateway([{ status: 404, body: {} }]).gateway, "o", "p", "T"),
    ).rejects.toBeDefined();
  });
});

const fixture = (...p: string[]) => JSON.parse(readFileSync(join(FIXTURES_DIR, ...p), "utf8"));

describe("typeFields (API-PROCX-20)", () => {
  it("asks the type's fields with $expand=all and keeps alwaysRequired", async () => {
    const answer = fixture("cmmi", "type-fields", "bug.json") as {
      value: { referenceName: string; alwaysRequired: boolean }[];
    };
    const { gateway, calls } = makeGateway([{ body: answer }]);
    const out = await typeFields(gateway, "o", "My Project", "Bug");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/workitemtypes/Bug/fields");
    expect(calls[0]!.url.searchParams.get("$expand")).toBe("all");
    expect(out).toHaveLength(answer.value.length);
    const required = out.filter((f) => f.alwaysRequired).map((f) => f.referenceName);
    expect(required).toEqual(
      answer.value.filter((f) => f.alwaysRequired).map((f) => f.referenceName),
    );
    expect(required.length).toBeGreaterThan(0);
    expect(required).toContain("System.Title");
  });

  it("a failed request throws", async () => {
    await expect(
      typeFields(makeGateway([{ status: 404, body: {} }]).gateway, "o", "p", "T"),
    ).rejects.toBeDefined();
  });
});

describe("typeRules (API-PROCX-20)", () => {
  it("asks the process's rules of one type by reference name", async () => {
    const answer = fixture("cmmi", "type-rules", "bug.json") as {
      value: unknown[];
    };
    const { gateway, calls } = makeGateway([{ body: answer }]);
    const out = await typeRules(gateway, "o", "tpl-id", "Microsoft.VSTS.WorkItemTypes.Bug");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.pathname).toBe(
      "/o/_apis/work/processes/tpl-id/workitemtypes/Microsoft.VSTS.WorkItemTypes.Bug/rules",
    );
    expect(out).toHaveLength(answer.value.length);
    expect(out.some((r) => r.actions.some((a) => a.actionType === "makeRequired"))).toBe(true);
    expect(out[0]!.conditions[0]).toHaveProperty("conditionType");
  });

  it("a refused read throws", async () => {
    await expect(
      typeRules(makeGateway([{ status: 403, body: {} }]).gateway, "o", "p", "T"),
    ).rejects.toBeDefined();
  });
});
