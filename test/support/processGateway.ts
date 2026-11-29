import { makeGateway } from "./fakeGateway";
import { loadFixture, projectFixture } from "../fixtures";

// Answers the recorded fixtures by URL, like the server would.
export function fixtureGateway(slug: "agile" | "basic", opts: { refuseProcessApi?: boolean } = {}) {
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
    const team = p.teams.find(
      (t) =>
        path.includes(`/${t.name}/_apis/work/backlogconfiguration`) ||
        path.includes(`/${t.id}/_apis/work/backlogconfiguration`),
    );
    if (team) {
      const a = loadFixture<{ $status?: number; $body?: unknown }>(
        `${slug}/teams/${team.slug}/backlogconfiguration.json`,
      );
      return a.$status ? { status: a.$status, body: a.$body } : { body: a };
    }
    throw new Error(`unexpected ${path}`);
  });
}
