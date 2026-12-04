import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURES_DIR } from "../../../test/fixtures";
import { makeGateway } from "../../../test/support/fakeGateway";
import { projectTags, typeFields } from "./wit";
import { board, boards } from "./work";

const fixture = (...p: string[]) => JSON.parse(readFileSync(join(FIXTURES_DIR, ...p), "utf8"));

describe("boards / board (API-BOARD-1, API-BOARD-2)", () => {
  it("lists the team's boards as {id, name}", async () => {
    const { gateway, calls } = makeGateway([
      { body: fixture("agile", "glossary", "boards-my-agile-project-team.json") },
    ]);
    const out = await boards(gateway, "o", "My Project", "My Team");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/My%20Team/_apis/work/boards");
    expect(out.map((b) => b.name)).toContain("Stories");
    expect(Object.keys(out[0]!).sort()).toEqual(["id", "name"]);
  });

  it("reads a board's columns with type, split and state mappings", async () => {
    const { gateway, calls } = makeGateway([
      { body: fixture("agile", "glossary", "board-my-agile-project-team-stories.json") },
    ]);
    const cols = await board(gateway, "o", "p", "t", "b1");
    expect(calls[0]!.url.pathname).toBe("/o/p/t/_apis/work/boards/b1");
    expect(cols[0]).toEqual({
      name: "New",
      columnType: "incoming",
      isSplit: false,
      stateMappings: { "User Story": "New" },
    });
    expect(cols[1]!.isSplit).toBe(true);
  });

  it("a team error (500 TF400499) throws", async () => {
    const e = fixture("basic", "glossary", "boards-gap-team-error.json");
    await expect(
      boards(makeGateway([{ status: e.$status, body: e.$body }]).gateway, "o", "p", "t"),
    ).rejects.toBeDefined();
    await expect(
      board(makeGateway([{ status: 400, body: {} }]).gateway, "o", "p", "t", "b"),
    ).rejects.toBeDefined();
  });
});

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
