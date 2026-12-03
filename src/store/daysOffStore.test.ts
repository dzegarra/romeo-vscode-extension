import { describe, expect, it, vi } from "vitest";
import { AzdoError } from "../azdo/errors";
import { currentFeature } from "../azdo/feature";
import type { CapacityAnswer } from "../core/answers";
import { daysOffOf, type DayRange } from "../core/team/daysOff";
import {
  DAYS_OFF_IN_FLIGHT,
  DaysOffStore,
  type DaysOffDeps,
  type DaysOffTarget,
} from "./daysOffStore";

const HOUR = 3_600_000;
const day = (d: string): DayRange => ({ start: `${d}T00:00:00Z`, end: `${d}T00:00:00Z` });
const ANA = { id: "ana-id", uniqueName: "ana@x.test" };
const sprint = { id: "s1", start: "2026-11-23", finish: "2026-12-04" };
const alpha: DaysOffTarget = { id: "a", name: "Alpha", projectId: "p", sprint };
const beta: DaysOffTarget = { id: "b", name: "Beta", projectId: "p", sprint };
const capacity = (off: DayRange[]): CapacityAnswer => ({
  teamMembers: [
    { teamMember: { id: ANA.id, displayName: "Ana", uniqueName: ANA.uniqueName }, daysOff: off },
  ],
});

function make(over: Partial<DaysOffDeps> = {}) {
  let clock = 0;
  const log: { call: string; feature: string }[] = [];
  const note = (call: string): void => void log.push({ call, feature: currentFeature() });
  const deps: DaysOffDeps = {
    org: () => "o",
    capacity: vi.fn(async (_o, _p, team, sprintId) => {
      note(`capacity ${team} ${sprintId}`);
      return capacity([day("2026-11-25")]);
    }),
    teamDaysOff: vi.fn(async (_o, _p, team, sprintId) => {
      note(`teamdaysoff ${team} ${sprintId}`);
      return { daysOff: [day("2026-12-03")] };
    }),
    now: () => clock,
    ...over,
  };
  const store = new DaysOffStore(deps);
  const fired = vi.fn();
  store.onDidChange(fired);
  return { store, deps, log, fired, tick: (ms: number) => (clock += ms) };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

describe("DaysOffStore (015 US4, FR-011)", () => {
  it("reads one Capacity and one team days off per team, and gives the days off of both", async () => {
    const r = make();
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    expect(r.deps.capacity).toHaveBeenCalledTimes(1);
    expect(r.deps.teamDaysOff).toHaveBeenCalledTimes(1);
    const d = r.store.daysOff([alpha]);
    expect(daysOffOf(d, ANA)).toEqual(["2026-11-25"]);
    expect(d.axisDaysOff).toEqual(["2026-12-03"]);
    expect(r.fired).toHaveBeenCalledTimes(1);
  });

  it("keeps the answers one hour: asking again reads nothing; after the hour, once", async () => {
    const r = make();
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    for (let i = 0; i < 5; i++) r.store.request([alpha], "sprintTimeline", "o/p");
    r.tick(HOUR - 1);
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    expect(r.log).toHaveLength(2);
    r.tick(2);
    r.store.request([alpha], "sprintTimeline", "o/p");
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    expect(r.log).toHaveLength(4);
  });

  it("a request while the read is on its way asks nothing more", async () => {
    const r = make();
    r.store.request([alpha], "sprintTimeline", "o/p");
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    expect(r.log).toHaveLength(2);
  });

  it("logs the reads under the feature that asked, and a second feature finds them held", async () => {
    const r = make();
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    expect(r.log.map((l) => l.feature)).toEqual(["sprintTimeline", "sprintTimeline"]);
    r.store.request([alpha, beta], "teamView", "o/p");
    await settle();
    expect(r.log.slice(2).map((l) => [l.call, l.feature])).toEqual([
      ["capacity b s1", "teamView"],
      ["teamdaysoff b s1", "teamView"],
    ]);
  });

  it("a day is an axis day off only when every team asked has answered and has it", async () => {
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    const r = make({
      teamDaysOff: vi.fn(async (_o, _p, team) => {
        if (team === "b") await gate;
        return { daysOff: [day("2026-12-03")] };
      }),
    });
    r.store.request([alpha, beta], "sprintTimeline", "o/p");
    await settle();
    // Alpha answered, Beta is loading: alone, Alpha's day would look shared by "every team".
    expect(r.store.daysOff([alpha, beta]).axisDaysOff).toEqual([]);
    release();
    await settle();
    expect(r.store.daysOff([alpha, beta]).axisDaysOff).toEqual(["2026-12-03"]);
  });

  it("an unreadable Capacity gives nothing from that team, silently, even when its team days off came", async () => {
    const r = make({
      capacity: vi.fn(async () => {
        throw new AzdoError("http", "boom", 500);
      }),
    });
    r.store.request([alpha, beta], "sprintTimeline", "o/p");
    await settle();
    const d = r.store.daysOff([alpha, beta]);
    expect(d.byPerson.size).toBe(0);
    expect(d.axisDaysOff).toEqual([]);
  });

  it("a 404 is no days off (API-TEAM-18): the team still counts as read", async () => {
    const notFound = () => {
      throw new AzdoError("http", "VS1530019", 404);
    };
    const r = make({
      teamDaysOff: vi.fn(async () => notFound()),
      capacity: vi.fn(async () => notFound()),
    });
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    expect(r.store.daysOff([alpha]).axisDaysOff).toEqual([]);
    // Two teams, one with 404 "no days off": the team day off of the other is not shared by all.
    const both = make({
      teamDaysOff: vi.fn(async (_o, _p, team) => {
        if (team === "a") return notFound();
        return { daysOff: [day("2026-12-03")] };
      }),
    });
    both.store.request([alpha, beta], "teamView", "o/p");
    await settle();
    expect(both.store.daysOff([alpha, beta]).axisDaysOff).toEqual([]);
  });

  it("at most 6 requests are in flight", async () => {
    let now = 0;
    let max = 0;
    const gates: (() => void)[] = [];
    const r = make({
      capacity: vi.fn(async () => {
        now++;
        max = Math.max(max, now);
        await new Promise<void>((res) => gates.push(res));
        now--;
        return capacity([]);
      }),
      teamDaysOff: vi.fn(async () => {
        now++;
        max = Math.max(max, now);
        await new Promise<void>((res) => gates.push(res));
        now--;
        return { daysOff: [] };
      }),
    });
    const teams = Array.from({ length: 8 }, (_, i) => ({ ...alpha, id: `t${i}` }));
    r.store.request(teams, "teamView", "o/p");
    for (let i = 0; i < 40; i++) {
      await settle();
      gates.splice(0).forEach((g) => g());
    }
    await settle();
    expect(max).toBe(DAYS_OFF_IN_FLIGHT);
    expect(r.deps.capacity).toHaveBeenCalledTimes(8);
    expect(r.store.daysOff(teams).byPerson.size).toBe(0);
  });

  it("an answer that arrives after clear() writes nothing and fires nothing; the next request reads again once", async () => {
    let release: () => void = () => undefined;
    const r = make({
      capacity: vi.fn(async () => {
        await new Promise<void>((res) => (release = res));
        return capacity([day("2026-11-25")]);
      }),
    });
    r.store.request([alpha], "teamView", "o/p");
    await settle();
    r.store.clear();
    release();
    await settle();
    expect(r.store.daysOff([alpha]).byPerson.size).toBe(0);
    expect(r.fired).not.toHaveBeenCalled();
    // The refresh's one read of everything.
    r.store.request([alpha], "teamView", "o/p");
    r.store.request([alpha], "teamView", "o/p");
    expect(r.deps.capacity).toHaveBeenCalledTimes(2);
    release();
    await settle();
    expect(daysOffOf(r.store.daysOff([alpha]), ANA)).toEqual(["2026-11-25"]);
  });

  it("another organization or project forgets what was held", async () => {
    const r = make();
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    r.store.request([alpha], "sprintTimeline", "o/other");
    await settle();
    expect(r.log).toHaveLength(4);
  });

  it("asks nothing when signed out", async () => {
    const r = make({ org: () => undefined });
    r.store.request([alpha], "sprintTimeline", "o/p");
    await settle();
    expect(r.log).toEqual([]);
    expect(r.store.daysOff([alpha]).byPerson.size).toBe(0);
  });

  it("gives the members given at read time a team day off only that team has", async () => {
    const solo = make({
      teamDaysOff: vi.fn(async (_o, _p, team) => ({
        daysOff: team === "a" ? [day("2026-12-02")] : [day("2026-12-03")],
      })),
    });
    solo.store.request([alpha, beta], "teamView", "o/p");
    await settle();
    const bob = { id: "bob-id", uniqueName: "bob@x.test" };
    const d = solo.store.daysOff([{ ...alpha, members: [bob] }, beta]);
    expect(d.axisDaysOff).toEqual([]);
    expect(daysOffOf(d, bob)).toEqual(["2026-12-02"]);
    expect(daysOffOf(d, ANA)).toEqual(["2026-11-25", "2026-12-02", "2026-12-03"]);
  });

  it("a past sprint is final: one pair, never read again after the hour; its days join the current sprint's (FR-022)", async () => {
    const past = { id: "s0", start: "2026-11-09", finish: "2026-11-20" };
    const old: DaysOffTarget = { ...alpha, sprint: past };
    let clockOffset = 0;
    const r = make({ now: () => Date.parse("2026-12-01T00:00:00Z") + clockOffset });
    r.store.request([alpha, old], "sprintTimeline", "o/p");
    await settle();
    expect(r.log.map((l) => l.call).sort()).toEqual([
      "capacity a s0",
      "capacity a s1",
      "teamdaysoff a s0",
      "teamdaysoff a s1",
    ]);
    clockOffset = 3 * HOUR;
    r.store.request([alpha, old], "sprintTimeline", "o/p");
    await settle();
    // Only the current sprint is read again.
    expect(r.log).toHaveLength(6);
    expect(
      r.log
        .slice(4)
        .map((l) => l.call)
        .sort(),
    ).toEqual(["capacity a s1", "teamdaysoff a s1"]);
  });

  it("a past sprint is read through the disk: a kept pair makes no request", async () => {
    const past = { id: "s0", start: "2026-11-09", finish: "2026-11-20" };
    const kept = { capacity: capacity([day("2026-11-10")]), teamDaysOff: [] };
    const disk = {
      readThrough: vi.fn(async (o: { key?: string }) => {
        expect(o.key).toContain("daysOff");
        return kept;
      }),
    };
    const r = make({ now: () => Date.parse("2026-12-01T00:00:00Z"), disk: disk as never });
    r.store.request([{ ...alpha, sprint: past }], "sprintTimeline", "o/p");
    await settle();
    expect(r.deps.capacity).not.toHaveBeenCalled();
    expect(daysOffOf(r.store.daysOff([{ ...alpha, sprint: past }]), ANA)).toEqual(["2026-11-10"]);
  });
});
