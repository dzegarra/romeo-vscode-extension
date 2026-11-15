import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { loadFixture, projectFixture } from "../../test/fixtures";
import { ProcessStore } from "./processStore";

// Answers the recorded fixtures by URL, like the server would.
function fixtureGateway(slug: "agile" | "basic", opts: { refuseProcessApi?: boolean } = {}) {
  const p = projectFixture(slug);
  return makeGateway((url) => {
    const path = decodeURIComponent(url.pathname);
    if (path.includes("/_apis/work/processes/")) {
      return opts.refuseProcessApi
        ? { status: 403, body: { message: "Access denied" } }
        : { body: loadFixture(`${slug}/process-workitemtypes.json`) };
    }
    if (path.endsWith("/workitemtypecategories"))
      return { body: loadFixture(`${slug}/workitemtypecategories.json`) };
    const states = /workitemtypes\/(.+)\/states$/.exec(path);
    if (states)
      return {
        body: loadFixture(
          `${slug}/type-states/${states[1]!.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`,
        ),
      };
    const team = p.teams.find((t) => path.includes(`/${t.name}/_apis/work/backlogconfiguration`));
    if (team) {
      const a = loadFixture<{ $status?: number; $body?: unknown }>(
        `${slug}/teams/${team.slug}/backlogconfiguration.json`,
      );
      return a.$status ? { status: a.$status, body: a.$body } : { body: a };
    }
    throw new Error(`unexpected ${path}`);
  });
}

describe("process store (002/FR-011, SC-003)", () => {
  it("cold: 3 requests for one team; warm: 0", async () => {
    const p = projectFixture("agile");
    const { gateway, calls } = fixtureGateway("agile");
    const store = new ProcessStore(gateway);
    const ref = { org: "example-org", project: p.name, templateTypeId: p.templateTypeId };
    const team = await store.teamBacklog(ref, "Team C", undefined);
    expect(team?.levels.length).toBe(4);
    expect(calls).toHaveLength(3);
    await store.teamBacklog(ref, "Team C", undefined);
    await store.processModel(ref);
    expect(calls).toHaveLength(3);
    expect(
      gateway.log
        .all()
        .filter((r) => !r.fromCache)
        .every((r) => r.feature === "process model"),
    ).toBe(true);
    store.clear();
    await store.processModel(ref);
    expect(calls).toHaveLength(5);
  });

  it("a team with no area has no backlog model, without an error (API-TEAM-17)", async () => {
    const p = projectFixture("basic");
    const store = new ProcessStore(fixtureGateway("basic").gateway);
    await expect(
      store.teamBacklog(
        { org: "o", project: p.name, templateTypeId: p.templateTypeId },
        "Gap Team",
        undefined,
      ),
    ).resolves.toBeUndefined();
  });

  it("falls back to the project API when the process API is refused (T007)", async () => {
    const p = projectFixture("agile");
    const store = new ProcessStore(fixtureGateway("agile", { refuseProcessApi: true }).gateway);
    const model = await store.processModel({
      org: "o",
      project: p.name,
      templateTypeId: p.templateTypeId,
    });
    expect(model.types.length).toBeGreaterThan(3);
    expect(model.types.every((t) => t.states.length > 0)).toBe(true);
  });
});
