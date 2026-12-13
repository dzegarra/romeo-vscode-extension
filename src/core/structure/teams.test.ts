import { describe, expect, it } from "vitest";
import { structureFixture } from "./structureFixture";
import { orderTeams, teamColumn, teamColumns, type TeamInput } from "./teams";

describe("orderTeams", () => {
  it("puts the user's teams first, then alphabetical", () => {
    const t = (name: string, yours = false) => ({ name, yours });
    expect(orderTeams([t("b"), t("C", true), t("a"), t("A2", true)]).map((x) => x.name)).toEqual([
      "A2",
      "C",
      "a",
      "b",
    ]);
  });
});

describe("teamColumns on the recorded projects", () => {
  it("marks the agile team without areas as not set up, the others ok", () => {
    const { teams } = structureFixture("agile", ["Team D"]);
    const cols = teamColumns(teams);
    expect(cols.map((c) => [c.name, c.yours, c.status])).toEqual([
      ["Team D", true, "ok"],
      ["My Agile Project Team", false, "ok"],
      ["Team C", false, "ok"],
      ["Team E", false, "notSetUp"],
    ]);
  });
  it("marks the basic gap-team (no area) as not set up", () => {
    const col = teamColumns(structureFixture("basic").teams).find((c) => c.id === "gap-team");
    expect(col?.status).toBe("notSetUp");
    expect(col?.defaultMacro).toBe("@currentIteration");
    expect(col?.defaultArea).toBeUndefined();
  });
  it("carries the header texts", () => {
    const col = teamColumns(structureFixture("scrum").teams).find((c) => c.id === "team-b");
    expect(col).toMatchObject({
      status: "ok",
      backlogIteration: "My Scrum project",
      defaultIteration: "Sprint 3",
      defaultMacro: "@currentIteration",
      defaultArea: "My Scrum project\\Team B",
    });
  });
});

describe("teamColumn", () => {
  const ok: TeamInput = structureFixture("scrum").teams[0]!;
  it("is not set up when the backlog iteration is the all-zero GUID", () => {
    const reads = ok.reads as Extract<TeamInput["reads"], { ok: true }>;
    const col = teamColumn({
      ...ok,
      reads: {
        ...reads,
        settings: {
          ...reads.settings,
          backlogIteration: { id: "00000000-0000-0000-0000-000000000000", name: "" },
        },
      },
    });
    expect(col.status).toBe("notSetUp");
    expect(col.backlogIteration).toBeUndefined();
  });
  it("is unreadable with the reason", () => {
    expect(
      teamColumn({ id: "x", name: "X", yours: false, reads: { ok: false, reason: "403" } }),
    ).toEqual({
      id: "x",
      name: "X",
      yours: false,
      status: "unreadable",
      reason: "403",
    });
  });
});
