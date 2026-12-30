import { describe, expect, it, vi } from "vitest";
import { makeGateway, sentBody, type Scripted } from "../../test/support/fakeGateway";
import { dayStamp, parseDay } from "../core/planner/dates";
import { checkSprints } from "../core/planner/sprintDrafts";
import type { ChangeGroup, PlannerHostMessage, SprintDialogData } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import type { LoadedPlan } from "./plannerStore";
import {
  SprintCreator,
  type SprintCreatorDeps,
  type SprintTeam,
  type WaitingMove,
} from "./sprintCreator";

const day = (iso: string): number => parseDay(iso) as number;
const connection = { org: "o", project: "P", projectId: "pid" } as Connection;
/** The start of the first projected sprint. */
const FIRST = day("2027-01-18");
const REL = "P\\R";
const LAST = "P\\R\\Sprint 1";

const last = (team: string) => ({
  team,
  path: LAST,
  name: "Sprint 1",
  start: day("2027-01-04"),
  end: day("2027-01-15"),
});
const projected = (n: number, start: string, end: string) => ({
  label: `Sprint ${String(n)}`,
  start: day(start),
  end: day(end),
  members: [],
  projected: true as const,
});
const plan = {
  release: { kind: "node", path: REL },
  cadences: [
    {
      key: "k",
      teams: ["A", "B"],
      sprints: [
        {
          start: day("2027-01-04"),
          end: day("2027-01-15"),
          label: "Sprint 1",
          members: [last("A"), last("B")],
        },
        projected(2, "2027-01-18", "2027-01-29"),
        projected(3, "2027-02-01", "2027-02-12"),
      ],
    },
  ],
} as unknown as LoadedPlan;

const teams: SprintTeam[] = ["A", "B"].map((name) => ({
  name,
  id: `id-${name}`,
  workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  sprints: [last(name)],
}));

interface Node {
  identifier: string;
  name: string;
  path: string;
  hasChildren: boolean;
  attributes?: { startDate: string; finishDate: string };
  children?: Node[];
}

const error = (status: number, typeKey: string): Scripted => ({
  status,
  body: { typeKey, message: typeKey },
});

/** A small Azure DevOps: the iterations under the release, each team's sprints, work items and capacity. */
function server() {
  const nodes: Node[] = [];
  const teamSprints = new Map<string, Set<string>>();
  const state = {
    nodes,
    teamSprints,
    /** Work items per iteration name. */
    used: new Map<string, number>(),
    /** `teamId` that has capacity. */
    capacity: new Set<string>(),
    /** Answers that replace the normal one, by `METHOD last-path-segment-or-kind`. */
    fail: (_method: string, _path: string, _body: unknown): Scripted | undefined => undefined,
    writes: [] as string[],
    next: 1,
  };
  const dates = (name: string, start: string, end: string): Node => ({
    identifier: `n${String(state.next++)}`,
    name,
    path: `\\P\\Iteration\\R\\${name}`,
    hasChildren: false,
    attributes: { startDate: dayStamp(day(start)), finishDate: dayStamp(day(end)) },
  });
  nodes.push(dates("Sprint 1", "2027-01-04", "2027-01-15"));
  const root = (): Node => ({
    identifier: "root",
    name: "P",
    path: "\\P\\Iteration",
    hasChildren: true,
    children: [
      {
        identifier: "rel",
        name: "R",
        path: "\\P\\Iteration\\R",
        hasChildren: true,
        children: nodes,
      },
    ],
  });
  const { gateway, calls } = makeGateway((url, init) => {
    const path = decodeURIComponent(url.pathname);
    const method = init.method ?? "GET";
    const body: unknown = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    const tail = path.split("/").at(-1) as string;
    if (method !== "GET" && !path.endsWith("/wiql")) state.writes.push(`${method} ${path}`);
    const failed = state.fail(method, path, body);
    if (failed) return failed;
    if (path.includes("/classificationnodes/")) {
      if (method === "POST") {
        const sent = sentBody<{
          name: string;
          attributes: { startDate: string; finishDate: string };
        }>(init);
        if (nodes.some((n) => n.name === sent.name))
          return error(409, "ClassificationNodeDuplicateNameException");
        const node = {
          ...dates(sent.name, "2027-01-01", "2027-01-01"),
          attributes: sent.attributes,
        };
        nodes.push(node);
        return { status: 201, body: node };
      }
      if (/classificationnodes\/iterations$/i.test(path)) return { body: root() };
      const at = nodes.findIndex((n) => n.name === tail);
      if (at < 0) return error(404, "WorkItemTrackingTreeNodeNotFoundException");
      if (method === "DELETE") {
        nodes.splice(at, 1);
        return { status: 204 };
      }
      return { body: nodes[at] };
    }
    if (path.endsWith("/wiql")) {
      const query = (body as { query: string }).query;
      const name = /UNDER '.*\\([^\\']+)'/.exec(query)?.[1] ?? "";
      const count = state.used.get(name) ?? 0;
      return { body: { asOf: "x", workItems: Array.from({ length: count }, (_, id) => ({ id })) } };
    }
    const team = /\/([^/]+)\/_apis\/work\//.exec(path)?.[1] as string;
    if (path.endsWith("/capacities"))
      return {
        body: {
          teamMembers: state.capacity.has(team)
            ? [{ activities: [{ name: "", capacityPerDay: 6 }], daysOff: [] }]
            : [],
        },
      };
    const set = teamSprints.get(team) ?? new Set<string>();
    teamSprints.set(team, set);
    if (method === "POST") {
      set.add((body as { id: string }).id);
      return { status: 201, body: {} };
    }
    set.delete(tail);
    return { status: 204 };
  });
  return Object.assign(state, { gateway, calls, make: dates });
}

function setup(s = server(), loaded: LoadedPlan = plan) {
  const log = new Map<string, ChangeGroup>();
  const posted: PlannerHostMessage[] = [];
  let busy = false;
  const forgot: (readonly string[])[] = [];
  const reload = vi.fn(async () => undefined);
  const deps: SprintCreatorDeps = {
    gateway: s.gateway,
    connection: () => connection,
    plan: () => loaded,
    teams: () => teams,
    writer: {
      get busy() {
        return busy;
      },
      hold() {
        if (busy) return undefined;
        busy = true;
        return () => {
          busy = false;
        };
      },
      record: async (group) => void log.set(group.id, structuredClone(group)),
      groupById: (id) => log.get(id),
    },
    forget: (ids) => void forgot.push(ids),
    reload,
    post: (m) => void posted.push(m),
    newId: (() => {
      let n = 0;
      return () => `g${String(++n)}`;
    })(),
  };
  const creator = new SprintCreator(deps);
  const dialog = (): SprintDialogData | null | undefined =>
    posted.filter((m) => m.type === "sprintDialog").at(-1)?.dialog;
  const errors = (): string[] => posted.flatMap((m) => (m.type === "error" ? [m.message] : []));
  /** Opens and creates the first `count` sprints as suggested. */
  const create = async (count = 1): Promise<ChangeGroup | undefined> => {
    await creator.open("k", FIRST);
    await creator.create((dialog() as SprintDialogData).drafts.slice(0, count));
    return [...log.values()].at(-1);
  };
  return { s, creator, log, posted, forgot, reload, dialog, errors, create, hold: deps.writer };
}

describe("opening the dialog (040/FR-018)", () => {
  it("reads the iteration tree once and sends every projected sprint", async () => {
    const t = setup();
    await t.creator.open("k", FIRST);
    expect(t.s.calls).toHaveLength(1);
    const d = t.dialog() as SprintDialogData;
    expect(d).toMatchObject({ cadence: "k", count: 1, min: 1 });
    expect(d.drafts.map((x) => x.iterations[0]?.name)).toEqual(["Sprint 2", "Sprint 3"]);
    expect(d.context.others).toEqual([]);
    expect(d.context.previousEnd).toBe(day("2027-01-15"));
    expect(d.context.siblings.map((x) => x.name)).toEqual(["Sprint 1"]);
  });

  it("a later sprint is created alone, warning of the days it skips", async () => {
    const t = setup();
    await t.creator.open("k", day("2027-02-01"));
    const d = t.dialog() as SprintDialogData;
    expect(d.drafts.map((x) => x.iterations[0]?.name)).toEqual(["Sprint 3"]);
    expect(d.context.labels).toEqual(["Sprint 3"]);
    expect(checkSprints(d.drafts, d.context)[0]?.warnings.map((w) => w.text)).toEqual([
      "10 working days (Jan 18 – 29) are between Sprint 1 and this sprint.",
    ]);
    await t.creator.create(d.drafts);
    expect(t.s.nodes.map((n) => n.name)).toEqual(["Sprint 1", "Sprint 3"]);
  });

  it("refuses a start that is not a projected sprint", async () => {
    const t = setup();
    await t.creator.open("k", day("2027-01-04"));
    expect(t.errors()).toEqual(["That sprint is not on the board."]);
    expect(t.s.calls).toEqual([]);
  });

  it("shows nothing when cancelled while reading", async () => {
    const t = setup();
    const opening = t.creator.open("k", FIRST);
    t.creator.cancel();
    await opening;
    expect(t.dialog()).toBeUndefined();
  });

  it("cancel closes the dialog; a later Create writes nothing", async () => {
    const t = setup();
    await t.creator.open("k", FIRST);
    const d = t.dialog() as SprintDialogData;
    t.creator.cancel();
    expect(t.dialog()).toBeNull();
    await t.creator.create(d.drafts.slice(0, 1));
    expect(t.s.writes).toEqual([]);
    expect(t.errors()).toHaveLength(1);
  });
});

describe("creating (040/FR-010 to FR-012)", () => {
  it("creates each sprint then adds it to its teams, one group, then forgets and reloads", async () => {
    const t = setup();
    const group = await t.create(2);
    expect(t.s.writes.map((w) => w.replace(/\/_apis\/.*Iterations|\/_apis\/work\//, " "))).toEqual([
      "POST /o/P /R",
      "POST /o/P/id-A teamsettings/iterations",
      "POST /o/P/id-B teamsettings/iterations",
      "POST /o/P /R",
      "POST /o/P/id-A teamsettings/iterations",
      "POST /o/P/id-B teamsettings/iterations",
    ]);
    expect(group).toMatchObject({
      title: "Created Sprint 2 and Sprint 3 for 2 teams",
      state: "applied",
    });
    expect(group?.lines.map((l) => [l.sprint?.kind, l.sprint?.team])).toEqual([
      ["created", undefined],
      ["added", "id-A"],
      ["added", "id-B"],
      ["created", undefined],
      ["added", "id-A"],
      ["added", "id-B"],
    ]);
    expect(t.posted).toContainEqual({
      type: "writeProgress",
      group: "g1",
      done: 6,
      total: 6,
      what: "sprints",
    });
    expect(t.posted.at(-1)).toEqual({ type: "pending", ids: [] });
    expect(t.forgot).toEqual([["id-A", "id-B"]]);
    expect(t.reload).toHaveBeenCalledOnce();
  });

  it("takes names and dates from the page, never parents or teams", async () => {
    const t = setup();
    await t.creator.open("k", FIRST);
    const own = (t.dialog() as SprintDialogData).drafts[0]!;
    await t.creator.create([
      {
        start: own.start!,
        end: own.end!,
        iterations: [{ name: "Mine", parent: "P\\Other", teams: ["Z"] } as { name: string }],
      },
    ]);
    expect(t.s.writes[0]).toBe("POST /o/P/_apis/wit/classificationnodes/Iterations/R");
    expect(t.s.writes).toHaveLength(3);
  });

  it("keeps the dialog and writes nothing when a check blocks", async () => {
    const t = setup();
    await t.creator.open("k", FIRST);
    await t.creator.create([{ iterations: [{ name: "" }] }]);
    expect(t.errors()).toEqual(["Type a date."]);
    expect(t.dialog()).not.toBeNull();
    expect(t.s.writes).toEqual([]);
  });

  it("stops at a failure, says which step, and a second try completes it with no duplicate", async () => {
    const t = setup();
    t.s.fail = (method, path, body) =>
      method === "POST" && path.includes("id-B") && body
        ? error(400, "SomethingElseException")
        : undefined;
    const group = await t.create(1);
    expect(group?.state).toBe("partly");
    expect(group?.lines).toHaveLength(2);
    expect(group?.error).toContain("Adding Sprint 2 to B failed");
    expect(t.errors()).toEqual([group?.error]);
    expect(t.reload).toHaveBeenCalledOnce();

    t.s.fail = () => undefined;
    t.s.writes.length = 0;
    const again = await t.create(1);
    expect(t.s.writes.filter((w) => w.includes("classificationnodes"))).toEqual([]);
    expect(t.s.writes).toHaveLength(2);
    expect(again?.state).toBe("applied");
    expect(t.s.nodes.map((n) => n.name)).toEqual(["Sprint 1", "Sprint 2"]);
  });

  it("stops everything without permission to create iterations; nothing is logged", async () => {
    const t = setup();
    t.s.fail = (method, path) =>
      method === "POST" && path.includes("classificationnodes")
        ? error(404, "UnauthorizedAccessException")
        : undefined;
    await t.create(2);
    expect(t.errors()).toEqual(["You need permission to create iterations in this project."]);
    expect(t.s.writes).toHaveLength(1);
    expect(t.log.size).toBe(0);
  });

  it("skips the rest of a team without permission and names it", async () => {
    const t = setup();
    t.s.fail = (method, path) =>
      method === "POST" && path.includes("id-A") ? error(500, "TeamSecurityException") : undefined;
    const group = await t.create(2);
    expect(t.s.writes.filter((w) => w.includes("id-A"))).toHaveLength(1);
    expect(t.s.writes.filter((w) => w.includes("id-B"))).toHaveLength(2);
    expect(group?.state).toBe("partly");
    expect(group?.error).toBe(
      "You need permission to edit A's settings: its sprints were not added.",
    );
  });
});

describe("undo (040/FR-013, FR-014)", () => {
  it("deletes the unused ones, newest first, after the checks", async () => {
    const t = setup();
    await t.create(2);
    t.s.writes.length = 0;
    t.s.calls.length = 0;
    expect(t.creator.owns("g1")).toBe(true);
    await t.creator.undo("g1");
    expect(t.s.writes.map((w) => w.split("/").at(-1))).toEqual(["Sprint 3", "Sprint 2"]);
    // Per iteration: the node, the count, one capacity per team, the delete.
    expect(t.s.calls).toHaveLength(2 * 5);
    expect(t.log.get("g1")?.state).toBe("undone");
    expect(t.log.get("g1")?.lines).toHaveLength(6);
    expect(t.forgot.at(-1)).toEqual(["id-A", "id-B"]);
  });

  it("keeps one that is used or has capacity whole, with a line each", async () => {
    const t = setup();
    await t.create(2);
    t.s.used.set("Sprint 2", 3);
    t.s.capacity.add("id-B");
    t.s.used.set("Sprint 3", 0);
    t.s.writes.length = 0;
    await t.creator.undo("g1");
    expect(t.s.writes).toEqual([]);
    const group = t.log.get("g1");
    expect(group?.state).toBe("partly");
    expect(group?.lines).toHaveLength(6);
    expect(group?.error).toBe(
      "Sprint 3 has capacity of B: it stays\nSprint 2 is used by 3 work items: it stays",
    );
  });

  it("keeps what cannot be checked", async () => {
    const t = setup();
    await t.create(1);
    t.s.fail = (_m, path) => (path.endsWith("/wiql") ? error(400, "Boom") : undefined);
    t.s.writes.length = 0;
    await t.creator.undo("g1");
    expect(t.s.writes).toEqual([]);
    expect(t.log.get("g1")?.error).toBe("Sprint 2 could not be checked: it stays");
  });

  it("counts a deleted one as undone and leaves a renamed one", async () => {
    const t = setup();
    await t.create(2);
    const [, second, third] = t.s.nodes;
    t.s.nodes.splice(t.s.nodes.indexOf(third!), 1);
    second!.name = "Renamed";
    second!.path = "\\P\\Iteration\\R\\Renamed";
    t.s.writes.length = 0;
    await t.creator.undo("g1");
    expect(t.s.writes).toEqual([]);
    const group = t.log.get("g1");
    expect(group?.lines.map((l) => l.sprint?.path)).toEqual(Array(3).fill("P\\R\\Sprint 2"));
    expect(group?.error).toBe("Sprint 2 was changed since it was created: it stays");
  });

  it("only takes an iteration that existed off the teams, keeping the team it cannot", async () => {
    const t = setup();
    t.s.nodes.push(t.s.make("Sprint 2", "2027-01-18", "2027-01-29"));
    await t.create(1);
    t.s.used.set("Sprint 2", 5);
    t.s.fail = (method, path) =>
      method === "DELETE" && path.includes("id-B")
        ? error(500, "TeamSecurityException")
        : undefined;
    t.s.writes.length = 0;
    await t.creator.undo("g1");
    expect(t.s.writes.every((w) => w.includes("/teamsettings/iterations/"))).toBe(true);
    expect(t.s.writes).toHaveLength(2);
    const group = t.log.get("g1");
    expect(group?.lines.map((l) => l.sprint?.team)).toEqual(["id-B"]);
    expect(group?.error).toBe(
      "You need permission to edit B's settings: Sprint 2 stays in its sprints.",
    );
  });
});

describe("creating for a drop (040/FR-015, FR-016)", () => {
  const SECOND = day("2027-02-01");
  const NOT_REACHED = "The move was not made: not every sprint it needs was created.";
  const LOCKED = "The move was not made: the plan was locked.";
  const waiting = (starts: number[], teamNames = ["A"]) => ({
    needs: { cadence: "k", starts },
    lands: teamNames.flatMap((team) => starts.map((start) => ({ team, start }))),
    go: vi.fn<WaitingMove["go"]>(async () => undefined),
  });
  const createAll = async (t: ReturnType<typeof setup>): Promise<void> => {
    const d = t.dialog() as SprintDialogData;
    await t.creator.create(d.drafts.slice(0, d.count));
  };

  it("shows the needed sprints only, none to be left out, and hands over what was made", async () => {
    const t = setup();
    const move = waiting([SECOND]);
    let free = false;
    move.go.mockImplementation(async () => {
      const done = t.hold.hold();
      free = done !== undefined;
      done?.();
    });
    await t.creator.openForMove(move);
    const d = t.dialog() as SprintDialogData;
    expect(d).toMatchObject({ count: 1, min: 1, forMove: true, from: SECOND });
    expect(d.drafts.map((x) => x.iterations[0]?.name)).toEqual(["Sprint 3"]);
    // Other dates than projected: the slot is still the projected one.
    await t.creator.create([
      { start: day("2027-02-03"), end: day("2027-02-10"), iterations: [{ name: "Mine" }] },
    ]);
    expect(move.go).toHaveBeenCalledOnce();
    expect(move.go.mock.calls[0]?.[0]).toContainEqual({
      team: "A",
      start: SECOND,
      path: "P\\R\\Mine",
      name: "Mine",
    });
    expect(free).toBe(true);
    expect(t.reload).toHaveBeenCalledOnce();
    expect(t.errors()).toEqual([]);
  });

  it("needs that are not adjacent: the ones between are not in the dialog", async () => {
    const [k] = plan.cadences;
    const gap = {
      ...plan,
      cadences: [
        {
          ...k,
          sprints: [
            ...(k?.sprints ?? []),
            {
              start: day("2027-02-15"),
              end: day("2027-02-26"),
              label: "Sprint 4",
              members: ["A", "B"].map((team) => ({
                ...last(team),
                path: "P\\R\\Sprint 4",
                name: "Sprint 4",
                start: day("2027-02-15"),
                end: day("2027-02-26"),
              })),
            },
            projected(5, "2027-03-01", "2027-03-12"),
            projected(6, "2027-03-15", "2027-03-26"),
          ],
        },
      ],
    } as unknown as LoadedPlan;
    const t = setup(server(), gap);
    await t.creator.openForMove(waiting([FIRST, day("2027-03-01")]));
    const d = t.dialog() as SprintDialogData;
    expect(d.drafts.map((x) => x.iterations[0]?.name)).toEqual([
      "Sprint 2",
      "Sprint 5",
      "Sprint 6",
    ]);
    expect(d).toMatchObject({ count: 2, min: 2 });
    expect(d.context.labels).toEqual(["Sprint 2", "Sprint 5", "Sprint 6"]);
    expect(d.context.previous).toMatchObject({ 1: { label: "Sprint 4" } });
    await t.creator.create(d.drafts.slice(0, 1));
    expect(t.errors()).toEqual(["The sprint dialog is out of date: open it again."]);
    expect(t.s.writes).toEqual([]);
  });

  it("cancel forgets the move, silently; so does opening another dialog", async () => {
    const t = setup();
    const move = waiting([FIRST]);
    await t.creator.openForMove(move);
    t.creator.cancel();
    expect(t.dialog()).toBeNull();
    await t.creator.openForMove(move);
    await t.create(1);
    expect(move.go).not.toHaveBeenCalled();
    expect(t.errors()).toEqual([]);
  });

  it("goes on when only a team it does not need is denied", async () => {
    const t = setup();
    t.s.fail = (method, path) =>
      method === "POST" && path.includes("id-B") ? error(500, "TeamSecurityException") : undefined;
    const move = waiting([FIRST]);
    await t.creator.openForMove(move);
    await createAll(t);
    expect(move.go).toHaveBeenCalledOnce();
    expect(t.errors()).toEqual([
      "You need permission to edit B's settings: its sprints were not added.",
    ]);
  });

  it("is dropped when a needed team is denied: one post with both lines", async () => {
    const t = setup();
    t.s.fail = (method, path) =>
      method === "POST" && path.includes("id-A") ? error(500, "TeamSecurityException") : undefined;
    const move = waiting([FIRST]);
    await t.creator.openForMove(move);
    await createAll(t);
    expect(move.go).not.toHaveBeenCalled();
    const denied = "You need permission to edit A's settings: its sprints were not added.";
    expect(t.errors()).toEqual([`${denied}\n${NOT_REACHED}`]);
    expect([...t.log.values()].at(-1)?.error).toBe(denied);
  });

  it("is dropped by a failure half way, and goes on when what it needs was reached before", async () => {
    const failSecond = (t: ReturnType<typeof setup>): void => {
      t.s.fail = (method, path, body) =>
        method === "POST" &&
        path.includes("classificationnodes") &&
        (body as { name: string }).name === "Sprint 3"
          ? error(400, "Boom")
          : undefined;
    };
    const both = setup();
    failSecond(both);
    const needsBoth = waiting([FIRST, SECOND]);
    await both.creator.openForMove(needsBoth);
    await createAll(both);
    expect(needsBoth.go).not.toHaveBeenCalled();
    expect(both.errors()).toHaveLength(1);
    expect(both.errors()[0]).toContain("Creating Sprint 3 failed");
    expect(both.errors()[0]).toContain(NOT_REACHED);

    const one = setup();
    failSecond(one);
    const needsFirst = waiting([FIRST]);
    await one.creator.openForMove(needsFirst);
    const d = one.dialog() as SprintDialogData;
    await one.creator.create(d.drafts);
    expect(needsFirst.go).toHaveBeenCalledOnce();
  });

  it("a lock while creating lets the creation finish and drops the move", async () => {
    const t = setup();
    t.s.fail = (method) => {
      if (method === "POST") t.creator.cancel();
      return undefined;
    };
    const move = waiting([FIRST]);
    await t.creator.openForMove(move);
    await createAll(t);
    expect(t.s.writes).toHaveLength(3);
    expect(move.go).not.toHaveBeenCalled();
    expect(t.errors()).toEqual([LOCKED]);
  });

  it("a lock during the reload drops the move too", async () => {
    const t = setup();
    t.reload.mockImplementation(async () => {
      t.creator.cancel();
      return undefined;
    });
    const move = waiting([FIRST]);
    await t.creator.openForMove(move);
    await createAll(t);
    expect(move.go).not.toHaveBeenCalled();
    expect(t.errors()).toEqual([LOCKED]);
  });
});
