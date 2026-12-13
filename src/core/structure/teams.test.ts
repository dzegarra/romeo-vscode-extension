import { describe, expect, it } from "vitest";
import { structureFixture } from "./structureFixture";
import { orderByActivity, orderTeams, teamColumn, teamColumns, type TeamInput } from "./teams";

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

describe("orderByActivity", () => {
  const team = (
    name: string,
    frames: [("past" | "current" | "future")?, string?][] | null,
    yours = false,
  ): TeamInput => ({
    id: name,
    name,
    yours,
    reads:
      frames === null
        ? { ok: false, reason: "403" }
        : ({
            ok: true,
            settings: {},
            fieldValues: { values: [] },
            iterations: frames.map(([timeFrame, finishDate], i) => ({
              id: `${name}${i}`,
              name: `S${i}`,
              path: `P\\S${i}`,
              attributes: {
                ...(timeFrame ? { timeFrame } : {}),
                ...(finishDate ? { finishDate } : {}),
              },
            })),
          } as unknown as TeamInput["reads"]),
  });

  it("puts yours, then live teams, then past-only by last sprint, then no sprints or unreadable", () => {
    const order = orderByActivity([
      team("Old", [["past", "2024-03-01"]]),
      team("Zeta", [["current", "2026-12-20"]]),
      team("Empty", []),
      team("Recent", [
        ["past", "2026-10-01"],
        ["past", "2026-11-01"],
      ]),
      team("Broken", null),
      team("Alpha", [["future", "2027-01-10"]]),
      team("Mine", [["past", "2023-01-01"]], true),
    ]).map((t) => t.name);
    expect(order).toEqual(["Mine", "Alpha", "Zeta", "Recent", "Old", "Broken", "Empty"]);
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
