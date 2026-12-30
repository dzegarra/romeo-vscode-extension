import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../../test/support/fakeGateway";
import {
  PROJECT_SLUGS,
  cardSettingsAnswer,
  isErrorAnswer,
  projectFixture,
  teamAnswer,
} from "../../../test/fixtures";
import type { CapacityAnswer } from "../../core/answers";
import {
  addTeamIteration,
  areaItemPaths,
  areaTree,
  cardSettings,
  isNoTeamWritePermission,
  removeTeamIteration,
  teamCapacity,
  updateMemberCapacity,
  type AreaNode,
} from "./work";

describe("cardSettings (API-BOARD-9)", () => {
  it("asks the level's id as the board and keeps the field order per type", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          cards: {
            Bug: [
              { fieldIdentifier: "System.Id" },
              { fieldIdentifier: "System.Tags", displayFormat: "x" },
            ],
          },
        },
      },
    ]);
    expect(
      await cardSettings(gateway, "o", "My Project", "My Team", "Microsoft.RequirementCategory"),
    ).toEqual({
      Bug: ["System.Id", "System.Tags"],
    });
    expect(calls[0]!.url.pathname).toBe(
      "/o/My%20Project/My%20Team/_apis/work/boards/Microsoft.RequirementCategory/cardsettings",
    );
    expect(calls[0]!.url.searchParams.get("api-version")).toBe("7.1");
  });

  it("tolerates a missing cards object and malformed entries", async () => {
    const a = makeGateway([{ body: {} }]);
    expect(await cardSettings(a.gateway, "o", "p", "t", "b")).toEqual({});
    const b = makeGateway([
      {
        body: {
          cards: {
            T: [{}, { fieldIdentifier: 3 }, { fieldIdentifier: "A" }],
            U: null,
          },
        },
      },
    ]);
    expect(await cardSettings(b.gateway, "o", "p", "t", "b")).toEqual({
      T: ["A"],
      U: [],
    });
  });

  it("parses the recorded answers of the four projects", async () => {
    let checked = 0;
    for (const slug of PROJECT_SLUGS) {
      const project = projectFixture(slug);
      for (const team of project.teams) {
        for (const level of [
          "Microsoft.RequirementCategory",
          "Microsoft.FeatureCategory",
          "Microsoft.EpicCategory",
        ]) {
          let answer;
          try {
            answer = cardSettingsAnswer<{ cards: Record<string, unknown> }>(slug, team.name, level);
          } catch {
            continue; // not recorded for this team and level
          }
          if (isErrorAnswer(answer)) continue;
          const { gateway } = makeGateway([{ body: answer }]);
          const parsed = await cardSettings(gateway, "o", project.name, team.name, level);
          expect(Object.keys(parsed)).toEqual(Object.keys(answer.cards));
          for (const fields of Object.values(parsed)) {
            expect(fields.length).toBeGreaterThan(0);
            expect(fields).toContain("System.Title");
          }
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(8);
  });
});

describe("teamCapacity (API-TEAM-19)", () => {
  it("asks the sprint's capacities and parses the recorded answers of every project", async () => {
    const { gateway, calls } = makeGateway([{ body: { teamMembers: [] } }]);
    await teamCapacity(gateway, "o", "My Project", "t1", "it1");
    expect(calls[0]!.url.pathname).toBe(
      "/o/My%20Project/t1/_apis/work/teamsettings/iterations/it1/capacities",
    );
    expect(calls[0]!.url.searchParams.get("api-version")).toBe("7.1");

    let withDaysOff = 0;
    for (const slug of PROJECT_SLUGS) {
      const team = projectFixture(slug).teams.find((t) => t.isDefault)!;
      const answer = teamAnswer<CapacityAnswer>(slug, team.name, "capacities-current.json");
      expect(isErrorAnswer(answer)).toBe(false);
      const g = makeGateway([{ body: answer }]);
      const parsed = await teamCapacity(g.gateway, "o", slug, team.id, "it");
      for (const m of parsed.teamMembers) {
        expect(m.teamMember.id).toBeTruthy();
        if (m.daysOff?.length) withDaysOff++;
      }
    }
    expect(withDaysOff).toBeGreaterThanOrEqual(1);
  });
});

describe("areaTree (API-TEAM-22)", () => {
  it("asks the tree with $depth and builds the paths a work item has", async () => {
    const root: AreaNode = {
      id: 1,
      name: "My Project",
      hasChildren: true,
      children: [
        {
          id: 2,
          name: "Team A",
          hasChildren: true,
          children: [{ id: 3, name: "UI", hasChildren: false }],
        },
        { id: 4, name: "Team B", hasChildren: false },
      ],
    };
    const { gateway, calls } = makeGateway([{ body: root }]);
    const tree = await areaTree(gateway, "o", "My Project");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/classificationnodes/areas");
    expect(calls[0]!.url.searchParams.get("$depth")).toBe("10");
    expect(areaItemPaths(tree)).toEqual([
      "My Project",
      "My Project\\Team A",
      "My Project\\Team A\\UI",
      "My Project\\Team B",
    ]);
  });
});

describe("updateMemberCapacity (API-TEAM-23)", () => {
  const capacity = {
    activities: [{ name: "Development", capacityPerDay: 4 }],
    daysOff: [{ start: "2027-06-30", end: "2027-07-01" }],
  };

  it("PATCHes the person's entry with the full body and returns the answer", async () => {
    const saved = { teamMember: { id: "u1" }, ...capacity };
    const { gateway, calls } = makeGateway([{ body: saved }]);
    expect(
      await updateMemberCapacity(gateway, "o", "My Project", "t1", "it1", "u1", capacity),
    ).toEqual(saved);
    expect(calls[0]!.init.method).toBe("PATCH");
    expect(calls[0]!.url.pathname).toBe(
      "/o/My%20Project/t1/_apis/work/teamsettings/iterations/it1/capacities/u1",
    );
    expect(calls[0]!.url.searchParams.get("api-version")).toBe("7.1");
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual(capacity);
  });

  it("refuses an empty activities list without a request", async () => {
    const { gateway, calls } = makeGateway([]);
    await expect(
      updateMemberCapacity(gateway, "o", "p", "t", "it", "u", { activities: [], daysOff: [] }),
    ).rejects.toThrow(/empty/);
    expect(calls).toHaveLength(0);
  });

  it("keeps the server's 400 as an error that is not a permission one", async () => {
    const { gateway } = makeGateway([
      {
        status: 400,
        body: { typeKey: "ArgumentOutOfRangeException", message: "patch.Activities" },
      },
    ]);
    const e = await updateMemberCapacity(gateway, "o", "p", "t", "it", "u", capacity).catch(
      (x: unknown) => x,
    );
    expect(e).toMatchObject({ status: 400 });
    expect(isNoTeamWritePermission(e)).toBe(false);
  });

  it("recognises the 500 TF400491 as no permission", async () => {
    const { gateway } = makeGateway([
      {
        status: 500,
        body: {
          typeKey: "TeamSecurityException",
          message: "TF400491: User has no team write permissions.",
        },
      },
    ]);
    const e = await updateMemberCapacity(gateway, "o", "p", "t", "it", "u", capacity).catch(
      (x: unknown) => x,
    );
    expect(isNoTeamWritePermission(e)).toBe(true);
    expect(isNoTeamWritePermission(new Error("x"))).toBe(false);
  });
});

describe("a team's sprint writes (API-TEAM-25)", () => {
  const url = "/o/My%20Project/My%20Team/_apis/work/teamsettings/iterations";
  const denied = {
    status: 500,
    body: {
      message: "TF400491: User has no team write permissions.",
      typeKey: "TeamSecurityException",
    },
  };

  it("posts the identifier and answers the sprint", async () => {
    const sprint = { id: "g1", name: "Sprint 9", path: "My Project\\Sprint 9", attributes: {} };
    const { gateway, calls } = makeGateway([{ status: 201, body: sprint }]);
    expect(await addTeamIteration(gateway, "o", "My Project", "My Team", "g1")).toEqual(sprint);
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url.pathname).toBe(url);
    expect(sentBody(calls[0]!.init)).toEqual({ id: "g1" });
  });

  it("removes by identifier (204)", async () => {
    const { gateway, calls } = makeGateway([{ status: 204 }]);
    await removeTeamIteration(gateway, "o", "My Project", "My Team", "g1");
    expect(calls[0]!.init.method).toBe("DELETE");
    expect(calls[0]!.url.pathname).toBe(`${url}/g1`);
  });

  it("throws a permission refusal once, recognised by typeKey", async () => {
    for (const write of [addTeamIteration, removeTeamIteration]) {
      const { gateway, calls } = makeGateway([denied]);
      const error = await write(gateway, "o", "p", "t", "g1").catch((e: unknown) => e);
      expect(isNoTeamWritePermission(error)).toBe(true);
      expect(calls).toHaveLength(1);
    }
  });
});
