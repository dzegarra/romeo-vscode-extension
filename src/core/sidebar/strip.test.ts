import { describe, expect, it } from "vitest";
import { teamOf } from "../../../test/support/teamFixtures";
import { groupCurrentSprints } from "../sprints/group";
import type { Team } from "../sprints/model";
import { buildStrip } from "./strip";

const SATURDAY = "2026-11-14"; // the day the fixtures were recorded
const strip = (teams: Team[], today: string) =>
  buildStrip({ groups: groupCurrentSprints(teams), today });
const model = (teams: Team[], today: string) => {
  const s = strip(teams, today);
  if (!s || "skeleton" in s) throw new Error("no strip");
  return s;
};

describe("buildStrip (010 T016, story 1)", () => {
  it("Agile mid sprint: the iteration's own name, one segment per working day, today and the rest", () => {
    const s = model([teamOf("agile")], "2026-11-12");
    expect(s.name).toBe("Iteration 2");
    expect(s.days).toEqual([
      "past",
      "past",
      "past",
      "today",
      "left", // 9–13 Nov
      "left",
      "left",
      "left",
      "left",
      "left", // 16–20 Nov
    ]);
    expect(s.daysLeft).toBe(7);
    expect(s.lastDay).toBe(false);
    expect(s.urgent).toBe(false);
    expect(s.ended).toBeUndefined();
    expect(s.teams).toEqual(["My Agile Project Team"]);
    expect(s.otherDates).toBe(0);
  });

  it("a Saturday is not a working day: no today segment, 5 days left", () => {
    const s = model([teamOf("agile")], SATURDAY);
    expect(s.days.filter((d) => d === "today")).toHaveLength(0);
    expect(s.days.filter((d) => d === "past")).toHaveLength(5);
    expect(s.daysLeft).toBe(5);
  });

  it("urgent with 2 days left; Last day on the last day", () => {
    const two = model([teamOf("agile")], "2026-11-19");
    expect([two.daysLeft, two.urgent, two.lastDay]).toEqual([2, true, false]);
    const last = model([teamOf("agile")], "2026-11-20");
    expect([last.daysLeft, last.urgent, last.lastDay]).toEqual([1, true, true]);
    expect(last.days.at(-1)).toBe("today");
  });

  it("Scrum Sprint 2 has ended but is still current (API-TEAM-11): ended, every day past, not urgent", () => {
    const s = model([teamOf("scrum")], SATURDAY);
    expect(s.name).toBe("Sprint 2");
    expect(s.ended).toEqual({ nextStart: "16 Nov" });
    expect(s.days).toHaveLength(10);
    expect(s.days.every((d) => d === "past")).toBe(true);
    expect(s.daysLeft).toBe(0);
    expect(s.urgent).toBe(false);
    expect(s.lastDay).toBe(false);
  });

  it("Scrum default team and Team B in different sprints: the one with both dates that ends first, 1 with other dates", () => {
    const s = model([teamOf("scrum"), teamOf("scrum", "Team B")], SATURDAY);
    expect(s.name).toBe("Sprint 2");
    expect(s.teams).toEqual(["My Scrum project Team"]);
    expect(s.otherDates).toBe(1);
    expect(s.tooltip).toEqual([
      "My Scrum project Team · Sprint 2 · 2–13 Nov",
      "Team B · B Sprint 1 · 9–20 Nov",
    ]);
  });

  it("CMMI with overlapping Iteration 1 and 2: one strip, for the sprint the answer marks current", () => {
    const s = model([teamOf("cmmi")], SATURDAY);
    expect(s.name).toBe("Iteration 1");
    expect(s.days).toHaveLength(10);
  });

  it("no dated current sprint: no strip", () => {
    const team = teamOf("agile");
    const undated: Team = {
      ...team,
      current: { ...team.current!, start: undefined, finish: undefined } as never,
    };
    delete (undated.current as { start?: string }).start;
    delete (undated.current as { finish?: string }).finish;
    expect(strip([undated], SATURDAY)).toBeUndefined();
    expect(strip([], SATURDAY)).toBeUndefined();
  });

  it("an undated team's sprint counts as other dates beside a dated one", () => {
    const b = teamOf("scrum", "Team B");
    const undated: Team = {
      ...b,
      name: "Team U",
      current: { id: "u", name: "Sprint 4", path: "p\\Sprint 4", timeFrame: "current" },
    };
    const s = model([teamOf("agile"), undated], SATURDAY);
    expect(s.otherDates).toBe(1);
    expect(s.tooltip).toContain("Team U · Sprint 4 · no dates");
  });

  it("003 still loading: skeleton", () => {
    expect(buildStrip({ groups: [], today: SATURDAY, loading: true })).toEqual({ skeleton: true });
  });
});
