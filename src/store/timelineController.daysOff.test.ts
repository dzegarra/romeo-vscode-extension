import { describe, expect, it, vi } from "vitest";
import { listOf } from "../../test/support/myWorkFixtures";
import { processModelOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import { currentFeature } from "../azdo/feature";
import { branchFacts } from "../core/sidebar/testing/facts";
import type { TeamChoice } from "../core/team/people";
import { DEFAULT_VIEW } from "../core/timeline/types";
import { DaysOffStore } from "./daysOffStore";
import { TeamPeopleStore } from "./teamPeopleStore";
import { TimelineController } from "./timelineController";

// The days off in the timeline's controller (015 US4): which teams are read, as which feature,
// and only while the timeline is shown (SC-003, constitution IV).

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const ticked: TeamChoice = { id: "tick", name: "Ticked team", projectId: "p2" };

function setup(scope: "mine" | "team" = "mine", teams: TeamChoice[] = [], pastChosen = false) {
  const agile = teamOf("agile");
  const past = { id: "past-1", name: "Past 1", start: "2020-01-06", finish: "2020-01-17" };
  if (pastChosen) agile.sprints = [past as (typeof agile.sprints)[number], ...agile.sprints];
  const sprint = agile.current!;
  const day = (n: number): string =>
    new Date(Date.parse(`${sprint.start}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const log: { call: string; feature: string }[] = [];
  const note = (call: string): void => void log.push({ call, feature: currentFeature() });
  const mem = new Map<string, unknown>([["romeo-azdo.team.scope", scope]]);
  const members = vi.fn(async () => {
    note("members");
    return [];
  });
  const people = new TeamPeopleStore({
    settings: { read: () => ({ people: [], teams }), write: () => undefined },
    storage: {
      get: <T>(k: string) => mem.get(k) as T | undefined,
      update: (k, v) => void mem.set(k, v),
    },
    org: () => "o",
    readMembers: members,
  });
  const daysOff = new DaysOffStore({
    org: () => "o",
    capacity: async (_o, _p, team) => {
      note(`capacity ${team}`);
      return {
        teamMembers: [
          {
            teamMember: { id: "me", displayName: "Me", uniqueName: "me@x.test" },
            daysOff: [{ start: `${day(1)}T00:00:00Z`, end: `${day(1)}T00:00:00Z` }],
          },
        ],
      };
    },
    teamDaysOff: async (_o, _p, team) => {
      note(`teamdaysoff ${team}`);
      return { daysOff: [] };
    },
  });
  const state = { visible: true, connected: true };
  const update = vi.fn();
  const list = listOf("agile");
  const process = processModelOf("agile");
  const store = {
    choices: vi.fn(async () =>
      agile.sprints.map((s) => ({
        id: s.id,
        name: s.name,
        team: agile.name,
        current: s.id === sprint.id,
        chosen: s.id === sprint.id || (pastChosen && s.id === past.id),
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
  const controller = new TimelineController({
    store,
    update,
    current: () => ({ list, process, meId: "me", project: "Proj", item: () => undefined }),
    teams: async () => [agile],
    otherIterations: async () => ({ list: { groups: [] }, items: new Map() }),
    facts: () => ({ branches: branchFacts() }),
    settings: () => ({ ...DEFAULT_VIEW }),
    storage: { get: () => undefined, update: () => undefined },
    openItem: () => undefined,
    people,
    daysOff,
    workBase: () => ({
      org: "o",
      project: "Proj",
      projectId: "p1",
      user: { id: "me", uniqueName: "me@x.test" },
      userRevision: 1,
      process,
      backlogs: new Map(),
    }),
    user: () => ({ id: "me", uniqueName: "me@x.test" }),
    visible: () => state.visible,
    connected: () => state.connected,
  });
  return { controller, log, state, daysOff, update, members, day, agile };
}

describe("the days off in the controller (015 US4)", () => {
  it("Mine reads the sidebar's teams once, as sprintTimeline, and draws the user's days off", async () => {
    const r = setup("mine", [ticked]);
    r.controller.model();
    await flush();
    for (let i = 0; i < 4; i++) r.controller.model();
    await flush();
    expect(r.log.map((l) => l.call).sort()).toEqual([
      `capacity ${r.agile.id}`,
      `teamdaysoff ${r.agile.id}`,
    ]);
    expect(new Set(r.log.map((l) => l.feature))).toEqual(new Set(["sprintTimeline"]));
    const m = r.controller.model();
    expect(m.daysOff.byPerson.me).toHaveLength(1);
    expect(m.axis!.days.find((d) => d.date === r.day(1))!.off).toEqual([
      { name: "You", you: true },
    ]);
    // Never a members read in Mine (SC-003).
    expect(r.members).not.toHaveBeenCalled();
  });

  it("Whole team reads the same teams as sprintTimeline, nothing for a ticked team, and switching scope reads nothing again", async () => {
    const r = setup("mine", [ticked]);
    r.controller.model();
    await flush();
    r.controller.model();
    await flush();
    expect(r.log).toHaveLength(2);
    for (const scope of ["team", "mine", "team"] as const) {
      await r.controller.handle({ type: "setScope", scope });
      r.controller.model();
      await flush();
      r.controller.model();
      await flush();
    }
    // The ticked team's members are read as before (teamView); its days off are not.
    const days = r.log.filter((l) => l.call !== "members");
    expect(days.map((l) => l.call).sort()).toEqual([
      `capacity ${r.agile.id}`,
      `teamdaysoff ${r.agile.id}`,
    ]);
    expect(new Set(days.map((l) => l.feature))).toEqual(new Set(["sprintTimeline"]));
  });

  it("asks nothing while the tab is hidden or not connected", async () => {
    const r = setup("mine");
    r.state.visible = false;
    r.controller.model();
    await flush();
    r.state.visible = true;
    r.state.connected = false;
    r.controller.model();
    await flush();
    expect(r.log).toEqual([]);
  });

  it("Refresh reads them again, once", async () => {
    const r = setup("mine");
    r.controller.model();
    await flush();
    r.controller.model();
    await flush();
    expect(r.log).toHaveLength(2);
    await r.controller.handle({ type: "refresh" });
    r.controller.model();
    r.controller.model();
    await flush();
    expect(r.log).toHaveLength(4);
  });

  it("redraws when the days off arrive", async () => {
    const r = setup("mine");
    const fired = vi.fn();
    r.daysOff.onDidChange(fired);
    r.controller.model();
    await flush();
    r.controller.model();
    await flush();
    expect(fired).toHaveBeenCalled();
  });

  it("a chosen past sprint is read once, 2 reads per team (FR-022, SC-004); none on redraw", async () => {
    const r = setup("mine", [], true);
    for (let i = 0; i < 3; i++) {
      r.controller.model();
      await flush();
    }
    r.controller.model();
    await flush();
    expect(r.log.map((l) => l.call).sort()).toEqual([
      `capacity ${r.agile.id}`,
      `capacity ${r.agile.id}`,
      `teamdaysoff ${r.agile.id}`,
      `teamdaysoff ${r.agile.id}`,
    ]);
  });
});
