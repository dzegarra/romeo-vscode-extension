import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, projectFixture } from "../../../test/fixtures";
import { teamBacklogOf } from "../../../test/support/processFixtures";
import { levelOfType } from "./teamBacklog";

const shape = (slug: (typeof PROJECT_SLUGS)[number], team?: string) =>
  teamBacklogOf(slug, team).levels.map(
    (l) => `${l.kind}:${l.name}${l.hidden ? " (hidden)" : ""}=${l.types.join("+")}`,
  );

describe("buildTeamBacklog (002/FR-001, FR-002)", () => {
  it("Basic: Epics, Issues, Tasks; no Feature level; Issue is also the bug type", () => {
    expect(shape("basic")).toEqual([
      "portfolio:Epics=Epic",
      "requirement:Issues=Issue",
      "task:Tasks=Task",
    ]);
    const t = teamBacklogOf("basic");
    expect(t.bugTypes).toEqual(["Issue"]);
    expect(t.bugPlacement).toBe("requirements");
  });

  it("Agile: Epics hidden, Features, Stories, Tasks with Bug (asTasks)", () => {
    expect(shape("agile")).toEqual([
      "portfolio:Epics (hidden)=Epic",
      "portfolio:Features=Feature",
      "requirement:Stories=User Story",
      "task:Tasks=Task+Bug",
    ]);
    expect(teamBacklogOf("agile").bugPlacement).toBe("tasks");
  });

  it("Scrum: Bug with the requirements (asRequirements)", () => {
    expect(teamBacklogOf("scrum").bugPlacement).toBe("requirements");
    expect(levelOfType(teamBacklogOf("scrum"), "bug")?.kind).toBe("requirement");
  });

  it("CMMI: Bug with the tasks", () => {
    expect(teamBacklogOf("cmmi").bugPlacement).toBe("tasks");
  });

  it("inherited Agile: renamed requirement level with a custom type, custom level above Epics (API-PROCX-5)", () => {
    const levels = teamBacklogOf("agile-custom").levels;
    expect(levels[0]!.id).toMatch(/^Custom\./);
    expect(levels[0]!.rank).toBeGreaterThan(levels[1]!.rank);
    const req = levels.find((l) => l.kind === "requirement")!;
    expect(req.id).toBe("Microsoft.RequirementCategory");
    expect(req.types).toHaveLength(2);
  });

  it("inherited Scrum: custom levels without types are left out; renamed task level (API-PROCX-16)", () => {
    const t = teamBacklogOf("scrum-custom");
    expect(t.levels.filter((l) => l.id.startsWith("Custom."))).toEqual([]);
    expect(t.levels.at(-1)!.name).toBe("Steps");
  });

  it("other types: on no level, not hidden; the disabled one is still listed (FR-008, API-PROC-7)", () => {
    expect([...teamBacklogOf("agile").otherTypes].sort()).toEqual(["Issue", "Test Case"]);
    expect(teamBacklogOf("agile-custom").otherTypes).toContain("Issue");
    expect(teamBacklogOf("scrum").otherTypes).toContain("Impediment");
    expect(teamBacklogOf("cmmi").otherTypes).toEqual(
      expect.arrayContaining(["Issue", "Change Request", "Risk", "Review"]),
    );
  });

  it("two teams of one project each get their own model", () => {
    const p = projectFixture("agile");
    for (const team of p.teams)
      expect(teamBacklogOf("agile", team.name).levels.length).toBeGreaterThan(2);
  });

  it.each(PROJECT_SLUGS)("%s: levels in order portfolio… requirement, task", (slug) => {
    const kinds = teamBacklogOf(slug).levels.map((l) => l.kind);
    expect(kinds.slice(-2)).toEqual(["requirement", "task"]);
  });
});
