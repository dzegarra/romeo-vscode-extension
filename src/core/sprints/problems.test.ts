import { describe, expect, it } from "vitest";
import { teamOf } from "../../../test/support/teamFixtures";
import { notSetUp } from "./problems";

describe("notSetUp (003 FR-007)", () => {
  it("a set up team says nothing", () => {
    expect(notSetUp(teamOf("scrum", "Team B"))).toBeUndefined();
  });
  it("lists what is missing, in plain words", () => {
    expect(notSetUp(teamOf("basic", "Gap Team"))).toBe("not set up: no area");
  });
  it("no sprints, no area and no backlog iteration", () => {
    const t = {
      ...teamOf("scrum", "Team B"),
      problems: ["noSprints", "noArea", "noBacklogIteration"] as const,
    };
    expect(notSetUp({ ...t, problems: [...t.problems], sprints: [] })).toBe(
      "not set up: no sprints, no area, no backlog iteration",
    );
  });
  it("sprints but none current", () => {
    const t = teamOf("scrum", "Team B");
    const { current: _c, ...rest } = t;
    expect(notSetUp({ ...rest, problems: [] })).toBe("not set up: no current sprint");
  });
  it("a team that could not be read says nothing (constitution II)", () => {
    expect(notSetUp(undefined)).toBeUndefined();
  });
});
