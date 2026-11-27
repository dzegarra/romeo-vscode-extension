import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURES_DIR } from "../../../test/fixtures";
import { makeGateway } from "../../../test/support/fakeGateway";
import { typeXmlForm } from "./wit";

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
