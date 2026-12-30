import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { loadFixture, projectFixture } from "../../test/fixtures";
import { TeamStore } from "./teamStore";

function fixtureGateway() {
  const p = projectFixture("scrum");
  return makeGateway((url) => {
    const path = decodeURIComponent(url.pathname);
    if (path.endsWith("/_apis/teams")) return { body: loadFixture("_org/myTeams.json") };
    if (path.endsWith(`/_apis/projects/${p.name}/teams`))
      return { body: loadFixture("scrum/teams.json") };
    const team = p.teams.find((t) => path.includes(`/${t.id}/_apis/work/`));
    if (team) {
      const file = path.endsWith("/teamfieldvalues")
        ? "teamfieldvalues"
        : path.endsWith("/iterations")
          ? "iterations"
          : "teamsettings";
      return { body: loadFixture(`scrum/teams/${team.slug}/${file}.json`) };
    }
    throw new Error(`unexpected ${path}`);
  });
}

describe("team store (003/FR-001, FR-002, FR-010, SC-002)", () => {
  const p = projectFixture("scrum");
  const key = { org: "example-org", project: p.name, projectId: p.id };

  it("my teams of the project come from one organization-wide request", async () => {
    const { gateway, calls } = fixtureGateway();
    const store = new TeamStore(gateway);
    expect((await store.myTeams(key)).map((t) => t.name)).toEqual(["My Scrum project Team"]);
    await store.myTeams({ ...key, project: "Other", projectId: "x" });
    expect(calls).toHaveLength(1);
  });

  it("followed teams: my teams by default, else the saved names", async () => {
    const store = new TeamStore(fixtureGateway().gateway);
    expect((await store.followedTeams(key, undefined)).map((t) => t.name)).toEqual([
      "My Scrum project Team",
    ]);
    expect((await store.followedTeams(key, ["team b", "Gone team"])).map((t) => t.name)).toEqual([
      "Team B",
    ]);
  });

  it("cold: 1 + 3 per team; warm: 0; cleared by Refresh", async () => {
    const { gateway, calls } = fixtureGateway();
    const store = new TeamStore(gateway);
    const refs = await store.followedTeams(key, ["My Scrum project Team", "Team B"]);
    const loaded = await Promise.all(refs.map((r) => store.team(key, r, true)));
    expect(
      loaded.map((l) => l.team.current?.name).sort((a, b) => (a ?? "").localeCompare(b ?? "")),
    ).toEqual(["B Sprint 1", "Sprint 2"]);
    expect(calls).toHaveLength(1 + 3 * 2);
    await Promise.all(refs.map((r) => store.team(key, r, true)));
    expect(calls).toHaveLength(7);
    expect(
      gateway.log
        .all()
        .filter((r) => !r.fromCache)
        .every((r) => r.feature === "teams and sprints"),
    ).toBe(true);
    store.clear();
    await store.team(key, refs[0]!, true);
    expect(calls).toHaveLength(10);
    await store.team(key, refs[1]!, true);
    store.forget(key, [refs[0]!.id]); // only that team is read again (040)
    await Promise.all(refs.map((r) => store.team(key, r, true)));
    expect(calls).toHaveLength(16);
  });
});

describe("team days off (API-TEAM-18)", () => {
  it("an iteration the endpoint does not know (404) means no days off known", async () => {
    const { TeamStore } = await import("./teamStore");
    const { makeGateway } = await import("../../test/support/fakeGateway");
    const { gateway } = makeGateway([
      { status: 404, body: { typeKey: "IterationNotFoundException", message: "VS1530019" } },
    ]);
    const store = new TeamStore(gateway);
    const key = { org: "example-org", project: "P", projectId: "p" };
    const team = { id: "t", name: "T" } as Parameters<typeof store.teamDaysOff>[1];
    expect(await store.teamDaysOff(key, team, "00000000-0000-0000-0000-000000000001")).toEqual([]);
  });
});
