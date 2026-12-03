import { afterEach, describe, expect, it, vi } from "vitest";
import { OWN_WRITE_WINDOW_MS, ZOOM_SAVE_DELAY_MS } from "../core/timeline/zoom";
import type { TimelineOption } from "../webview/timelineProtocol";
import { listOf } from "../../test/support/myWorkFixtures";
import { processModelOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import { allCards } from "./sidebarFacts";
import type { WorkItem } from "../core/myWork/model";
import { branchFacts } from "../core/sidebar/testing/facts";
import type { Sprint, SprintGroup, Team } from "../core/sprints/model";
import { DEFAULT_VIEW, type TimelineView } from "../core/timeline/types";
import { DEFAULT_FOLDED } from "../core/timeline/sections";
import {
  TimelineController,
  FOLDS_KEY,
  REFRESHING,
  EXPANDED_KEY,
  prFingerprint,
  type TimelineControllerDeps,
} from "./timelineController";
import { pullRequest } from "../core/sidebar/testing/facts";
import { known } from "../core/sidebar/inputs";
import { AS_OF, review } from "../core/sidebar/testing/facts";
import type { PullRequestAnswer } from "../core/answers";
import { worldOf, PEOPLE } from "../../test/support/teamWorkFixtures";
import { classify } from "../core/process/stateCategory";
import type { TeamSnapshot } from "../core/team/snapshot";
import type { History, HistoryItem, PrCommits, PrHistory } from "./timelineStore";

const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(over: Partial<TimelineControllerDeps> = {}, chosen?: string[]) {
  const team: Team = teamOf("agile");
  const list = listOf("agile");
  const process = processModelOf("agile");
  const cards = allCards(list);
  const rev = 7;
  const item = (id: number): WorkItem | undefined =>
    cards.some((c) => c.id === id)
      ? { id, rev, fields: { "System.TeamProject": "Proj" } }
      : undefined;
  const histories = new Map<number, History>();
  const saved: Record<string, unknown> = {};
  const current = team.current!.id;
  const store = {
    choices: vi.fn(async () =>
      team.sprints.map((s) => ({
        id: s.id,
        name: s.name,
        team: team.name,
        current: s.id === current,
        chosen: chosen ? chosen.includes(s.id) : s.id === current,
      })),
    ),
    chooseIterations: vi.fn(async () => undefined),
    request: vi.fn((items: readonly HistoryItem[]) => {
      for (const i of items) histories.set(i.id, { state: "loading" });
    }),
    history: vi.fn((id: number) => histories.get(id)),
    refresh: vi.fn(),
    onDidChange: vi.fn(),
    requestPrs: vi.fn(),
    prHistory: vi.fn((_k: string): PrHistory | undefined => undefined),
    requestCommits: vi.fn(),
    commits: vi.fn((_k: string): PrCommits | undefined => undefined),
  };
  const view: TimelineView = { ...DEFAULT_VIEW };
  const saveOption = vi.fn();
  const update = vi.fn();
  const openItem = vi.fn();
  const otherIterations = vi.fn(async (_groups: SprintGroup[]) => ({
    list: { groups: [] },
    items: new Map(),
  }));
  const deps: TimelineControllerDeps = {
    store,
    update,
    current: () => ({ list, process, meId: "me", project: "Proj", item }),
    teams: async () => [team],
    otherIterations,
    facts: () => ({ branches: branchFacts() }),
    settings: () => view,
    saveOption,
    storage: {
      get: <T>(k: string) => saved[k] as T | undefined,
      update: (k: string, v: unknown) => {
        saved[k] = v;
      },
    },
    openItem,
    now: () => new Date(`${team.current!.start}T12:00:00`),
    ...over,
  };
  const controller = new TimelineController(deps);
  return {
    controller,
    view,
    saveOption,
    store,
    update,
    openItem,
    otherIterations,
    histories,
    saved,
    team,
    cards,
  };
}

describe("TimelineController model", () => {
  it("is loading until the teams are read, then redraws itself with rows", async () => {
    const { controller, update } = setup();
    expect(controller.model().state).toBe("loading");
    await flush();
    expect(update).toHaveBeenCalled();
    const m = controller.model();
    expect(m.state).toBe("ready");
    expect(m.sections.flatMap((s) => s.rows).length).toBeGreaterThan(0);
  });

  it("asks the history of every row drawn with its revision and project, and shows them loading", async () => {
    const { controller, store, cards } = setup();
    controller.model();
    await flush();
    const m = controller.model();
    const asked = store.request.mock.calls[0]![0];
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((a) => a.rev === 7 && a.project === "Proj")).toBe(true);
    expect(new Set(asked.map((a) => a.id)).size).toBe(asked.length);
    expect(asked.length).toBeLessThanOrEqual(cards.length);
    expect(m.footer.loading).toMatch(/^Loading the state history of \d+ work item/);
  });

  it("does not ask again a history that failed", async () => {
    const { controller, store, histories, cards } = setup();
    for (const c of cards) histories.set(c.id, { state: "error", message: "x" });
    controller.model();
    await flush();
    controller.model();
    expect(store.request).not.toHaveBeenCalled();
  });

  it("uses the folds the user chose", async () => {
    const { controller, saved } = setup();
    controller.model();
    await flush();
    saved[FOLDS_KEY] = { inProgress: true };
    const m = controller.model();
    expect(m.sections.find((s) => s.id === "inProgress")?.folded).toBe(true);
  });
});

describe("TimelineController Whole team histories (022 FR-020)", () => {
  const world = worldOf("agile");
  const process = processModelOf("agile");
  const snapshot: TeamSnapshot = {
    state: "ready",
    people: PEOPLE.map((person) => ({
      person,
      itemIds: world.requirement.filter((id) => world.owner.get(id)?.id === person.id),
      waiting: [],
    })),
    items: new Map(world.all as unknown as Map<number, WorkItem>),
    pullRequests: new Map(),
    ci: new Map(),
    context: world.ctx,
  };
  const category = (id: number) => {
    const f = world.all.get(id)!.fields;
    return classify(process, String(f["System.WorkItemType"]), String(f["System.State"]));
  };
  const asked = (store: { request: { mock: { calls: unknown[][] } } }) =>
    store.request.mock.calls.flatMap((c) => (c[0] as HistoryItem[]).map((i) => i.id));

  it("reads the history of each colleague's Done item once, none of their other items", async () => {
    const team = teamOf("agile");
    const { controller, store, histories } = setup({
      current: () => ({
        list: { ...listOf("agile"), groups: [] },
        process,
        meId: "me",
        project: "Proj",
        item: () => undefined,
      }),
      people: {
        scope: () => "team",
        teams: () => [],
        people: () => [],
        members: () => [],
        membersState: () => "ready",
        loadMembers: vi.fn(),
      } as unknown as TimelineControllerDeps["people"],
      work: {
        request: vi.fn(),
        retry: vi.fn(),
        refresh: vi.fn(),
        snapshot,
      } as unknown as TimelineControllerDeps["work"],
      teams: async () => [team],
    });
    controller.model();
    await flush();
    controller.model();
    const ids = asked(store);
    const owned = snapshot.people.flatMap((p) => p.itemIds);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((id) => category(id) === "Completed")).toBe(true);
    expect(owned.some((id) => category(id) !== "Completed")).toBe(true);
    for (const id of ids)
      histories.set(id, { state: "ready", rev: snapshot.items.get(id)!.rev ?? 0, updates: [] });
    const before = store.request.mock.calls.length;
    controller.storeChanged("history");
    controller.model();
    await flush();
    expect(store.request.mock.calls.length).toBe(before);
  });
});

describe("TimelineController other iterations", () => {
  it("reads the chosen sprints that are not current once, and again on Refresh", async () => {
    const probe = teamOf("agile");
    const other: Sprint | undefined = probe.sprints.find((s) => s.id !== probe.current!.id);
    expect(other).toBeDefined();
    const { controller, otherIterations, store } = setup({}, [probe.current!.id, other!.id]);
    controller.model();
    await flush();
    expect(otherIterations).toHaveBeenCalledTimes(1);
    const groups = otherIterations.mock.calls[0]![0];
    expect(groups.map((g) => g.sprint.id)).toEqual([other!.id]);
    controller.storeChanged("history");
    controller.sourceChanged();
    await flush();
    expect(otherIterations).toHaveBeenCalledTimes(1);
    await controller.handle({ type: "refresh" });
    expect(store.refresh).toHaveBeenCalled();
    controller.storeChanged("iterations");
    await flush();
    expect(otherIterations).toHaveBeenCalledTimes(2);
  });

  it("a recolor redraws with the process of the moment: no reading, other iterations kept (014 T054)", async () => {
    const probe = teamOf("agile");
    const other = probe.sprints.find((s) => s.id !== probe.current!.id)!;
    const list = listOf("agile");
    const base = processModelOf("agile");
    const ids = new Set(allCards(list).map((c) => c.id));
    let process = base;
    const { controller, otherIterations, store, update } = setup(
      {
        current: () => ({
          list,
          process,
          meId: "me",
          project: "Proj",
          item: (id) =>
            ids.has(id) ? { id, rev: 7, fields: { "System.TeamProject": "Proj" } } : undefined,
        }),
      },
      [probe.current!.id, other.id],
    );
    controller.model();
    await flush();
    const colours = () =>
      new Set(
        controller
          .model()
          .sections.flatMap((s) => s.rows)
          .flatMap((r) => (r.label.ref.kind === "item" ? [r.label.ref.state.color] : []))
          .flatMap((c) => (c ? [c] : [])),
      );
    const before = colours();
    expect(before.size).toBeGreaterThan(0);
    const asked = () => new Set(store.request.mock.calls.flatMap((c) => c[0].map((x) => x.id)));
    const reads = { other: otherIterations.mock.calls.length, ids: asked() };
    process = {
      ...base,
      types: base.types.map((t) => ({
        ...t,
        states: t.states.map((st) => ({ ...st, color: "#010203", overridden: true as const })),
      })),
    };
    update.mockClear();
    const after = colours();
    expect([...after]).toEqual(["#010203"]);
    process = base;
    expect(colours()).toEqual(before);
    // Nothing new is asked (the history store skips what it holds), no other iteration read again.
    expect({ other: otherIterations.mock.calls.length, ids: asked() }).toEqual(reads);
  });

  it("clears the teams and reloads the list before the store reads again", async () => {
    const order: string[] = [];
    const clearTeams = vi.fn(() => void order.push("clear"));
    const reloadCurrent = vi.fn(() => void order.push("reload"));
    const { controller, store } = setup({ clearTeams, reloadCurrent });
    store.refresh.mockImplementation(() => void order.push("refresh"));
    await controller.handle({ type: "refresh" });
    expect(clearTeams).toHaveBeenCalledTimes(1);
    expect(reloadCurrent).toHaveBeenCalledTimes(1);
    expect(order.slice(0, 2)).toEqual(["clear", "refresh"]);
  });

  it("says it refreshes in the footer at once, until the reload ends", async () => {
    const { controller, update, histories, cards } = setup();
    for (const c of cards) histories.set(c.id, { state: "ready", rev: 7, updates: [] });
    controller.model();
    await flush();
    expect(controller.model().footer.loading).toBe("");
    update.mockClear();
    await controller.handle({ type: "refresh" });
    expect(update).toHaveBeenCalled();
    expect(controller.model().footer.loading).toBe(REFRESHING);
    controller.storeChanged("iterations");
    await flush();
    expect(controller.model().footer.loading).toBe("");
  });

  it("says it loads in the footer at once after a new iteration choice, until drawn (022 FR-014)", async () => {
    const { controller, update, histories, cards } = setup();
    for (const c of cards) histories.set(c.id, { state: "ready", rev: 7, updates: [] });
    controller.model();
    await flush();
    expect(controller.model().footer.loading).toBe("");
    update.mockClear();
    controller.storeChanged("iterations");
    expect(update).toHaveBeenCalled();
    expect(controller.model().footer.loading).toBe(REFRESHING);
    await flush();
    expect(controller.model().footer.loading).toBe("");
  });

  it("marks the model refreshing after Refresh until the reload ends", async () => {
    const { controller, histories, cards } = setup();
    for (const c of cards) histories.set(c.id, { state: "ready", rev: 7, updates: [] });
    controller.model();
    await flush();
    expect(controller.model().refreshing).toBeUndefined();
    await controller.handle({ type: "refresh" });
    expect(controller.model().refreshing).toBe(true);
    controller.storeChanged("iterations");
    await flush();
    expect(controller.model().refreshing).toBeUndefined();
  });

  it("marks the model refreshing at once after a project change", async () => {
    let project = "Proj";
    const list = listOf("agile");
    const process = processModelOf("agile");
    const { controller, update } = setup({
      current: () => ({ list, process, meId: "me", project, item: () => undefined }),
    });
    controller.model();
    await flush();
    controller.sourceChanged();
    expect(controller.model().refreshing).toBeUndefined();
    project = "Other";
    update.mockClear();
    controller.sourceChanged();
    expect(update).toHaveBeenCalled();
    expect(controller.model().refreshing).toBe(true);
    await flush();
    expect(controller.model().refreshing).toBeUndefined();
  });

  it("reads nothing more when only the current sprints are chosen", async () => {
    const { controller, otherIterations } = setup();
    controller.model();
    await flush();
    expect(otherIterations).not.toHaveBeenCalled();
  });
});

describe("TimelineController setOption (014 T032)", () => {
  afterEach(() => vi.useRealTimers());

  it("saves every option except the zoom at once", async () => {
    const { controller, saveOption } = setup();
    const options: TimelineOption[] = [
      { name: "density", value: "compact" },
      { name: "groupCompleted", value: false },
      { name: "eventsAlwaysVisible", value: true },
      { name: "showWeekends", value: true },
      { name: "showReviews", value: false },
      { name: "completionColour", value: "process" },
      { name: "zoomModifier", value: "shift" },
    ];
    for (const option of options) await controller.handle({ type: "setOption", option });
    expect(saveOption.mock.calls).toEqual(options.map((o) => [o.name, o.value]));
  });

  it("debounces the zoom and saves the last value", async () => {
    vi.useFakeTimers();
    const { controller, saveOption } = setup();
    await controller.handle({ type: "setOption", option: { name: "zoom", value: 150 } });
    vi.advanceTimersByTime(ZOOM_SAVE_DELAY_MS - 1);
    await controller.handle({ type: "setOption", option: { name: "zoom", value: 200 } });
    vi.advanceTimersByTime(ZOOM_SAVE_DELAY_MS - 1);
    expect(saveOption).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(saveOption).toHaveBeenCalledTimes(1);
    expect(saveOption).toHaveBeenCalledWith("zoom", 200);
  });

  it("takes the change of its own zoom write for an echo, and nothing else", async () => {
    vi.useFakeTimers();
    const { controller, view } = setup();
    await controller.handle({ type: "setOption", option: { name: "zoom", value: 150 } });
    view.zoom = 150;
    // Not written yet: a zoom change is somebody else's.
    expect(controller.isOwnZoomEcho({ zoom: true, others: false })).toBe(false);
    vi.advanceTimersByTime(ZOOM_SAVE_DELAY_MS);
    expect(controller.isOwnZoomEcho({ zoom: true, others: false })).toBe(true);
    expect(controller.isOwnZoomEcho({ zoom: true, others: true })).toBe(false);
    expect(controller.isOwnZoomEcho({ zoom: false, others: true })).toBe(false);
    view.zoom = 200;
    expect(controller.isOwnZoomEcho({ zoom: true, others: false })).toBe(false);
    view.zoom = 150;
    vi.advanceTimersByTime(OWN_WRITE_WINDOW_MS + 1);
    expect(controller.isOwnZoomEcho({ zoom: true, others: false })).toBe(false);
  });

  it("carries the view in the model, loading or ready", async () => {
    const { controller, view } = setup();
    view.density = "compact";
    expect(controller.model().view.density).toBe("compact");
    await flush();
    expect(controller.model()).toMatchObject({ state: "ready", view: { density: "compact" } });
  });

  it("groupCompleted off leaves DONE out", async () => {
    const { controller, view } = setup();
    controller.model();
    await flush();
    view.groupCompleted = false;
    expect(controller.model().sections.map((s) => s.id)).toEqual(["inProgress"]);
  });
});

describe("TimelineController messages", () => {
  it("routes chooseIterations to the store", async () => {
    const { controller, store } = setup();
    await controller.handle({ type: "chooseIterations", ids: ["a", "b"] });
    expect(store.chooseIterations).toHaveBeenCalledWith(["a", "b"]);
  });

  it("opens the item in the details panel", async () => {
    const { controller, openItem } = setup();
    await controller.handle({ type: "openItem", id: 42 });
    expect(openItem).toHaveBeenCalledWith(42);
  });

  it("toggles and saves a fold, and redraws", async () => {
    const { controller, saved, update } = setup();
    await controller.handle({ type: "fold", section: "done" });
    expect(saved[FOLDS_KEY]).toEqual({ done: !DEFAULT_FOLDED.done });
    await controller.handle({ type: "fold", section: "done" });
    expect(saved[FOLDS_KEY]).toEqual({ done: DEFAULT_FOLDED.done });
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("sets the folds of several sections at once", async () => {
    const { controller, saved, update } = setup();
    await controller.handle({
      type: "setFolds",
      sections: ["inProgress", "waiting"],
      folded: true,
    });
    expect(saved[FOLDS_KEY]).toEqual({ inProgress: true, waiting: true });
    await controller.handle({
      type: "setFolds",
      sections: ["waiting"],
      folded: false,
    });
    expect(saved[FOLDS_KEY]).toEqual({ inProgress: true, waiting: false });
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("toggles the fold of WAITING FOR REVIEW from its effective default", async () => {
    const waiting = known([review()], AS_OF);
    const open = setup({ facts: () => ({ branches: branchFacts(), reviews: { waiting } }) });
    await open.controller.handle({ type: "fold", section: "waiting" });
    expect(open.saved[FOLDS_KEY]).toEqual({ waiting: true });
    const none = setup();
    await none.controller.handle({ type: "fold", section: "waiting" });
    expect(none.saved[FOLDS_KEY]).toEqual({ waiting: false });
  });

  it("runs 009's checkout only for a review of the queue", async () => {
    const r = review();
    const checkout = vi.fn();
    const { controller } = setup({
      checkout,
      facts: () => ({
        branches: branchFacts(),
        reviews: { waiting: known([r], AS_OF) },
      }),
    });
    await controller.handle({ type: "checkout", key: "other/1" });
    expect(checkout).not.toHaveBeenCalled();
    await controller.handle({ type: "checkout", key: r.pr.key });
    expect(checkout).toHaveBeenCalledWith(r.pr.key);
  });

  it("redraws when a history arrives", async () => {
    const { controller, update } = setup();
    controller.storeChanged("history");
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe("TimelineController pull requests (014 T026)", () => {
  const answer = (over: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
    pullRequestId: 77,
    repository: { id: "Repo-1", name: "playground", project: { id: "p", name: "Proj" } },
    status: "active",
    title: "PR 77",
    createdBy: { id: "me", displayName: "Me" },
    creationDate: "2026-11-10T10:00:00Z",
    sourceRefName: "refs/heads/x",
    targetRefName: "refs/heads/main",
    lastMergeSourceCommit: { commitId: "c1" },
    reviewers: [{ id: "u2", displayName: "U2", vote: 10 }],
    ...over,
  });

  function withPr(opts: { status?: PullRequestAnswer["status"] } = {}) {
    const list = listOf("agile");
    const card = allCards(list).find((c) => c.rows.length > 0) ?? allCards(list)[0]!;
    card.pullRequestRefs = [{ repoId: "Repo-1", id: 77 }];
    const fact = pullRequest({ repoId: "Repo-1", id: 77, workItemIds: [card.rows[0]?.id ?? 0] });
    const a = answer({ status: opts.status ?? "active" });
    const openPr = vi.fn();
    const createPr = vi.fn();
    const s = setup({
      current: () => ({
        list,
        process: processModelOf("agile"),
        meId: "me",
        project: "Proj",
        item: (id) => ({ id, rev: 4, fields: { "System.TeamProject": "Proj" } }),
      }),
      facts: () => ({
        pullRequests: { mine: known([fact], "x"), linked: known({ [fact.key]: fact }, "x") },
        branches: branchFacts(),
      }),
      answer: () => a,
      openPr,
      createPr,
    });
    return { ...s, card, fact, a, openPr, createPr };
  }

  it("reads the PR history only under an expanded row, once, with the fingerprint", async () => {
    const { controller, store, card, saved, a } = withPr();
    controller.model();
    await flush();
    store.requestPrs.mockClear();
    saved[EXPANDED_KEY] = { [String(card.id)]: false };
    controller.model();
    expect(store.requestPrs).not.toHaveBeenCalled();
    saved[EXPANDED_KEY] = { [String(card.id)]: true };
    controller.model();
    expect(store.requestPrs).toHaveBeenCalledTimes(1);
    const ref = store.requestPrs.mock.calls[0]![0][0]!;
    expect(ref).toMatchObject({ key: "repo-1/77", id: 77, fp: prFingerprint(a), closed: false });
    expect(ref.fp).toBe("c1|u2:10|0");
  });

  it("does not ask a PR whose history is held at the same fingerprint, or failed", async () => {
    const { controller, store, card, saved, a } = withPr();
    controller.model();
    await flush();
    saved[EXPANDED_KEY] = { [String(card.id)]: true };
    store.prHistory.mockReturnValue({
      state: "ready",
      fp: prFingerprint(a),
      threads: [],
      iterations: [],
      builds: [],
    });
    store.requestPrs.mockClear();
    controller.model();
    expect(store.requestPrs).not.toHaveBeenCalled();
    store.prHistory.mockReturnValue({ state: "error", message: "x" });
    controller.model();
    expect(store.requestPrs).not.toHaveBeenCalled();
  });

  it("saves expansion per id; ids no longer listed are collapsed", async () => {
    const { controller, saved, update } = withPr();
    await controller.handle({ type: "expand", ids: ["1", "2"] });
    expect(saved[EXPANDED_KEY]).toEqual({ "1": true, "2": true });
    await controller.handle({ type: "expand", ids: ["2"] });
    expect(saved[EXPANDED_KEY]).toEqual({ "1": false, "2": true });
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("hover reads the commits and the linked task's updates, by the PR id key", async () => {
    const { controller, store, fact, card } = withPr();
    controller.model();
    await flush();
    store.request.mockClear();
    await controller.handle({ type: "hoverPr", key: "77" });
    expect(store.requestCommits).toHaveBeenCalledTimes(1);
    expect(store.requestCommits.mock.calls[0]![0]).toMatchObject({
      key: "repo-1/77",
      closed: false,
    });
    expect(store.request).toHaveBeenCalledWith([
      { id: fact.workItemIds[0], rev: 4, project: "Proj" },
    ]);
    expect(card.id).toBeGreaterThan(0);
    await controller.handle({ type: "hoverPr", key: "999" });
    expect(store.requestCommits).toHaveBeenCalledTimes(1);
  });

  it("with events always visible, asks commits and task updates once per PR for the rows drawn; off, nothing", async () => {
    const { controller, store, card, saved, view, fact } = withPr();
    controller.model();
    await flush();
    saved[EXPANDED_KEY] = { [String(card.id)]: true };
    saved[FOLDS_KEY] = { inProgress: false, done: false, waiting: false };
    controller.model();
    expect(store.requestCommits).not.toHaveBeenCalled();
    view.eventsAlwaysVisible = true;
    controller.model();
    expect(store.requestCommits).toHaveBeenCalledTimes(1);
    expect(store.requestCommits.mock.calls[0]![0]).toMatchObject({ key: "repo-1/77" });
    expect(store.request).toHaveBeenCalledWith([
      { id: fact.workItemIds[0], rev: 4, project: "Proj" },
    ]);
  });

  it("marks a closed PR as closed for the once-per-session rule", async () => {
    const { controller, store } = withPr({ status: "completed" });
    controller.model();
    await flush();
    await controller.handle({ type: "hoverPr", key: "77" });
    expect(store.requestCommits.mock.calls[0]![0].closed).toBe(true);
  });

  it("routes openPr and createPr", async () => {
    const { controller, openPr, createPr } = withPr();
    await controller.handle({ type: "openPr", key: "77" });
    expect(openPr).toHaveBeenCalledWith(
      expect.objectContaining({ id: 77, repoName: "playground" }),
    );
    await controller.handle({ type: "openPr", key: "5" });
    expect(openPr).toHaveBeenCalledTimes(1);
    await controller.handle({ type: "createPr", taskId: 12 });
    expect(createPr).toHaveBeenCalledWith(undefined);
  });
});

describe("TimelineController reviewed PRs (022 T007, SC-004)", () => {
  const reviewed = { pr: pullRequest({ id: 5 }), vote: 10, votedAt: "2026-11-02T10:00:00Z" };

  it("reads once for the axis start and hands the result to the model input", async () => {
    const read = vi.fn(async (_since: number) => [reviewed]);
    const { controller, team } = setup({ reviewed: read });
    controller.model();
    await flush();
    await flush();
    expect(read).toHaveBeenCalledTimes(1);
    const since = read.mock.calls[0]![0];
    expect(since).toBeLessThanOrEqual(Date.parse(`${team.current!.start}T00:00:00Z`));
    expect(inputOf(controller)?.reviewedByMe).toEqual([reviewed]);
  });

  it("makes no review read with showReviews off", async () => {
    const read = vi.fn(async (_since: number) => [reviewed]);
    const stop = vi.fn();
    const { controller, view } = setup({ reviewed: read, stopReviewed: stop });
    view.showReviews = false;
    controller.model();
    await flush();
    await flush();
    expect(read).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalled();
    expect(inputOf(controller)?.reviewedByMe).toBeUndefined();
  });

  it("hands the sidebar's review clock settings to the model input", async () => {
    const { controller } = setup({ reviewOverdueDays: () => 3, reviewDueSoonHours: () => 4 });
    controller.model();
    await flush();
    expect(inputOf(controller)).toMatchObject({ reviewOverdueDays: 3, reviewDueSoonHours: 4 });
    const none = setup();
    none.controller.model();
    await flush();
    expect(inputOf(none.controller)?.reviewOverdueDays).toBeUndefined();
  });

  it("a failed or unknown read gives no reviewed PRs", async () => {
    const { controller } = setup({ reviewed: async () => undefined });
    controller.model();
    await flush();
    await flush();
    expect(inputOf(controller)?.reviewedByMe).toBeUndefined();
  });
});

const inputOf = (c: TimelineController) =>
  (
    c as unknown as {
      input():
        | { reviewedByMe?: unknown; reviewOverdueDays?: number; reviewDueSoonHours?: number }
        | undefined;
    }
  ).input();
