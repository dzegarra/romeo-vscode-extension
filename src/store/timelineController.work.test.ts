import { describe, expect, it, vi } from "vitest";
import { loadFixture } from "../../test/fixtures";
import { listOf } from "../../test/support/myWorkFixtures";
import { processModelOf, teamBacklogOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import { PEOPLE, USER, worldOf } from "../../test/support/teamWorkFixtures";
import type { PullRequestAnswer } from "../core/answers";
import type { WorkItem } from "../core/myWork/model";
import { branchFacts } from "../core/sidebar/testing/facts";
import { prKeyOf } from "../core/team/pullRequests";
import type { TeamSnapshot } from "../core/team/snapshot";
import { DEFAULT_VIEW } from "../core/timeline/types";
import type { TimelineRow } from "../core/timeline/types";
import { allCards } from "./sidebarFacts";
import { TeamPeopleStore } from "./teamPeopleStore";
import { TeamWorkStore, type TeamWorkDeps } from "./teamWorkStore";
import {
  FOLDS_KEY,
  TimelineController,
  type TimelineControllerDeps,
  type WorkSource,
} from "./timelineController";

// The people's work in the timeline's controller (015 US2 T026): the team data is asked to load on
// each draw while shown, the person folds are kept next to 014's, another person's row reads its
// PR history once when opened, and the page's messages cannot act on a row that is not the user's.

const flush = () => new Promise((r) => setTimeout(r, 0));
const BASE = loadFixture<{ value: PullRequestAnswer[] }>(
  "agile/pullRequests/playground/pullrequests-all.json",
).value[0]!;
const PERSON = PEOPLE[0]!;
const PR_ID = 710;

/** The item is Done in this world, and DONE is folded at first: open it. */
const DONE_OPEN = {
  [FOLDS_KEY]: { people: { [PERSON.id]: { sections: { done: false } } } },
};

const prAt = (id: number) => ({
  rel: "ArtifactLink",
  url: `vstfs:///Git/PullRequestId/${BASE.repository.project!.id}%2f${BASE.repository.id}%2f${id}`,
  attributes: { name: "Pull Request" },
});

/** The snapshot of one person with an item that links a PR of theirs. */
function snapshot(): {
  snap: TeamSnapshot;
  itemId: number;
  pr: PullRequestAnswer;
} {
  const w = worldOf("agile");
  for (const item of w.all.values())
    item.relations = (item.relations ?? []).filter((r) => !String(r.url).includes("PullRequestId"));
  const itemId = w.requirement.find((id) => w.owner.get(id)?.id === PERSON.id)!;
  w.all.get(itemId)!.relations = [...(w.all.get(itemId)!.relations ?? []), prAt(PR_ID)];
  const pr: PullRequestAnswer = {
    ...structuredClone(BASE),
    pullRequestId: PR_ID,
    status: "active",
    isDraft: false,
    createdBy: { id: PERSON.id, displayName: PERSON.name },
    creationDate: new Date().toISOString(),
    mergeStatus: "succeeded",
    reviewers: [],
  };
  const snap: TeamSnapshot = {
    state: "ready",
    people: [
      {
        person: PERSON,
        itemIds: w.requirement.filter((id) => w.owner.get(id)?.id === PERSON.id),
        waiting: [],
      },
    ],
    items: new Map<number, WorkItem>(w.all as unknown as Map<number, WorkItem>),
    pullRequests: new Map([[prKeyOf(BASE.repository.id, PR_ID), pr]]),
    ci: new Map(),
    context: w.ctx,
    chosen: true,
  };
  return { snap, itemId, pr };
}

function setup(
  over: Partial<TimelineControllerDeps> = {},
  opts: {
    scope?: "mine" | "team";
    snap?: TeamSnapshot;
    saved?: Record<string, unknown>;
    /** The real store over this controller, asked through `query`. */
    real?: { visible: boolean; query: TeamWorkDeps["query"] };
  } = {},
) {
  const mem = new Map<string, unknown>(Object.entries(opts.saved ?? {}));
  const scopeMem = new Map<string, unknown>([["romeo-azdo.team.scope", opts.scope ?? "team"]]);
  const people = new TeamPeopleStore({
    settings: {
      read: () => ({ people: [PERSON], teams: [] }),
      write: () => undefined,
    },
    storage: {
      get: <T>(k: string) => scopeMem.get(k) as T | undefined,
      update: (k, v) => void scopeMem.set(k, v),
    },
    org: () => "o",
    readMembers: async () => [],
  });
  const team = teamOf("agile");
  const snap = opts.snap ?? snapshot().snap;
  const work = {
    request: vi.fn(),
    retry: vi.fn(),
    refresh: vi.fn(),
    get snapshot() {
      return snap;
    },
  } satisfies WorkSource;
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
    prHistory: vi.fn((): unknown => undefined),
    requestCommits: vi.fn(),
    commits: vi.fn(() => undefined),
  };
  const state = { visible: true };
  const ctl: { c?: TimelineController } = {};
  const realWork = opts.real
    ? new TeamWorkStore({
        people,
        context: () => ctl.c?.teamContext(),
        shown: () => opts.real!.visible,
        ownIds: () => new Set(),
        held: () => undefined,
        active: () => undefined,
        query: opts.real.query,
        read: async () => [],
        listPrs: async () => [],
        prById: async () => {
          throw new Error("unreadable");
        },
        builds: async () => [],
        threads: async () => [],
      })
    : undefined;
  const createPr = vi.fn();
  const openPr = vi.fn();
  const list = listOf("agile");
  const controller = new TimelineController({
    store: store as unknown as TimelineControllerDeps["store"],
    update: vi.fn(),
    current: () => ({
      list,
      process: processModelOf("agile"),
      meId: USER.id,
      project: "Proj",
      item: () => undefined,
    }),
    teams: async () => [team],
    otherIterations: async () => ({ list: { groups: [] }, items: new Map() }),
    facts: () => ({ branches: branchFacts() }),
    settings: () => ({ ...DEFAULT_VIEW }),
    storage: {
      get: <T>(k: string) => mem.get(k) as T | undefined,
      update: (k, v) => void mem.set(k, v),
    },
    openItem: () => undefined,
    people,
    work: realWork ?? work,
    createPr,
    openPr,
    user: () => ({ id: USER.id, uniqueName: USER.uniqueName }),
    visible: () => (opts.real ? opts.real.visible : state.visible),
    connected: () => true,
    ...over,
  });
  ctl.c = controller;
  return {
    controller,
    people,
    work,
    store,
    mem,
    state,
    createPr,
    openPr,
    list,
    realWork,
  };
}

/** The first draw starts the teams' read; after it the next draw is a full model. */
async function warm(c: TimelineController): Promise<void> {
  c.model();
  await flush();
}

const rows = (m: ReturnType<TimelineController["model"]>): TimelineRow[] =>
  m.personSections.flatMap((p) => p.sections.flatMap((s) => s.rows));

describe("the team data is asked on each draw while shown", () => {
  it("asks once per draw while visible, and never while hidden", async () => {
    const { controller, work, state } = setup();
    await warm(controller);
    expect(work.request).toHaveBeenCalledTimes(1);
    controller.model();
    await flush();
    expect(work.request).toHaveBeenCalledTimes(2);
    state.visible = false;
    controller.model();
    await flush();
    expect(work.request).toHaveBeenCalledTimes(2);
  });

  it("puts the snapshot in the model in Whole team, and nothing in Mine", async () => {
    const team = setup();
    await warm(team.controller);
    const m = team.controller.model();
    expect(m.scope).toBe("team");
    expect(m.personSections.map((p) => p.you)).toEqual([true, false]);
    expect(m.personSections[1]!.name).toBe(PERSON.name);
    const mine = setup({}, { scope: "mine" });
    await warm(mine.controller);
    expect(mine.controller.model().personSections).toEqual([]);
  });

  it("Mine and a hidden tab read nothing; Whole team shown reads (the real store)", async () => {
    const w = worldOf("agile");
    const { groups: _groups, ...base } = w.ctx;
    async function run(scope: "mine" | "team", visible: boolean): Promise<number> {
      const query = vi.fn(async () => ({ ids: [] as number[], asOf: "" }));
      const h = setup(
        {
          workBase: () => base,
          current: () => ({
            list: listOf("agile"),
            groups: w.ctx.groups as never,
            process: processModelOf("agile"),
            meId: USER.id,
            project: "Proj",
            item: () => undefined,
          }),
        },
        { scope, real: { visible, query } },
      );
      await warm(h.controller);
      h.controller.model();
      await flush();
      return query.mock.calls.length;
    }
    expect(await run("mine", true)).toBe(0);
    expect(await run("team", false)).toBe(0);
    expect(await run("team", true)).toBe(1);
  });
});

describe("Refresh and the user's reload start one team load (FR-007)", () => {
  const w = worldOf("agile");
  const { groups: _groups, ...base } = w.ctx;
  function rig() {
    const query = vi.fn(async () => ({ ids: [] as number[], asOf: "" }));
    const rev = { n: 1 };
    const h = setup(
      {
        workBase: () => ({ ...base, userRevision: rev.n }),
        current: () => ({
          list: listOf("agile"),
          groups: w.ctx.groups as never,
          process: processModelOf("agile"),
          meId: USER.id,
          project: "Proj",
          item: () => undefined,
        }),
      },
      { scope: "team", real: { visible: true, query } },
    );
    const draw = async () => {
      h.controller.model();
      await flush();
    };
    return { ...h, query, rev, draw };
  }

  it("one Refresh: nothing while the user's reload runs, then exactly one load", async () => {
    const r = rig();
    await r.draw();
    await r.draw();
    expect(r.query).toHaveBeenCalledTimes(1);
    await r.controller.handle({ type: "refresh" });
    await r.draw();
    await r.draw();
    expect(r.query).toHaveBeenCalledTimes(1);
    // The user's reload ends: new revision, then the held load.
    r.rev.n++;
    r.realWork!.release();
    await r.draw();
    await r.draw();
    expect(r.query).toHaveBeenCalledTimes(2);
  });

  it("the user's reload failing still gives one load after it", async () => {
    const r = rig();
    await r.draw();
    await r.draw();
    await r.controller.handle({ type: "refresh" });
    await r.draw();
    expect(r.query).toHaveBeenCalledTimes(1);
    r.realWork!.release();
    await r.draw();
    await r.draw();
    expect(r.query).toHaveBeenCalledTimes(2);
  });

  it("a reload of the user's list that Refresh did not cause gives one load, not two", async () => {
    const r = rig();
    await r.draw();
    await r.draw();
    expect(r.query).toHaveBeenCalledTimes(1);
    r.rev.n++;
    r.realWork!.release(); // nothing is waiting: no effect
    await r.draw();
    await r.draw();
    expect(r.query).toHaveBeenCalledTimes(2);
  });

  it("Retry ends the wait", async () => {
    const r = rig();
    await r.draw();
    await r.draw();
    await r.controller.handle({ type: "refresh" });
    await r.controller.handle({ type: "retryTeam" });
    await r.draw();
    expect(r.query).toHaveBeenCalledTimes(2);
  });
});

describe("folds of a person (T026)", () => {
  it("foldPerson saves under romeo-azdo.timeline.folds and keeps 014's keys", async () => {
    const saved = { inProgress: true, waiting: false };
    const { controller, mem } = setup({}, { saved: { [FOLDS_KEY]: saved } });
    await warm(controller);
    await controller.handle({
      type: "foldPerson",
      id: PERSON.id.toUpperCase(),
    });
    expect(mem.get(FOLDS_KEY)).toEqual({
      ...saved,
      people: { [PERSON.id]: { folded: true } },
    });
    expect(controller.model().personSections[1]!.folded).toBe(true);
    await controller.handle({ type: "foldPerson", id: PERSON.id });
    expect((mem.get(FOLDS_KEY) as { people: object }).people).toEqual({
      [PERSON.id]: { folded: false },
    });
  });

  it("the user's header folds under their own id; an unknown id is refused", async () => {
    const { controller, mem } = setup();
    await controller.handle({ type: "foldPerson", id: USER.id });
    expect(mem.get(FOLDS_KEY)).toEqual({
      people: { [USER.id]: { folded: true } },
    });
    await controller.handle({ type: "foldPerson", id: "someone-else" });
    await controller.handle({
      type: "foldPersonSection",
      id: "someone-else",
      section: "done",
      folded: false,
    });
    expect(Object.keys((mem.get(FOLDS_KEY) as { people: object }).people)).toEqual([USER.id]);
  });

  it("foldPersonSection keeps one of another person's own sections; the user's go through fold", async () => {
    const { controller, mem } = setup();
    await warm(controller);
    await controller.handle({
      type: "foldPersonSection",
      id: PERSON.id,
      section: "done",
      folded: false,
    });
    expect(mem.get(FOLDS_KEY)).toEqual({
      people: { [PERSON.id]: { sections: { done: false } } },
    });
    await controller.handle({
      type: "foldPersonSection",
      id: USER.id,
      section: "done",
      folded: false,
    });
    expect((mem.get(FOLDS_KEY) as { people: Record<string, unknown> }).people[USER.id]).toBe(
      undefined,
    );
  });
});

describe("another person's row (T026)", () => {
  const rowId = (itemId: number) => `${PERSON.id}/${itemId}`;

  it("reads its PR history once it is expanded, and never before", async () => {
    const { snap, itemId, pr } = snapshot();
    const { controller, store } = setup({}, { snap, saved: DONE_OPEN });
    await warm(controller);
    const closed = controller.model();
    expect(rows(closed).find((r) => r.id === rowId(itemId))?.expanded).toBe(false);
    expect(store.requestPrs).not.toHaveBeenCalled();

    await controller.handle({ type: "expand", ids: [rowId(itemId)] });
    const open = controller.model();
    const row = rows(open).find((r) => r.id === rowId(itemId))!;
    expect(row.children?.some((c) => c.id === `${PERSON.id}/p${PR_ID}`)).toBe(true);
    expect(store.requestPrs).toHaveBeenCalledTimes(1);
    const [refs] = store.requestPrs.mock.calls[0]! as [
      { key: string; id: number; closed: boolean }[],
    ];
    expect(refs).toHaveLength(1);
    expect(refs[0]).toMatchObject({
      key: prKeyOf(BASE.repository.id, PR_ID),
      id: pr.pullRequestId,
      closed: false,
    });
    // Commits are never read for another person (TIMELINE-24).
    expect(store.requestCommits).not.toHaveBeenCalled();
  });

  it("is busy while the history loads, and not asked again while held", async () => {
    const { snap, itemId } = snapshot();
    const { controller, store } = setup({}, { snap, saved: DONE_OPEN });
    await warm(controller);
    await controller.handle({ type: "expand", ids: [rowId(itemId)] });
    store.prHistory.mockReturnValue({ state: "loading" });
    const m = controller.model();
    const child = rows(m)
      .find((r) => r.id === rowId(itemId))!
      .children!.find((c) => c.kind === "pr")!;
    expect(child.busy).toBe(true);
    expect(child.readOnly).toBe(true);
    expect(store.requestPrs).not.toHaveBeenCalled();
    store.prHistory.mockReturnValue({
      state: "ready",
      fp: "x",
      threads: [],
      iterations: [],
      builds: [],
    });
    const done = controller
      .model()
      .personSections[1]!.sections.flatMap((s) => s.rows)
      .find((r) => r.id === rowId(itemId))!;
    expect(done.children!.find((c) => c.kind === "pr")!.busy).toBeUndefined();
  });

  it("a folded person or a folded section reads nothing", async () => {
    const { snap, itemId } = snapshot();
    const { controller, store } = setup({}, { snap });
    await warm(controller);
    await controller.handle({ type: "expand", ids: [rowId(itemId)] });
    controller.model();
    expect(store.requestPrs).not.toHaveBeenCalled();
  });

  it("a folded person reads nothing", async () => {
    const { snap, itemId } = snapshot();
    const { controller, store } = setup(
      {},
      {
        snap,
        saved: {
          [FOLDS_KEY]: {
            people: {
              [PERSON.id]: { folded: true, sections: { done: false } },
            },
          },
        },
      },
    );
    await warm(controller);
    await controller.handle({ type: "expand", ids: [rowId(itemId)] });
    controller.model();
    expect(store.requestPrs).not.toHaveBeenCalled();
  });

  it("the host refuses what could act on a row that is not the user's", async () => {
    const { snap, itemId } = snapshot();
    const { controller, createPr, openPr, store } = setup({}, { snap });
    await warm(controller);
    // Another person's task, a task nobody knows, and a checkout of a PR that is not in the queue.
    const theirs = [...snap.items.values()].find((w) => w.id !== itemId)!;
    await controller.handle({ type: "createPr", taskId: theirs.id });
    await controller.handle({ type: "createPr", taskId: 999_999 });
    await controller.handle({
      type: "checkout",
      key: prKeyOf(BASE.repository.id, PR_ID),
    });
    await controller.handle({ type: "hoverPr", key: String(PR_ID) });
    expect(createPr).not.toHaveBeenCalled();
    expect(store.requestCommits).not.toHaveBeenCalled();
    // Opening it in the browser is a read: allowed.
    await controller.handle({ type: "openPr", key: String(PR_ID) });
    expect(openPr).toHaveBeenCalledWith(
      expect.objectContaining({ repoId: BASE.repository.id, id: PR_ID }),
    );
  });

  it("opens in the browser a PR that only waits for somebody's review (015 US3)", async () => {
    const { snap } = snapshot();
    const waiting = { ...BASE, pullRequestId: 777, status: "active" as const, isDraft: false };
    snap.people = snap.people.map((p, i) =>
      i === 0
        ? {
            ...p,
            waiting: [
              {
                key: prKeyOf(waiting.repository.id, 777),
                pr: waiting,
                required: false,
                yours: false,
                publishedAt: waiting.creationDate,
              },
            ],
          }
        : p,
    );
    const { controller, openPr } = setup({}, { snap });
    await warm(controller);
    await controller.handle({ type: "openPr", key: "777" });
    expect(openPr).toHaveBeenCalledWith(
      expect.objectContaining({ repoId: waiting.repository.id, id: 777 }),
    );
  });

  it("createPr still works for a task of the user's own list", async () => {
    const { controller, createPr, list } = setup();
    await warm(controller);
    const own = allCards(list).find((c) => c.rows.length > 0);
    expect(own).toBeDefined();
    await controller.handle({ type: "createPr", taskId: own!.rows[0]!.id });
    expect(createPr).toHaveBeenCalledTimes(1);
  });

  it("retryTeam asks the team data again, in Whole team only", async () => {
    const team = setup();
    await team.controller.handle({ type: "retryTeam" });
    expect(team.work.retry).toHaveBeenCalledTimes(1);
    const mine = setup({}, { scope: "mine" });
    await mine.controller.handle({ type: "retryTeam" });
    expect(mine.work.retry).not.toHaveBeenCalled();
  });

  it("the page's Refresh refreshes the team data", async () => {
    const { controller, work } = setup();
    await controller.handle({ type: "refresh" });
    expect(work.refresh).toHaveBeenCalledTimes(1);
  });
});

describe("the context of the team data", () => {
  it("has the chosen iterations' groups and the host's base", async () => {
    const w = worldOf("agile");
    const { controller } = setup(
      {
        workBase: () => {
          const { groups: _groups, ...base } = w.ctx;
          return base;
        },
        current: () => ({
          list: listOf("agile"),
          groups: w.ctx.groups as never,
          process: processModelOf("agile"),
          meId: USER.id,
          project: "Proj",
          item: () => undefined,
        }),
      },
      {},
    );
    expect(controller.teamContext()).toBeUndefined();
    await warm(controller);
    const ctx = controller.teamContext()!;
    expect(ctx.groups.map((g) => g.sprint.id)).toEqual(w.ctx.groups.map((g) => g.sprint.id));
    expect(ctx.org).toBe("o");
    expect(ctx.backlogs.size).toBeGreaterThan(0);
    expect(teamBacklogOf("agile")).toBeDefined();
  });
});

describe("the key of a hand-picked person (016 T015)", () => {
  function avatarsOf(keys: Record<string, string> = {}) {
    const listeners: (() => void)[] = [];
    return {
      keys,
      source: {
        identityKey: (id: string) => keys[id],
        wantIdentities: vi.fn(),
        onDidResolve: (l: () => void) => (listeners.push(l), { dispose: () => undefined }),
      },
      resolve: () => listeners.forEach((l) => l()),
    };
  }

  it("asks for a descriptor only while Whole team is shown, for people without a key", async () => {
    const a = avatarsOf();
    const team = setup({ avatars: a.source });
    await warm(team.controller);
    expect(a.source.wantIdentities).toHaveBeenLastCalledWith([PERSON.id]);
    a.source.wantIdentities.mockClear();
    team.state.visible = false;
    team.controller.model();
    expect(a.source.wantIdentities).not.toHaveBeenCalled();
    const mine = avatarsOf();
    const m = setup({ avatars: mine.source }, { scope: "mine" });
    await warm(m.controller);
    expect(mine.source.wantIdentities).not.toHaveBeenCalled();
  });

  it("asks for nobody the members read already gives a key", async () => {
    const a = avatarsOf();
    const h = setup({ avatars: a.source });
    // The same identity in a members read of a team.
    vi.spyOn(h.people, "members").mockReturnValue(
      new Map([["t1", [{ ...PERSON, personKey: "aad.member" }]]]),
    );
    await warm(h.controller);
    expect(a.source.wantIdentities).toHaveBeenLastCalledWith([]);
  });

  it("builds the model again when the key arrives, and the person carries it", async () => {
    const a = avatarsOf();
    const h = setup({ avatars: a.source });
    await warm(h.controller);
    const before = h.controller.model();
    expect(before.personSections[1]).not.toHaveProperty("personKey");
    a.keys[PERSON.id] = "aad.read";
    const update = vi.mocked(h.controller["deps"].update);
    update.mockClear();
    a.resolve();
    expect(update).toHaveBeenCalledTimes(1);
    const after = h.controller.model();
    expect(after.personSections[1]!.personKey).toBe("aad.read");
    expect(after.people.people.find((p) => p.id === PERSON.id)?.personKey).toBe("aad.read");
  });

  it("picking a person the picker shows with a key never keeps the key in the choice (015 shape)", async () => {
    const a = avatarsOf({ "someone-else": "aad.read" });
    const h = setup({ avatars: a.source });
    await warm(h.controller);
    await h.controller.handle({
      type: "togglePerson",
      person: { id: "z-1", name: "Zed", personKey: "aad.read" },
    } as never);
    const zed = h.people.people().find((p) => p.id === "z-1");
    expect(zed).toEqual({ id: "z-1", name: "Zed" });
  });
});
