import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import { PROJECT_SLUGS, projectFixture, teamAnswer } from "../../../test/fixtures";
import type { TeamMemberAnswer } from "../../core/answers";
import { teamMembers } from "./teams";

describe("teamMembers (API-PPL-1)", () => {
  it("asks the team's members and returns the list", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          count: 1,
          value: [{ identity: { id: "i1", displayName: "A" } }],
        },
      },
    ]);
    const list = await teamMembers(gateway, "o", "My Project", "t 1");
    expect(list.map((m) => m.identity.id)).toEqual(["i1"]);
    expect(calls[0]!.url.pathname).toBe("/o/_apis/projects/My%20Project/teams/t%201/members");
  });

  it("tolerates an answer without a list", async () => {
    const { gateway } = makeGateway([{ body: {} }]);
    expect(await teamMembers(gateway, "o", "p", "t")).toEqual([]);
  });

  it("parses the recorded answers of every project", async () => {
    for (const slug of PROJECT_SLUGS) {
      const team = projectFixture(slug).teams.find((t) => t.isDefault)!;
      const answer = teamAnswer<{ value: TeamMemberAnswer[] }>(slug, team.name, "members.json");
      const { gateway } = makeGateway([{ body: answer }]);
      const members = await teamMembers(gateway, "o", slug, team.id);
      expect(members.length).toBeGreaterThan(0);
      for (const m of members) {
        expect(m.identity.id).toBeTruthy();
        expect(m.identity.displayName).toBeTruthy();
      }
    }
  });
});
