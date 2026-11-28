import { describe, expect, it, vi } from "vitest";
import { listOf } from "../../test/support/myWorkFixtures";
import { processModelOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import { allCards } from "./sidebarFacts";
import type { WorkItem } from "../core/myWork/model";
import { branchFacts } from "../core/sidebar/testing/facts";
import type { Sprint, SprintGroup, Team } from "../core/sprints/model";
import { DEFAULT_FOLDED } from "../core/timeline/sections";
import { TimelineController, FOLDS_KEY, type TimelineControllerDeps } from "./timelineController";
import type { History, HistoryItem } from "./timelineStore";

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
  };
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
    settings: () => ({ showWeekends: false, dimCompleted: true }),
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
  return { controller, store, update, openItem, otherIterations, histories, saved, team, cards };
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

  it("reads nothing more when only the current sprints are chosen", async () => {
    const { controller, otherIterations } = setup();
    controller.model();
    await flush();
    expect(otherIterations).not.toHaveBeenCalled();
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

  it("redraws when a history arrives", async () => {
    const { controller, update } = setup();
    controller.storeChanged("history");
    expect(update).toHaveBeenCalledTimes(1);
  });
});
