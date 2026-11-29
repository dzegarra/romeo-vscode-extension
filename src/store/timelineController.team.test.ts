import { describe, expect, it, vi } from "vitest";
import { listOf } from "../../test/support/myWorkFixtures";
import { processModelOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import { currentFeature } from "../azdo/feature";
import type { TeamMemberAnswer } from "../core/answers";
import { branchFacts } from "../core/sidebar/testing/facts";
import type { Person, TeamChoice } from "../core/team/people";
import { DEFAULT_VIEW } from "../core/timeline/types";
import { TeamPeopleStore } from "./teamPeopleStore";
import { TimelineController, type TimelineControllerDeps } from "./timelineController";

// Whole team in the timeline's controller (015 US1): the scope, the picker and when the members
// are read (SC-003: never in Mine, never while the tab is hidden).

const flush = () => new Promise((r) => setTimeout(r, 0));
const web: TeamChoice = { id: "t1", name: "Web team", projectId: "p1" };
const api: TeamChoice = { id: "t2", name: "API team", projectId: "p1" };
const iris: Person = { id: "i", name: "Iris", uniqueName: "iris@x.test" };
const member = (id: string, name: string): TeamMemberAnswer => ({
  identity: { id, displayName: name, uniqueName: `${name.toLowerCase()}@x.test` },
});
const MEMBERS: Record<string, TeamMemberAnswer[]> = {
  t1: [member("me", "You"), member("a", "Ana"), member("b", "Bo")],
  t2: [member("c", "Cy")],
};

function setup(
  over: Partial<TimelineControllerDeps> = {},
  initial: { people?: Person[]; teams?: TeamChoice[]; scope?: "mine" | "team" } = {},
) {
  let raw: { people: unknown; teams: unknown } = {
    people: initial.people ?? [],
    teams: initial.teams ?? [],
  };
  const mem = new Map<string, unknown>(
    initial.scope ? [["romeo-azdo.team.scope", initial.scope]] : [],
  );
  const features: string[] = [];
  const readMembers = vi.fn(async (_o: string, _p: string, team: string) => {
    features.push(currentFeature());
    const answer = MEMBERS[team];
    if (!answer) throw new Error("403");
    return answer;
  });
  const people = new TeamPeopleStore({
    settings: {
      read: () => raw,
      write: (c) => {
        raw = { people: c.people ?? raw.people, teams: c.teams ?? raw.teams };
      },
    },
    storage: {
      get: <T>(k: string) => mem.get(k) as T | undefined,
      update: (k, v) => void mem.set(k, v),
    },
    org: () => "o",
    readMembers,
  });
  const team = teamOf("agile");
  const process = processModelOf("agile");
  const list = listOf("agile");
  const store = {
    choices: vi.fn(async () =>
      team.sprints.map((s) => ({
        id: s.id,
        name: s.name,
        team: team.name,
        current: s.id === team.current!.id,
        chosen: s.id === team.current!.id,
      })),
    ),
    chooseIterations: vi.fn(async () => undefined),
    request: vi.fn(),
    history: vi.fn(() => undefined),
    refresh: vi.fn(),
    onDidChange: vi.fn(),
    requestPrs: vi.fn(),
    prHistory: vi.fn(() => undefined),
    requestCommits: vi.fn(),
    commits: vi.fn(() => undefined),
  };
  const update = vi.fn();
  const state = { visible: true, connected: true };
  const offeredTeams = vi.fn(async () => [api, web]);
  const controller = new TimelineController({
    store,
    update,
    current: () => ({ list, process, meId: "me", project: "Proj", item: () => undefined }),
    teams: async () => [team],
    otherIterations: async () => ({ list: { groups: [] }, items: new Map() }),
    facts: () => ({ branches: branchFacts() }),
    settings: () => ({ ...DEFAULT_VIEW }),
    storage: { get: () => undefined, update: () => undefined },
    openItem: () => undefined,
    people,
    offeredTeams,
    user: () => ({ id: "me", uniqueName: "you@x.test" }),
    visible: () => state.visible,
    connected: () => state.connected,
    ...over,
  });
  return { controller, people, readMembers, features, update, state, offeredTeams, store };
}

describe("TimelineController scope and picker (015 US1)", () => {
  it("carries the scope, Mine by default, and the picker in the model", async () => {
    const { controller } = setup({}, { people: [iris] });
    await flush();
    const m = controller.model();
    expect(m.scope).toBe("mine");
    expect(m.people.count).toBe(1);
    expect(m.people.people.map((p) => p.name)).toEqual(["Iris"]);
    expect(m.scopeDisabled).toBeUndefined();
  });

  it("setScope saves the choice and redraws; the toggle is disabled while not connected", async () => {
    const { controller, update, state } = setup();
    await controller.handle({ type: "setScope", scope: "team" });
    expect(controller.model().scope).toBe("team");
    expect(update).toHaveBeenCalled();
    state.connected = false;
    await controller.handle({ type: "setScope", scope: "mine" });
    expect(controller.model().scope).toBe("team");
    expect(controller.model().scopeDisabled).toBe(true);
  });

  it("togglePerson, toggleTeam and clearPeople save at once", async () => {
    const { controller, people } = setup({}, { scope: "team" });
    await controller.handle({ type: "togglePerson", person: iris });
    await controller.handle({ type: "toggleTeam", team: web });
    expect(people.people()).toEqual([iris]);
    expect(people.teams()).toEqual([web]);
    await controller.handle({ type: "clearPeople" });
    expect(people.people()).toEqual([]);
    expect(people.teams()).toEqual([]);
  });

  it("reads no member in Mine, whatever the picker or the settings say (SC-003)", async () => {
    const { controller, readMembers, offeredTeams } = setup({}, { teams: [web] });
    controller.model();
    await flush();
    await controller.handle({ type: "openPeople" });
    await controller.handle({ type: "retryTeam" });
    controller.visibilityChanged();
    await flush();
    expect(readMembers).not.toHaveBeenCalled();
    expect(offeredTeams).not.toHaveBeenCalled();
  });

  it("reads no member while the tab is hidden, and the ticked teams' members when it is shown", async () => {
    const { controller, readMembers, state, features } = setup({}, { teams: [web], scope: "team" });
    state.visible = false;
    controller.model();
    controller.visibilityChanged();
    await flush();
    expect(readMembers).not.toHaveBeenCalled();
    state.visible = true;
    controller.visibilityChanged();
    await flush();
    expect(readMembers).toHaveBeenCalledTimes(1);
    expect(features).toEqual(["teamView"]);
    // The people of the ticked team are shown, locked, and the user is not listed.
    const m = controller.model();
    expect(m.people.count).toBe(2);
    expect(m.people.people.map((p) => [p.name, p.via])).toEqual([
      ["Ana", "Web team"],
      ["Bo", "Web team"],
    ]);
  });

  it("a draw reads the ticked teams' members once, not at every draw", async () => {
    const { controller, readMembers } = setup({}, { teams: [web, api], scope: "team" });
    controller.model();
    await flush();
    controller.model();
    controller.model();
    await flush();
    expect(readMembers).toHaveBeenCalledTimes(2);
  });

  it("opening the picker reads the offered teams' members, once an hour", async () => {
    const { controller, readMembers, offeredTeams } = setup({}, { scope: "team" });
    await controller.handle({ type: "openPeople" });
    expect(offeredTeams).toHaveBeenCalledTimes(1);
    expect(readMembers).toHaveBeenCalledTimes(2);
    const m = controller.model();
    expect(m.people.teams.map((t) => [t.name, t.state, t.members])).toEqual([
      ["API team", "ready", 1],
      ["Web team", "ready", 2 + 1],
    ]);
    expect(m.people.people.map((p) => p.name)).toEqual(["Ana", "Bo", "Cy"]);
    expect(m.people.state).toBeUndefined();
    await controller.handle({ type: "openPeople" });
    expect(readMembers).toHaveBeenCalledTimes(2);
  });

  it("says the teams could not be read, and Retry reads again only what failed", async () => {
    const odd: TeamChoice = { id: "t9", name: "Odd", projectId: "p1" };
    const { controller, readMembers } = setup(
      { offeredTeams: async () => [web, odd] },
      { scope: "team" },
    );
    await controller.handle({ type: "openPeople" });
    expect(readMembers).toHaveBeenCalledTimes(2);
    const m = controller.model();
    expect(m.people.teams.map((t) => [t.name, t.state])).toEqual([
      ["Odd", "failed"],
      ["Web team", "ready"],
    ]);
    expect(m.people.state).toBeUndefined();
    await controller.handle({ type: "retryTeam" });
    expect(readMembers).toHaveBeenCalledTimes(3);
    expect(readMembers).toHaveBeenLastCalledWith("o", "p1", "t9");
  });

  it("the picker fails when the offered teams cannot be read, and Retry asks them again", async () => {
    let fail = true;
    const { controller } = setup(
      {
        offeredTeams: async () => {
          if (fail) throw new Error("offline");
          return [web];
        },
      },
      { people: [iris], scope: "team" },
    );
    await controller.handle({ type: "openPeople" });
    const m = controller.model();
    expect(m.people.state).toBe("failed");
    expect(m.people.people.map((p) => p.name)).toEqual(["Iris"]);
    fail = false;
    await controller.handle({ type: "retryTeam" });
    const again = controller.model().people;
    expect(again.state).toBeUndefined();
    expect(again.teams.map((t) => t.name)).toEqual(["Web team"]);
  });

  it("Refresh forgets the members; Whole team reads them again when drawn", async () => {
    const { controller, readMembers } = setup({}, { teams: [web], scope: "team" });
    controller.model();
    await flush();
    expect(readMembers).toHaveBeenCalledTimes(1);
    await controller.handle({ type: "refresh" });
    await flush();
    controller.model();
    await flush();
    expect(readMembers).toHaveBeenCalledTimes(2);
  });

  it("a team of the setting without a project reads nothing and can be unticked", async () => {
    const noProject: TeamChoice = { id: "t5", name: "Old", projectId: "" };
    const { controller, readMembers, people } = setup({}, { teams: [noProject], scope: "team" });
    controller.model();
    await flush();
    expect(readMembers).not.toHaveBeenCalled();
    await controller.handle({ type: "toggleTeam", team: noProject });
    expect(people.teams()).toEqual([]);
  });

  it("without the people store the model stays Mine with nobody", async () => {
    const { controller } = setup({ people: undefined });
    await flush();
    const m = controller.model();
    expect(m.scope).toBe("mine");
    expect(m.people).toEqual({ count: 0, teams: [], people: [] });
  });
});

describe("Refresh and organization change (015 US1)", () => {
  it("drops an offered-teams answer that arrives after a Refresh", async () => {
    const releases: ((t: TeamChoice[]) => void)[] = [];
    const { controller, state } = setup(
      { offeredTeams: () => new Promise<TeamChoice[]>((r) => releases.push(r)) },
      { scope: "team" },
    );
    const opening = controller.handle({ type: "openPeople" });
    state.connected = false; // the old organization is gone: nothing is asked again
    controller.refreshPeople();
    releases[0]?.([web]); // the answer of the old organization
    await opening;
    expect(controller.model().people.teams).toEqual([]);
  });

  it("an organization change forgets the offered teams, so Retry never asks the old ones", async () => {
    const { controller, readMembers, state } = setup({}, { scope: "team" });
    await controller.handle({ type: "openPeople" });
    expect(readMembers).toHaveBeenCalledTimes(2);
    state.connected = false; // signed out of the old organization
    controller.refreshPeople();
    expect(controller.model().people.teams).toEqual([]);
    state.connected = true;
    await controller.handle({ type: "retryTeam" });
    expect(readMembers).toHaveBeenCalledTimes(2);
  });

  it("Refresh with teams offered before reads them and their members again, shown and connected", async () => {
    const { controller, readMembers, offeredTeams } = setup({}, { scope: "team" });
    await controller.handle({ type: "openPeople" });
    await controller.handle({ type: "refresh" });
    await flush();
    expect(offeredTeams).toHaveBeenCalledTimes(2);
    expect(readMembers).toHaveBeenCalledTimes(4);
    expect(controller.model().people.state).toBeUndefined();
  });

  it("Refresh reads nothing in Mine, hidden or never offered; romeo-azdo.refresh is the same method", async () => {
    const mine = setup();
    await mine.controller.handle({ type: "refresh" });
    mine.controller.refreshPeople();
    expect(mine.offeredTeams).not.toHaveBeenCalled();
    const hidden = setup({}, { scope: "team" });
    await hidden.controller.handle({ type: "openPeople" });
    hidden.state.visible = false;
    hidden.controller.refreshPeople();
    await flush();
    expect(hidden.offeredTeams).toHaveBeenCalledTimes(1);
    const never = setup({}, { scope: "team" });
    never.controller.refreshPeople();
    await flush();
    expect(never.offeredTeams).not.toHaveBeenCalled();
  });
});
