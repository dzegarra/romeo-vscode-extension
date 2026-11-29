import { describe, expect, it, vi } from "vitest";
import type { TeamMemberAnswer } from "../core/answers";
import { currentFeature } from "../azdo/feature";
import type { Person, TeamChoice } from "../core/team/people";
import { MEMBERS_IN_FLIGHT, TeamPeopleStore, type TeamPeopleDeps } from "./teamPeopleStore";

const alpha: TeamChoice = { id: "t1", name: "Alpha", projectId: "p1" };
const beta: TeamChoice = { id: "t2", name: "Beta", projectId: "p1" };
const ann: Person = { id: "A", name: "Ann", uniqueName: "ann@x.test" };
const member = (id: string): TeamMemberAnswer => ({
  identity: { id, displayName: `N ${id}` },
});

function make(
  over: Partial<TeamPeopleDeps> = {},
  initial: { people?: unknown; teams?: unknown } = {},
) {
  let raw = { people: initial.people ?? [], teams: initial.teams ?? [] };
  const writes: { people?: Person[]; teams?: TeamChoice[] }[] = [];
  const mem = new Map<string, unknown>();
  let clock = 0;
  const features: string[] = [];
  const readMembers = vi.fn(async (_o: string, _p: string, team: string) => {
    features.push(currentFeature());
    return [member(`${team}-1`)];
  });
  const store = new TeamPeopleStore({
    settings: {
      read: () => raw,
      write: (c) => {
        writes.push(c);
        raw = { people: c.people ?? raw.people, teams: c.teams ?? raw.teams };
      },
    },
    storage: {
      get: <T>(k: string) => mem.get(k) as T | undefined,
      update: (k, v) => void mem.set(k, v),
    },
    org: () => "o",
    readMembers,
    now: () => clock,
    ...over,
  });
  return {
    store,
    writes,
    readMembers,
    features,
    setRaw: (r: { people?: unknown; teams?: unknown }) =>
      (raw = { people: r.people ?? [], teams: r.teams ?? [] }),
    tick: (ms: number) => (clock += ms),
  };
}

describe("settings and scope (FR-001, FR-002)", () => {
  it("starts from the valid entries of the settings", () => {
    const { store } = make(
      {},
      {
        people: [ann, { id: "", name: "x" }, ann],
        teams: [alpha, { name: "y" }],
      },
    );
    expect(store.people()).toEqual([ann]);
    expect(store.teams()).toEqual([alpha]);
  });

  it("writes a choice at once and tells the views", async () => {
    const { store, writes } = make();
    const seen = vi.fn();
    store.onDidChange(seen);
    await store.togglePerson(ann);
    await store.toggleTeam(alpha);
    expect(writes).toEqual([{ people: [ann] }, { teams: [alpha] }]);
    expect(store.people()).toEqual([ann]);
    expect(seen).toHaveBeenCalledTimes(2);
    await store.togglePerson(ann);
    expect(store.people()).toEqual([]);
  });

  it("never writes a personKey into the settings (016)", async () => {
    const { store, writes } = make();
    await store.togglePerson({ ...ann, personKey: "aad.one" });
    expect(JSON.stringify(writes)).not.toContain("personKey");
    expect(JSON.stringify(writes)).not.toContain("aad.one");
    expect(store.people()[0]).not.toHaveProperty("personKey");
  });

  it("stores a ticked team as the team, never as its members", async () => {
    const { store, writes } = make();
    await store.toggleTeam(alpha);
    await store.loadMembers([alpha]);
    expect(JSON.stringify(writes)).not.toContain("t1-1");
  });

  it("clears the people and the teams", async () => {
    const { store, writes } = make({}, { people: [ann], teams: [alpha] });
    await store.clearPeople();
    expect(writes).toEqual([{ people: [], teams: [] }]);
    expect(store.people()).toEqual([]);
    expect(store.teams()).toEqual([]);
  });

  it("follows a hand edit, and says nothing when nothing changed", () => {
    const { store, setRaw } = make({}, { people: [ann] });
    const seen = vi.fn();
    store.onDidChange(seen);
    store.settingsChanged();
    expect(seen).not.toHaveBeenCalled();
    setRaw({ people: [], teams: [beta] });
    store.settingsChanged();
    expect(store.teams()).toEqual([beta]);
    expect(store.people()).toEqual([]);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("keeps the scope, Mine by default", async () => {
    const { store } = make();
    expect(store.scope()).toBe("mine");
    await store.setScope("team");
    expect(store.scope()).toBe("team");
  });
});

describe("own writes (015 US1)", () => {
  /** Settings as VS Code keeps them: one write per setting, a config event after each. */
  function live(initial: { people: unknown; teams: unknown }, failOn?: "teams") {
    const raw = { ...initial };
    const holder: { store?: TeamPeopleStore } = {};
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const store = new TeamPeopleStore({
      settings: {
        read: () => ({ ...raw }),
        write: async (c) => {
          if (c.people) {
            await tick();
            raw.people = c.people;
            holder.store?.settingsChanged();
          }
          if (c.teams) {
            await tick();
            if (failOn === "teams") throw new Error("write refused");
            raw.teams = c.teams;
            holder.store?.settingsChanged();
          }
        },
      },
      storage: { get: () => undefined, update: () => undefined },
      org: () => "o",
      readMembers: async () => [],
    });
    holder.store = store;
    return { store, raw };
  }

  it("clearing the people and the teams keeps both cleared: the event of the first write does not bring the teams back", async () => {
    const { store, raw } = live({ people: [ann], teams: [alpha] });
    await store.clearPeople();
    expect(store.people()).toEqual([]);
    expect(store.teams()).toEqual([]);
    expect(raw).toEqual({ people: [], teams: [] });
  });

  it("quick consecutive toggles all stay", async () => {
    const { store, raw } = live({ people: [], teams: [] });
    const bob: Person = { id: "B", name: "Bob" };
    const seen: number[] = [];
    store.onDidChange(() => seen.push(store.people().length));
    await Promise.all([store.togglePerson(ann), store.togglePerson(bob), store.toggleTeam(alpha)]);
    expect(store.people()).toEqual([ann, bob]);
    expect(store.teams()).toEqual([alpha]);
    expect(raw).toEqual({ people: [ann, bob], teams: [alpha] });
    expect(seen.every((n) => n <= 2)).toBe(true);
    // The same person toggled twice quickly: off, then on at the end; memory and settings agree.
    await Promise.all([store.togglePerson(ann), store.togglePerson(ann)]);
    expect(store.people()).toEqual([bob, ann]);
    expect(raw.people).toEqual([bob, ann]);
  });

  it("still follows a hand edit once its own writes have ended", async () => {
    const { store, raw } = live({ people: [], teams: [] });
    await store.togglePerson(ann);
    raw.people = [];
    store.settingsChanged();
    expect(store.people()).toEqual([]);
  });

  it("goes back to what the settings hold when a write fails, and tells the views", async () => {
    const { store, raw } = live({ people: [ann], teams: [alpha] }, "teams");
    const seen = vi.fn();
    store.onDidChange(seen);
    await store.clearPeople(); // people written, teams refused
    expect(raw).toEqual({ people: [], teams: [alpha] });
    expect(store.people()).toEqual([]);
    expect(store.teams()).toEqual([alpha]);
    expect(seen).toHaveBeenCalledTimes(2); // the choice, then the way back
    // The next hand edit is followed again.
    raw.teams = [];
    store.settingsChanged();
    expect(store.teams()).toEqual([]);
  });
});

describe("clear() while a read is in flight", () => {
  it("drops the answer of a read started before: no state, no event", async () => {
    let release: (m: TeamMemberAnswer[]) => void = () => undefined;
    const { store } = make({
      readMembers: () => new Promise<TeamMemberAnswer[]>((r) => (release = r)),
    });
    const seen = vi.fn();
    const done = store.loadMembers([alpha]);
    store.onDidChange(seen);
    store.clear(); // another organization, or Refresh
    release([member("old")]);
    await done;
    expect(store.members().size).toBe(0);
    expect(store.membersState("t1")).toBeUndefined();
    expect(seen).not.toHaveBeenCalled();
  });
});

describe("members of the teams (FR-003)", () => {
  it("reads each team once and keeps it one hour", async () => {
    const { store, readMembers, tick, features } = make();
    await store.loadMembers([alpha, beta]);
    await store.loadMembers([alpha, beta]);
    expect(readMembers).toHaveBeenCalledTimes(2);
    expect(features).toEqual(["teamView", "teamView"]);
    expect([...store.members().keys()].sort()).toEqual(["t1", "t2"]);
    tick(59 * 60_000);
    store.clear();
    await store.loadMembers([alpha]);
    expect(readMembers).toHaveBeenCalledTimes(3);
  });

  it("reads again after an hour", async () => {
    const { store, readMembers, tick } = make();
    await store.loadMembers([alpha]);
    tick(61 * 60_000);
    // The state says ready, the cache has expired: a new load reads again.
    await store.loadMembers([alpha]);
    expect(readMembers).toHaveBeenCalledTimes(2);
  });

  it("says when a ready team's members are past their hour, until they are read again", async () => {
    const { store, tick } = make();
    expect(store.membersDue("t1")).toBe(false);
    await store.loadMembers([alpha]);
    expect(store.membersDue("t1")).toBe(false);
    tick(61 * 60_000);
    expect(store.membersDue("t1")).toBe(true);
    await store.loadMembers([alpha]);
    expect(store.membersDue("t1")).toBe(false);
  });

  it("has at most 6 reads in flight", async () => {
    let now = 0;
    let peak = 0;
    const releases: (() => void)[] = [];
    const { store } = make({
      readMembers: () => {
        now++;
        peak = Math.max(peak, now);
        return new Promise((resolve) =>
          releases.push(() => {
            now--;
            resolve([]);
          }),
        );
      },
    });
    const teams = Array.from({ length: 10 }, (_, i) => ({
      id: `t${i}`,
      name: `T${i}`,
      projectId: "p",
    }));
    const done = store.loadMembers(teams);
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(releases.length).toBe(MEMBERS_IN_FLIGHT);
    while (releases.length > 0) {
      releases.shift()!();
      await new Promise((r) => setTimeout(r, 0));
    }
    await done;
    expect(peak).toBe(MEMBERS_IN_FLIGHT);
  });

  it("offers no members of an unreadable team, silently, and keeps the chosen people", async () => {
    const readMembers = vi.fn(async (_o: string, _p: string, t: string) => {
      if (t === "t1") throw new Error("403");
      return [member("x")];
    });
    const { store } = make({ readMembers }, { people: [ann] });
    await store.loadMembers([alpha, beta]);
    expect(store.membersState("t1")).toEqual({ state: "failed" });
    expect(store.members().has("t1")).toBe(false);
    expect(store.members().has("t2")).toBe(true);
    expect(store.people()).toEqual([ann]);
    await store.loadMembers([alpha]);
    expect(readMembers).toHaveBeenCalledTimes(2); // a failure waits for Retry
    await store.loadMembers([alpha], true);
    expect(readMembers).toHaveBeenCalledTimes(3);
  });

  it("reads nothing when signed out or for a team without a project", async () => {
    const out = make({ org: () => undefined });
    await out.store.loadMembers([alpha]);
    expect(out.readMembers).not.toHaveBeenCalled();
    const { store, readMembers } = make();
    await store.loadMembers([{ id: "t", name: "T", projectId: "" }]);
    expect(readMembers).not.toHaveBeenCalled();
  });
});
