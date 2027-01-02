import type { ProjectCapacity } from "../core/planner/people/settings";
// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (034)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Emitter } from "../core/emitter";
import type { CalendarState } from "../store/calendarStore";
import type { CapacityData, PlanSnapshot, PlannerHostMessage } from "../webview/plannerProtocol";
import type { PlannerState } from "../store/plannerStore";
import {
  dialogOwner,
  isWrite,
  PlannerPanel,
  plannerFeatureHandler,
  plannerFooter,
  type PlannerPanelDeps,
  type PlannerPanelLike,
} from "./plannerPanel";

class FakePanel implements PlannerPanelLike {
  visible = true;
  disposed = false;
  revealed = 0;
  posted: PlannerHostMessage[] = [];
  private received: ((m: unknown) => void)[] = [];
  private viewState: ((v: unknown) => void)[] = [];
  private disposeListeners: (() => void)[] = [];
  readonly webview = {
    postMessage: (m: PlannerHostMessage) => {
      this.posted.push(m);
      return true;
    },
    onDidReceiveMessage: (l: (m: unknown) => void) => {
      this.received.push(l);
      return { dispose: () => undefined };
    },
  };
  onDidChangeViewState = (l: (v: unknown) => void) => {
    this.viewState.push(l);
    return { dispose: () => undefined };
  };
  onDidDispose = (l: () => void) => {
    this.disposeListeners.push(l);
    return { dispose: () => undefined };
  };
  reveal(): void {
    this.revealed++;
  }
  dispose(): void {
    this.disposed = true;
    for (const l of this.disposeListeners) l();
  }
  post(m: unknown): void {
    for (const l of this.received) l(m);
  }
  show(visible: boolean): void {
    this.visible = visible;
    for (const l of this.viewState) l(undefined);
  }
}

const plan = (ids: number[]): PlanSnapshot => ({
  levels: { requirement: { id: "r", name: "PBI", rank: 1, types: ["PBI"] }, portfolio: [] },
  cadences: [],
  items: ids.map((id) => ({
    id,
    rev: 1,
    title: `Item ${String(id)}`,
    type: "PBI",
    category: "Proposed" as const,
    level: "requirement" as const,
    lane: "A",
    iterationPath: "p",
    tone: "new" as const,
    badges: [],
  })),
});

function setup(
  state: { plan?: PlanSnapshot; loading?: boolean } = {},
  show?: PlannerPanelDeps["show"],
) {
  const panels: FakePanel[] = [];
  const onMessage = vi.fn();
  const notice = vi.fn();
  const onLocked = vi.fn();
  const s = { loading: false, ...state };
  const capacity: { value: CapacityData | undefined } = { value: undefined };
  const panel = new PlannerPanel({
    createPanel: () => {
      const p = new FakePanel();
      panels.push(p);
      return p;
    },
    plan: () => s.plan,
    loading: () => s.loading,
    error: () => undefined,
    capacity: () => capacity.value,
    lockAfterMinutes: () => 5,
    onMessage,
    onLocked,
    notice,
    ...(show ? { show } : {}),
  });
  return { panel, panels, onMessage, onLocked, notice, s, capacity };
}
const types = (p: FakePanel) => p.posted.map((m) => m.type);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("PlannerPanel", () => {
  it("opens one tab and brings it forward", () => {
    const { panel, panels } = setup();
    panel.open();
    panel.open();
    expect(panels).toHaveLength(1);
    expect(panels[0]?.revealed).toBe(1);
  });

  it("answers ready with the lock state, loading and the plan", () => {
    const { panel, panels } = setup({ plan: plan([1]) });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(types(panels[0] as FakePanel)).toEqual(["lockState", "loading", "model"]);
    expect(panels[0]?.posted[0]).toEqual({ type: "lockState", locked: true });
  });

  it("posts the capacity with the plan when held, and alone on sendCapacity (035)", () => {
    const { panel, panels, capacity } = setup({ plan: plan([1]) });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(types(panels[0] as FakePanel)).not.toContain("capacity");
    capacity.value = { availability: [], loads: [], velocity: [], activities: ["Design"] };
    panel.sendCapacity();
    expect(panels[0]?.posted.at(-1)).toMatchObject({ type: "capacity", activities: ["Design"] });
    panel.update();
    expect(types(panels[0] as FakePanel).filter((t) => t === "capacity")).toHaveLength(2);
  });

  it("tells the page when the capacity read runs, with the plan too (035)", () => {
    const busy = { value: false };
    const panels: FakePanel[] = [];
    const panel = new PlannerPanel({
      createPanel: () => {
        const p = new FakePanel();
        panels.push(p);
        return p;
      },
      plan: () => plan([1]),
      loading: () => false,
      error: () => undefined,
      capacityLoading: () => busy.value,
      lockAfterMinutes: () => 5,
    });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(types(panels[0] as FakePanel)).not.toContain("capacityLoading");
    busy.value = true;
    panel.sendCapacityLoading();
    expect(panels[0]?.posted.at(-1)).toEqual({ type: "capacityLoading", loading: true });
    panel.update();
    expect(types(panels[0] as FakePanel).filter((t) => t === "capacityLoading")).toHaveLength(2);
    busy.value = false;
    panel.sendCapacityLoading();
    expect(panels[0]?.posted.at(-1)).toEqual({ type: "capacityLoading", loading: false });
  });

  it("ignores invalid messages", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    panels[0]?.post({ type: "drop", id: "x" });
    panels[0]?.post("nope");
    expect(onMessage).not.toHaveBeenCalled();
  });

  it("routes a message that is not a write, locked or not", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    panels[0]?.post({ type: "refresh" });
    expect(onMessage).toHaveBeenCalledWith({ type: "refresh" });
  });

  it("refuses every write while locked", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    panels[0]?.post({ type: "ready" });
    panels[0]?.post({ type: "drop", id: 5, lane: "a", day: 3 });
    panels[0]?.post({ type: "confirmMove" });
    panels[0]?.post({ type: "undo", group: "g" });
    panels[0]?.post({ type: "syncDates" });
    panels[0]?.post({ type: "confirmSync" });
    expect(onMessage).not.toHaveBeenCalled();
    expect(panels[0]?.posted.filter((m) => m.type === "lockState")).toHaveLength(6);
    panels[0]?.post({ type: "cancelSync" }); // stopping is never refused
    expect(onMessage).toHaveBeenCalledWith({ type: "cancelSync" });
  });

  it("unlocks, lets writes through and locks after the idle minutes", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    panels[0]?.post({ type: "ready" });
    panels[0]?.post({ type: "unlock" });
    expect(panels[0]?.posted.at(-1)).toEqual({
      type: "lockState",
      locked: false,
      remainingMinutes: 5,
    });
    panels[0]?.post({ type: "drop", id: 5, lane: "a", day: 3 });
    expect(onMessage).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(4 * 60_000);
    expect(panel.locked).toBe(false);
    panels[0]?.post({ type: "drop", id: 5, lane: "a", day: 4 }); // restarts the countdown
    vi.advanceTimersByTime(4 * 60_000);
    expect(panel.locked).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(panel.locked).toBe(true);
    expect(panels[0]?.posted.at(-1)).toEqual({ type: "lockState", locked: true });
  });

  it("takes the sprint dialog messages only while unlocked, and cancelling always (040)", () => {
    const { panel, panels, onMessage } = setup();
    panel.open();
    panels[0]?.post({ type: "ready" });
    const open = { type: "openSprints", cadence: "k", start: 9 };
    const create = { type: "createSprints", drafts: [{ iterations: [{ name: "S 2" }] }] };
    panels[0]?.post(open);
    panels[0]?.post(create);
    expect(onMessage).not.toHaveBeenCalled();
    panels[0]?.post({ type: "cancelSprints" });
    panels[0]?.post({ type: "unlock" });
    panels[0]?.post(open);
    panels[0]?.post(create);
    expect(onMessage.mock.calls.map(([m]) => (m as { type: string }).type)).toEqual([
      "cancelSprints",
      "openSprints",
      "createSprints",
    ]);
  });

  const locks = (p: FakePanel | undefined) => p?.posted.filter((m) => m.type === "lockState");

  it("posts the minutes left after a use and at each change of minute", () => {
    const { panel, panels } = setup();
    panel.open();
    panels[0]?.post({ type: "ready" });
    panels[0]?.post({ type: "unlock" });
    vi.advanceTimersByTime(90_000);
    expect(locks(panels[0])?.at(-1)).toMatchObject({ remainingMinutes: 4 });
    panels[0]?.post({ type: "confirmSync" });
    expect(locks(panels[0])?.at(-1)).toMatchObject({ remainingMinutes: 5 });
    const count = locks(panels[0])?.length ?? 0;
    vi.advanceTimersByTime(59_999);
    expect(locks(panels[0])).toHaveLength(count);
    vi.advanceTimersByTime(1);
    expect(locks(panels[0])?.at(-1)).toMatchObject({ remainingMinutes: 4 });
    vi.advanceTimersByTime(4 * 60_000);
    expect(
      locks(panels[0])
        ?.slice(count)
        .map((m) => ("remainingMinutes" in m ? m.remainingMinutes : 0)),
    ).toEqual([4, 3, 2, 1, 0]);
    expect(panel.locked).toBe(true);
  });

  it("restarts the idle time for every write", () => {
    const writes = [
      { type: "confirmMove" },
      { type: "undo", group: "g" },
      { type: "syncDates" },
      { type: "confirmSync" },
    ];
    for (const write of writes) {
      const { panel, panels, onMessage } = setup();
      panel.open();
      panels[0]?.post({ type: "unlock" });
      vi.advanceTimersByTime(4 * 60_000);
      panels[0]?.post(write);
      expect(onMessage).toHaveBeenCalledWith(write);
      vi.advanceTimersByTime(4 * 60_000);
      expect(panel.locked).toBe(false);
      panel.dispose();
    }
  });

  const shared = {
    type: "writeShared",
    seq: 1,
    edits: { hours: {}, daysOff: {}, join: [], leave: [] },
    base: {},
  };
  const unlocked = () => {
    const t = setup();
    t.panel.open();
    t.panels[0]?.post({ type: "ready" });
    t.panels[0]?.post({ type: "unlock" });
    return t;
  };

  it("locks when hidden and takes only the waiting capacity edit, for 2 s (059/FR-008)", () => {
    const { panel, panels, onMessage } = unlocked();
    panels[0]?.show(false);
    expect(panel.locked).toBe(true);
    panels[0]?.post({ type: "confirmMove" });
    panels[0]?.post({ type: "undo", group: "g" });
    expect(onMessage).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1999);
    panels[0]?.post(shared);
    expect(onMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ seq: 1 }));
    expect(panel.locked).toBe(true);
    vi.advanceTimersByTime(1);
    panels[0]?.post(shared);
    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("takes the waiting capacity edit after the tab closed", () => {
    const { panel, panels, onMessage } = unlocked();
    panels[0]?.dispose();
    expect(panel.locked).toBe(true);
    panels[0]?.post(shared);
    expect(onMessage).toHaveBeenCalledTimes(1);
  });

  it("takes no capacity edit when hidden locked, after Done, or from a new page", () => {
    const hiddenLocked = unlocked();
    hiddenLocked.panels[0]?.post({ type: "lock" });
    hiddenLocked.panels[0]?.show(false);
    hiddenLocked.panels[0]?.post(shared);
    expect(hiddenLocked.onMessage).not.toHaveBeenCalled();

    const back = unlocked();
    back.panels[0]?.show(false);
    back.panels[0]?.show(true);
    back.panels[0]?.post({ type: "ready" });
    expect(back.panels[0]?.posted.filter((m) => m.type === "lockState").at(-1)).toMatchObject({
      locked: true,
    });
    back.panels[0]?.post(shared);
    expect(back.onMessage).not.toHaveBeenCalled();
  });

  it("calls onLocked once for each change from unlocked to locked", () => {
    const { panels, onLocked } = unlocked();
    panels[0]?.post({ type: "lock" });
    panels[0]?.post({ type: "lock" });
    panels[0]?.show(false);
    expect(onLocked).toHaveBeenCalledTimes(1);
    panels[0]?.show(true);
    panels[0]?.post({ type: "unlock" });
    vi.advanceTimersByTime(5 * 60_000);
    expect(onLocked).toHaveBeenCalledTimes(2);
    panels[0]?.post({ type: "unlock" });
    panels[0]?.show(false);
    panels[0]?.dispose();
    expect(onLocked).toHaveBeenCalledTimes(3);
  });

  it("cancels the shared writer's dialog only for the panel that asked (059/FR-010)", () => {
    const writer = { busy: false, cancel: vi.fn() };
    const owner = dialogOwner<string>(writer);
    owner.asked("release");
    writer.busy = true; // its dialog waits
    owner.asked("capacity"); // refused by the writer
    expect(owner.current).toBe("release");
    owner.locked("capacity");
    expect(writer.cancel).not.toHaveBeenCalled();
    owner.locked("release");
    expect(writer.cancel).toHaveBeenCalledOnce();
  });

  it("is locked after being hidden, and posts nothing then", () => {
    const { panel, panels } = setup();
    panel.open();
    panels[0]?.post({ type: "ready" });
    panels[0]?.post({ type: "unlock" });
    panels[0]?.show(false);
    const count = panels[0]?.posted.length ?? 0;
    expect(panel.locked).toBe(true);
    vi.advanceTimersByTime(5 * 60_000);
    expect(panel.locked).toBe(true);
    expect(panels[0]?.posted).toHaveLength(count);
  });

  it("locks at once on lock and when the tab closes", () => {
    const { panel, panels } = setup();
    panel.open();
    panels[0]?.post({ type: "unlock" });
    panels[0]?.post({ type: "lock" });
    expect(panel.locked).toBe(true);
    panels[0]?.post({ type: "unlock" });
    panels[0]?.dispose();
    expect(panel.locked).toBe(true);
    expect(panel.isOpen).toBe(false);
  });

  it("fires visibility and drops ready when hidden", () => {
    const { panel, panels } = setup();
    const seen: boolean[] = [];
    panel.onDidChangeVisible((v) => seen.push(v));
    panel.open();
    panels[0]?.post({ type: "ready" });
    panels[0]?.show(false);
    panel.update();
    expect(seen).toEqual([true, false]);
    expect(types(panels[0] as FakePanel)).not.toContain("model");
  });

  it("says when an item asked for is not on the board (042/FR-016)", () => {
    const { panel, panels, notice } = setup({ plan: plan([1]) });
    panel.open(99);
    panels[0]?.post({ type: "ready" });
    expect(notice).toHaveBeenCalledWith("Work item 99 is not on the planner's board.");
  });

  const target = { id: 2, iterationPath: "P\\R2", removed: false, planned: true, owned: true };
  const shows = (s: { plan?: PlanSnapshot }, over: Partial<typeof target> = {}) => ({
    readTarget: vi.fn(async () => ({ ...target, ...over })),
    releaseFor: vi.fn(() => ({ kind: "node" as const, path: "P\\R2" })),
    chooseRelease: vi.fn(async () => {
      s.plan = plan([2]);
    }),
  });

  it("sends focus for an item the plan draws, with no read (042/FR-015)", () => {
    const show = shows({});
    const { panel, panels } = setup({ plan: plan([1]) }, show);
    panel.open();
    panels[0]?.post({ type: "ready" });
    panel.open(1);
    expect(panels[0]?.posted.at(-1)).toEqual({ type: "focus", id: 1, chain: true });
    expect(show.readTarget).not.toHaveBeenCalled();
  });

  it("changes the release, then sends focus on the item that stands for the one asked", async () => {
    const state: { plan?: PlanSnapshot } = { plan: plan([1]) };
    const show: ReturnType<typeof shows> = {
      ...shows(state),
      chooseRelease: vi.fn(async () => void (made.s.plan = plan([2]))),
    };
    const made = setup(state, show);
    made.panel.open(7); // a task of 2
    made.panels[0]?.post({ type: "ready" });
    await vi.runAllTimersAsync();
    expect(show.chooseRelease).toHaveBeenCalledWith({ kind: "node", path: "P\\R2" });
    expect(made.panels[0]?.posted.at(-1)).toEqual({ type: "focus", id: 2, chain: true });
    expect(made.notice).not.toHaveBeenCalled();
  });

  it("keeps the release for a Removed item and says why", async () => {
    const show = shows({}, { removed: true });
    const { panel, panels, notice } = setup({ plan: plan([1]) }, show);
    panel.open(2);
    panels[0]?.post({ type: "ready" });
    await vi.runAllTimersAsync();
    expect(show.chooseRelease).not.toHaveBeenCalled();
    expect(notice).toHaveBeenCalledWith(
      "Work item 2 is not on the planner's board: it is Removed.",
    );
  });

  it("stays quiet for an item on the board and waits for a running load", () => {
    const { panel, panels, notice, s } = setup({ plan: plan([1]), loading: true });
    panel.open(1);
    panels[0]?.post({ type: "ready" });
    expect(notice).not.toHaveBeenCalled();
    s.loading = false;
    panel.update();
    expect(notice).not.toHaveBeenCalled();
    panel.open(2);
    expect(notice).toHaveBeenCalledWith("Work item 2 is not on the planner's board.");
  });
});

describe("plan messages", () => {
  it("sends the plan with its footer on ready", () => {
    const panels: FakePanel[] = [];
    const panel = new PlannerPanel({
      createPanel: () => {
        const p = new FakePanel();
        panels.push(p);
        return p;
      },
      plan: () => plan([1]),
      loading: () => false,
      footer: () => "R \u00b7 1 item",
      error: () => undefined,
      lockAfterMinutes: () => 5,
    });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(panels[0]?.posted.at(-1)).toMatchObject({
      type: "model",
      model: { footer: "R \u00b7 1 item" },
    });
  });
});

describe("plan message extras", () => {
  it("carries the working hours of the Now line", () => {
    const panels: FakePanel[] = [];
    const panel = new PlannerPanel({
      createPanel: () => {
        const p = new FakePanel();
        panels.push(p);
        return p;
      },
      plan: () => plan([1]),
      loading: () => false,
      workingHours: () => ({ start: 480, end: 960 }),
      error: () => undefined,
      lockAfterMinutes: () => 5,
    });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(panels[0]?.posted.at(-1)).toMatchObject({
      type: "model",
      model: { workingHours: { start: 480, end: 960 } },
    });
  });

  it("carries the release in words, the saved options and the Epic colours", () => {
    const panels: FakePanel[] = [];
    const panel = new PlannerPanel({
      createPanel: () => {
        const p = new FakePanel();
        panels.push(p);
        return p;
      },
      plan: () => ({ ...plan([1]), release: { kind: "node", path: "P\\Release 1" } }),
      loading: () => false,
      options: () => ({
        colourByEpic: true,
        hideTitlePrefixes: false,
        refreshOnReturn: true,
        genericLinks: false,
        filterArrows: "resting",
      }),
      epicColours: () => ({ "10": "#ff0000" }),
      workEndsBy: () => 20_000,
      unread: () => [{ team: "C", reason: "Not a team of this project." }],
      error: () => undefined,
      lockAfterMinutes: () => 5,
    });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(panels[0]?.posted.at(-1)).toMatchObject({
      type: "model",
      model: {
        releaseLabel: "Release 1",
        options: { colourByEpic: true, hideTitlePrefixes: false, refreshOnReturn: true },
        epicColours: { "10": "#ff0000" },
        workEndsBy: 20_000,
        unread: [{ team: "C", reason: "Not a team of this project." }],
      },
    });
  });

  it("leaves them out when there is nothing to say", () => {
    const { panel, panels } = setup({ plan: plan([1]) });
    panel.open();
    panels[0]?.post({ type: "ready" });
    const message = panels[0]?.posted.at(-1) as { model: Record<string, unknown> };
    expect(Object.keys(message.model)).toEqual(["plan"]);
  });
});

describe("plannerFooter", () => {
  const loaded = {
    loading: false,
    unread: [{ team: "C", reason: "Not a team of this project." }],
    plan: {
      release: { kind: "node", path: "P\\Release 1" },
      teams: ["A", "B"],
      snapshot: plan([1, 2]),
    },
  } as unknown as PlannerState;

  it("says what loads and what was left out", () => {
    expect(plannerFooter(loaded)).toBe(
      "Release 1 \u00b7 2 items \u00b7 A, B. Not read: C (Not a team of this project.)",
    );
  });

  it("is empty with nothing to say", () => {
    expect(plannerFooter({ loading: false, unread: [] })).toBeUndefined();
  });

  it("names a date range", () => {
    const s = {
      loading: false,
      unread: [],
      plan: { release: { kind: "range", start: 0, end: 30 }, teams: [], snapshot: plan([]) },
    } as unknown as PlannerState;
    expect(plannerFooter(s)).toBe("1970-01-01 to 1970-01-31 \u00b7 0 items");
  });
});

describe("release messages (041)", () => {
  const choices = { target: "P\\R2", parts: { 3: { join: 9 }, 4: "itself" } };

  it("refuses a target and a confirm while locked; cancel always goes through", () => {
    const { panel, panels, onMessage } = setup({ plan: plan([1]) });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(panel.use()).toBe(false);
    panels[0]?.post({ type: "releaseTarget", path: "P\\R2" });
    panels[0]?.post({ type: "confirmRelease", choices, signature: "s" });
    panels[0]?.post({ type: "cancelRelease" });
    panels[0]?.post({ type: "retryRelease" });
    expect(onMessage.mock.calls).toEqual([[{ type: "cancelRelease" }]]);
    panels[0]?.post({ type: "unlock" });
    expect(panel.use()).toBe(true);
    panels[0]?.post({ type: "confirmRelease", choices, signature: "s" });
    expect(onMessage).toHaveBeenLastCalledWith({
      type: "confirmRelease",
      choices,
      signature: "s",
    });
  });
});

describe("plannerFeatureHandler", () => {
  function handler(pick?: unknown) {
    const store = {
      state: {
        loading: false,
        unread: [],
        plan: {
          release: { kind: "node", path: "a" },
          releases: [{ path: "a", name: "a", depth: 0 }],
          model: { range: { start: 1, end: 9 } },
        },
      },
      chooseRelease: vi.fn(),
      setOptions: vi.fn(),
      refresh: vi.fn(),
      setCapacityNeeded: vi.fn(),
    };
    const pickRelease = vi.fn(async () => pick as never);
    const setEpicColour = vi.fn();
    const openItem = vi.fn();
    const run = plannerFeatureHandler({
      store: store as never,
      pickRelease,
      setEpicColour,
      openItem,
    });
    return { run, store, pickRelease, setEpicColour, openItem };
  }

  it("tells the store when People or the drawer is shown (035)", async () => {
    const h = handler();
    await h.run({ type: "capacityNeeded", visible: true });
    expect(h.store.setCapacityNeeded).toHaveBeenCalledWith(true);
  });

  describe("capacitySettings (035/FR-005)", () => {
    const value: ProjectCapacity = {
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    };
    function run(reason?: string, fail = false) {
      const post = vi.fn();
      const saveCapacity = vi.fn(async () => {
        if (fail) throw new Error("denied");
      });
      const handle = plannerFeatureHandler({
        store: { state: {}, checkCapacity: vi.fn(async () => reason) } as never,
        pickRelease: () => Promise.resolve(undefined),
        setEpicColour: () => undefined,
        openItem: () => undefined,
        saveCapacity,
        post,
      });
      return { handle, post, saveCapacity };
    }

    it("saves and says so", async () => {
      const t = run();
      await t.handle({ type: "capacitySettings", value });
      expect(t.saveCapacity).toHaveBeenCalledWith(value);
      expect(t.post).toHaveBeenCalledWith({ type: "capacitySettingsResult", ok: true });
    });

    it("refuses with the reason and writes nothing", async () => {
      const t = run("not a number field");
      await t.handle({ type: "capacitySettings", value });
      expect(t.saveCapacity).not.toHaveBeenCalled();
      expect(t.post).toHaveBeenCalledWith({
        type: "capacitySettingsResult",
        ok: false,
        reason: "not a number field",
      });
    });

    it("reports a failed write", async () => {
      const t = run(undefined, true);
      await t.handle({ type: "capacitySettings", value });
      expect(t.post).toHaveBeenCalledWith({
        type: "capacitySettingsResult",
        ok: false,
        reason: "denied",
      });
    });
  });

  describe("Shared capacity messages (045)", () => {
    const shared = () => ({
      data: vi.fn(async () => undefined),
      write: vi.fn(async () => undefined),
      owns: vi.fn((id: string) => id === "cap"),
      undo: vi.fn(async () => undefined),
    });
    const setup = () => {
      const sh = shared();
      const writer = { undo: vi.fn(async () => undefined) };
      const run = plannerFeatureHandler({
        store: { state: {} } as never,
        pickRelease: () => Promise.resolve(undefined),
        setEpicColour: () => undefined,
        openItem: () => undefined,
        shared: sh,
        writer: writer as never,
      });
      return { run, sh, writer };
    };
    const edits = { hours: {}, daysOff: {}, join: [], leave: [] };

    it("routes the screen's messages to the shared handler", async () => {
      const t = setup();
      await t.run({ type: "sharedNeeded" });
      await t.run({ type: "writeShared", seq: 3, edits, base: {} });
      expect(t.sh.data).toHaveBeenCalled();
      expect(t.sh.write).toHaveBeenCalledWith(3, edits, {});
    });

    it("undoes a capacity group through the shared handler, a work item group through the writer", async () => {
      const t = setup();
      await t.run({ type: "undo", group: "cap" });
      await t.run({ type: "undo", group: "wi" });
      expect(t.sh.undo).toHaveBeenCalledWith("cap");
      expect(t.writer.undo).toHaveBeenCalledTimes(1);
      expect(t.writer.undo).toHaveBeenCalledWith("wi");
    });

    it("ignores them when there is no shared handler", async () => {
      const run = plannerFeatureHandler({
        store: { state: {} } as never,
        pickRelease: () => Promise.resolve(undefined),
        setEpicColour: () => undefined,
        openItem: () => undefined,
      });
      await expect(run({ type: "writeShared", seq: 1, edits, base: {} })).resolves.toBeUndefined();
    });

    it("a shared write is a use of the lock: refused while locked", () => {
      expect(isWrite({ type: "writeShared", seq: 1, edits, base: {} })).toBe(true);
    });
  });

  it("refresh asks the store to read again (the plan and the capacity)", async () => {
    const refresh = vi.fn(async () => undefined);
    const handle = plannerFeatureHandler({
      store: { state: {}, refresh } as never,
      pickRelease: () => Promise.resolve(undefined),
      setEpicColour: () => undefined,
      openItem: () => undefined,
    });
    await handle({ type: "refresh" });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("activityUnmatched: answers the count of the draft rules with the same sequence number (035/FR-011)", async () => {
    const post = vi.fn();
    const unmatchedFor = vi.fn(async () => 7);
    const handle = plannerFeatureHandler({
      store: { state: {}, unmatchedFor } as never,
      pickRelease: () => Promise.resolve(undefined),
      setEpicColour: () => undefined,
      openItem: () => undefined,
      post,
    });
    const rules = [{ source: "tag" as const, value: "ui" }];
    await handle({ type: "activityUnmatched", seq: 4, rules });
    expect(unmatchedFor).toHaveBeenCalledWith(rules);
    expect(post).toHaveBeenCalledWith({ type: "activityUnmatched", seq: 4, unmatched: 7 });
  });

  describe("ruleValues (035/FR-020)", () => {
    function run(read: () => Promise<string[]>) {
      const post = vi.fn();
      const ruleValues = vi.fn(read);
      const handle = plannerFeatureHandler({
        store: { state: {}, ruleValues } as never,
        pickRelease: () => Promise.resolve(undefined),
        setEpicColour: () => undefined,
        openItem: () => undefined,
        post,
      });
      return { handle, post, ruleValues };
    }

    it("answers with the values of the source", async () => {
      const t = run(async () => ["a", "b"]);
      await t.handle({ type: "ruleValues", source: "field", field: "Custom.X" });
      expect(t.ruleValues).toHaveBeenCalledWith("field", "Custom.X");
      expect(t.post).toHaveBeenCalledWith({
        type: "ruleValues",
        source: "field",
        field: "Custom.X",
        values: ["a", "b"],
      });
    });

    it("answers with the error when the read fails", async () => {
      const t = run(async () => {
        throw new Error("TF400813");
      });
      await t.handle({ type: "ruleValues", source: "tag" });
      expect(t.post).toHaveBeenCalledWith({
        type: "ruleValues",
        source: "tag",
        error: "TF400813",
      });
    });
  });

  it("refreshes", async () => {
    const h = handler();
    await h.run({ type: "refresh" });
    expect(h.store.refresh).toHaveBeenCalled();
  });

  it("chooses a release from the menu, and keeps the old one on cancel", async () => {
    const chosen = { kind: "range", start: 1, end: 9 };
    const h = handler(chosen);
    await h.run({ type: "chooseRelease" });
    expect(h.pickRelease).toHaveBeenCalledWith(
      h.store.state.plan.releases,
      { kind: "node", path: "a" },
      { start: 1, end: 9 },
    );
    expect(h.store.chooseRelease).toHaveBeenCalledWith(chosen);
    const c = handler(undefined);
    await c.run({ type: "chooseRelease" });
    expect(c.store.chooseRelease).not.toHaveBeenCalled();
  });

  it("saves the options by name", async () => {
    const h = handler();
    await h.run({
      type: "setOptions",
      options: [
        { name: "colourByEpic", value: false },
        { name: "levels", value: { cardId: "c", groupId: null } },
      ],
    });
    expect(h.store.setOptions).toHaveBeenCalledWith({
      colourByEpic: false,
      levels: { cardId: "c", groupId: null },
    });
  });

  it("passes the colour and the item on", async () => {
    const h = handler();
    await h.run({ type: "setEpicColour", id: 4, colour: "#fff" });
    await h.run({ type: "openItem", id: 7 });
    expect(h.setEpicColour).toHaveBeenCalledWith(4, "#fff");
    expect(h.openItem).toHaveBeenCalledWith(7);
  });
});

describe("link messages (034)", () => {
  const item = (id: number, extra: Record<string, unknown> = {}) => ({
    id,
    level: "requirement",
    open: true,
    outside: false,
    predecessorIds: [],
    successorIds: [],
    ...extra,
  });
  function linkHandler(items: unknown[]) {
    const post = vi.fn();
    const writer = {
      drop: vi.fn(),
      confirm: vi.fn(),
      cancel: vi.fn(),
      undo: vi.fn(),
      writeLink: vi.fn(() => Promise.resolve()),
    };
    const handle = plannerFeatureHandler({
      store: { state: { loading: false, unread: [], plan: { model: { items } } } } as never,
      pickRelease: () => Promise.resolve(undefined),
      setEpicColour: () => undefined,
      openItem: () => undefined,
      writer: writer as never,
      post,
    });
    return { handle, post, writer };
  }

  it("answers a drop with the offers of the loaded plan, writing nothing", async () => {
    const { handle, post, writer } = linkHandler([item(1), item(2)]);
    await handle({ type: "linkDrop", from: 1, to: 2 });
    const sent = post.mock.calls[0]?.[0];
    expect(sent).toMatchObject({ type: "linkOffers", from: 1, to: 2 });
    expect(sent.offers).toHaveLength(5);
    expect(writer.writeLink).not.toHaveBeenCalled();
  });

  it("refuses a drop on a card outside the plan with an error", async () => {
    const { handle, post } = linkHandler([item(1), item(2, { level: "feature" })]);
    await handle({ type: "linkDrop", from: 1, to: 2 });
    expect(post).toHaveBeenCalledWith({ type: "linkOffers", from: 1, to: 2, offers: null });
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: "error" }));
  });

  it("writes a new link, then closes the card", async () => {
    const { handle, post, writer } = linkHandler([item(1), item(2)]);
    await handle({ type: "linkWrite", link: { kind: "dependency", first: 1, then: 2 } });
    expect(writer.writeLink).toHaveBeenCalledWith({
      patched: 2,
      add: { kind: "dependency", first: 1, then: 2 },
    });
    expect(post).toHaveBeenLastCalledWith({ type: "linkOffers", from: 1, to: 2, offers: null });
  });

  it("converts an existing link of another kind on the pair", async () => {
    const { handle, writer } = linkHandler([
      item(1, { relatedIds: [2] }),
      item(2, { relatedIds: [1] }),
    ]);
    await handle({ type: "linkWrite", link: { kind: "dependency", first: 1, then: 2 } });
    expect(writer.writeLink).toHaveBeenCalledWith({
      patched: 2,
      remove: { kind: "related", a: 1, b: 2 },
      add: { kind: "dependency", first: 1, then: 2 },
    });
  });

  it("refuses a link that is there already, and a cycle, without writing", async () => {
    const { handle, post, writer } = linkHandler([
      item(1, { successorIds: [2] }),
      item(2, { predecessorIds: [1] }),
    ]);
    await handle({ type: "linkWrite", link: { kind: "dependency", first: 1, then: 2 } });
    await handle({ type: "linkWrite", link: { kind: "duplicate", duplicate: 1, of: 1 } });
    expect(writer.writeLink).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: "error" }));
  });

  it("cancelLink does nothing; linkWrite never reaches the handlers while locked", async () => {
    const { handle, post, writer } = linkHandler([item(1), item(2)]);
    await handle({ type: "cancelLink" });
    expect(post).not.toHaveBeenCalled();
    expect(writer.writeLink).not.toHaveBeenCalled();
    const { panel, panels, onMessage } = setup({ plan: plan([1]) });
    panel.open();
    panels[0]?.post({ type: "ready" });
    panels[0]?.post({ type: "linkWrite", link: { kind: "related", a: 1, b: 2 } });
    expect(onMessage).not.toHaveBeenCalled();
  });
});

describe("write messages", () => {
  it("goes to the writer; lock and drops while locked never reach it", async () => {
    const { panel, panels, onMessage } = setup({ plan: plan([1]) });
    const writer = {
      drop: vi.fn(() => Promise.resolve()),
      dropFeature: vi.fn(() => Promise.resolve()),
      dropOnFeature: vi.fn(() => Promise.resolve()),
      dropSeveral: vi.fn(() => Promise.resolve()),
      assignDrop: vi.fn(() => Promise.resolve()),
      writeEstimate: vi.fn(() => Promise.resolve()),
      confirm: vi.fn(() => Promise.resolve()),
      cancel: vi.fn(),
      undo: vi.fn(() => Promise.resolve()),
    };
    const handle = plannerFeatureHandler({
      store: { state: { loading: false, unread: [] } } as unknown as Parameters<
        typeof plannerFeatureHandler
      >[0]["store"],
      pickRelease: () => Promise.resolve(undefined),
      setEpicColour: () => undefined,
      openItem: () => undefined,
      writer,
    });
    await handle({ type: "drop", id: 1, lane: "A", day: 3 });
    await handle({ type: "dropFeature", featureId: 20, lane: "A", grabDay: 3, day: 15 });
    await handle({ type: "dropOnFeature", ids: [1], featureId: 20, lane: "A" });
    await handle({ type: "dropSeveral", ids: [1, 2], day: 9 });
    await handle({ type: "assignDrop", ids: [1], person: "ann@x", sprint: "P\\S2" });
    await handle({ type: "estimateWrite", id: 1, value: null });
    await handle({ type: "assignWrite" });
    await handle({ type: "confirmMove" });
    await handle({ type: "cancelMove" });
    await handle({ type: "undo", group: "g" });
    expect(writer.assignDrop).toHaveBeenCalledWith([1], "ann@x", "P\\S2");
    expect(writer.writeEstimate).toHaveBeenCalledWith(1, null);
    expect(writer.confirm).toHaveBeenCalledTimes(2); // assignWrite and confirmMove
    expect(writer.drop).toHaveBeenCalledWith(1, "A", 3);
    expect(writer.dropFeature).toHaveBeenCalledWith(20, "A", 3, 15);
    expect(writer.dropOnFeature).toHaveBeenCalledWith([1], 20, "A");
    expect(writer.dropSeveral).toHaveBeenCalledWith([1, 2], 9);
    expect(writer.cancel).toHaveBeenCalledOnce();
    expect(writer.undo).toHaveBeenCalledWith("g");
    // The panel still refuses a drop while locked.
    panel.open();
    panels[0]?.post({ type: "ready" });
    panels[0]?.post({ type: "drop", id: 1, lane: "A", day: 3 });
    panels[0]?.post({ type: "dropFeature", featureId: 20, lane: "A", grabDay: 3, day: 15 });
    panels[0]?.post({ type: "dropOnFeature", ids: [1], featureId: 20, lane: "A" });
    panels[0]?.post({ type: "dropSeveral", ids: [1, 2], day: 9 });
    panels[0]?.post({ type: "assignDrop", ids: [1], person: "ann@x" });
    panels[0]?.post({ type: "assignWrite" });
    panels[0]?.post({ type: "estimateWrite", id: 1, value: 3 });
    expect(onMessage).not.toHaveBeenCalled();
  });

  it("sends the change log with the plan", () => {
    const panels: FakePanel[] = [];
    const panel = new PlannerPanel({
      createPanel: () => {
        const p = new FakePanel();
        panels.push(p);
        return p;
      },
      plan: () => plan([1]),
      loading: () => false,
      changes: () => [],
      error: () => undefined,
      lockAfterMinutes: () => 5,
    });
    panel.open();
    panels[0]?.post({ type: "ready" });
    expect(panels[0]?.posted.at(-1)).toEqual({ type: "changes", groups: [] });
  });
});

describe("suggestion messages (043)", () => {
  const apply = { type: "applySuggestion", key: "dependency:1>4", option: 0, signature: "s" };

  it("Apply is lock-gated; picking an option and opening the panel are not", () => {
    const { panel, panels, onMessage } = setup({ plan: plan([1]) });
    panel.open();
    panels[0]?.post({ type: "ready" });
    panels[0]?.post(apply);
    expect(onMessage).not.toHaveBeenCalled();
    panels[0]?.post({ type: "suggestionsOpen", visible: true });
    panels[0]?.post({ type: "selectSuggestion", key: "k", option: 0, seq: 1 });
    panels[0]?.post({ type: "selectSuggestion", key: "k", option: -1, seq: 1 });
    panels[0]?.post({ type: "dismissSuggestion", key: "k", verdict: "never" });
    expect(onMessage).toHaveBeenCalledTimes(2);
    panels[0]?.post({ type: "unlock" });
    panels[0]?.post(apply);
    expect(onMessage).toHaveBeenLastCalledWith(apply);
    panel.dispose();
  });

  it("go to the suggestions", async () => {
    const suggestions = {
      select: vi.fn(() => Promise.resolve()),
      apply: vi.fn(() => Promise.resolve()),
      dismiss: vi.fn(),
      secondary: vi.fn(),
    };
    const handle = plannerFeatureHandler({
      store: {} as never,
      pickRelease: () => Promise.resolve(undefined),
      setEpicColour: () => undefined,
      openItem: () => undefined,
      suggestions,
    });
    await handle({ type: "selectSuggestion", key: "k", option: 1, seq: 2 });
    await handle({ type: "applySuggestion", key: "k", option: 1, signature: "s" });
    await handle({ type: "dismissSuggestion", key: "k", verdict: "notNow" });
    await handle({ type: "suggestionSecondary", key: "k" });
    expect(suggestions.select).toHaveBeenCalledWith("k", 1, 2);
    expect(suggestions.apply).toHaveBeenCalledWith("k", 1, "s");
    expect(suggestions.dismiss).toHaveBeenCalledWith("k", "notNow");
    expect(suggestions.secondary).toHaveBeenCalledWith("k");
  });
});

describe("sprint messages (040)", () => {
  it("routes them to the sprint creator", async () => {
    const sprints = {
      open: vi.fn(async () => undefined),
      create: vi.fn(async () => undefined),
      cancel: vi.fn(),
    };
    const run = plannerFeatureHandler({
      store: { state: {} } as never,
      pickRelease: () => Promise.resolve(undefined),
      setEpicColour: () => undefined,
      openItem: () => undefined,
      sprints,
    });
    await run({ type: "openSprints", cadence: "k", start: 9 });
    await run({ type: "createSprints", drafts: [] });
    await run({ type: "cancelSprints" });
    expect(sprints.open).toHaveBeenCalledWith("k", 9);
    expect(sprints.create).toHaveBeenCalledWith([]);
    expect(sprints.cancel).toHaveBeenCalled();
  });
});

describe("the Capacity planner's calendar (061)", () => {
  const connected = {
    connected: true as const,
    days: ["2027-01-04"],
    ignored: [],
    readAt: 1,
    failed: false,
  };

  function calendarSetup(over: { me?: string | undefined; state?: CalendarState } = {}) {
    const fake = new FakePanel();
    const changed = new Emitter<void>();
    const s = {
      state: over.state ?? (connected as CalendarState),
      me: "me" in over ? over.me : "id-1",
    };
    const store = {
      state: vi.fn(async () => s.state),
      read: vi.fn(async () => undefined),
      ignore: vi.fn(async () => undefined),
      restore: vi.fn(async () => undefined),
      onDidChange: changed.event,
    };
    const connect = vi.fn();
    const onMessage = vi.fn();
    const panel = new PlannerPanel({
      createPanel: () => fake,
      calendar: { store, me: () => s.me, connect },
      capacity: () => ({}) as CapacityData,
      plan: () => undefined,
      loading: () => false,
      error: () => undefined,
      lockAfterMinutes: () => 5,
      onMessage,
    });
    panel.open();
    const sent = () => fake.posted.filter((m) => m.type === "calendar");
    return { panel, fake, store, connect, onMessage, changed, s, sent };
  }
  // Microtasks only: it holds with fake timers too.
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  it("sends it and reads when the page is ready, and reads again when shown again", async () => {
    const t = calendarSetup();
    expect(t.store.read).not.toHaveBeenCalled();
    t.fake.post({ type: "ready" });
    await settle();
    expect(t.sent()).toEqual([{ type: "calendar", me: "id-1", ...connected }]);
    expect(t.store.read.mock.calls).toEqual([[false]]);
    t.fake.show(false);
    t.changed.fire();
    await settle();
    expect(t.sent()).toHaveLength(1);
    expect(t.store.read).toHaveBeenCalledTimes(1);
    t.fake.show(true);
    t.fake.post({ type: "ready" });
    expect(t.store.read).toHaveBeenCalledTimes(2);
  });

  it("sends it again with the capacities when the user was not known yet", async () => {
    const t = calendarSetup({ me: undefined });
    t.fake.post({ type: "ready" });
    await settle();
    t.s.me = "id-1";
    t.panel.sendCapacity();
    await settle();
    expect(t.sent().at(-1)).toEqual({ type: "calendar", me: "id-1", ...connected });
    const count = t.sent().length;
    t.panel.sendCapacity();
    await settle();
    expect(t.sent()).toHaveLength(count);
  });

  it("sends it with sharedData and on every change, with nothing but the contract's fields", async () => {
    const t = calendarSetup();
    t.fake.post({ type: "ready" });
    await settle();
    t.panel.send({ type: "sharedData" } as PlannerHostMessage);
    await settle();
    expect(t.sent()).toHaveLength(2);
    t.s.state = { ...connected, link: "https://secret" } as CalendarState;
    t.changed.fire();
    await settle();
    expect(t.sent()[2]).toEqual({ type: "calendar", me: "id-1", ...connected });
    t.s.state = { connected: false };
    t.changed.fire();
    await settle();
    expect(t.sent()[3]).toEqual({ type: "calendar", connected: false, me: "id-1" });
  });

  it("sends no dates and no key when the user's key is unknown", async () => {
    const t = calendarSetup({ me: undefined });
    t.fake.post({ type: "ready" });
    await settle();
    expect(t.sent()).toEqual([{ type: "calendar", connected: false }]);
  });

  it("forces a read on Refresh and Retry, and passes connect, ignore and restore on", () => {
    const t = calendarSetup();
    t.fake.post({ type: "ready" });
    t.store.read.mockClear();
    t.fake.post({ type: "refresh" });
    t.fake.post({ type: "calendarRetry" });
    expect(t.store.read.mock.calls).toEqual([[true], [true]]);
    expect(t.onMessage).toHaveBeenCalledWith({ type: "refresh" });
    t.fake.post({ type: "calendarConnect" });
    t.fake.post({ type: "calendarIgnore", days: ["2027-01-04"] });
    t.fake.post({ type: "calendarRestore", days: ["2027-01-05"] });
    expect(t.connect).toHaveBeenCalledOnce();
    expect(t.store.ignore).toHaveBeenCalledWith(["2027-01-04"]);
    expect(t.store.restore).toHaveBeenCalledWith(["2027-01-05"]);
    expect(t.onMessage).toHaveBeenCalledTimes(1);
  });
});

describe("added filter fields (062)", () => {
  it("routes the page's messages to the store while locked, and posts what More filters… offers", async () => {
    const store = {
      askFilterFields: vi.fn(async () => undefined),
      addFilterField: vi.fn(async () => undefined),
      removeFilterField: vi.fn(),
    };
    const handle = plannerFeatureHandler({
      store,
    } as unknown as Parameters<typeof plannerFeatureHandler>[0]);
    const message = { type: "filterFields" as const, state: "ready" as const, offered: [] };
    const panels: FakePanel[] = [];
    const panel = new PlannerPanel({
      createPanel: () => {
        const p = new FakePanel();
        panels.push(p);
        return p;
      },
      plan: () => undefined,
      loading: () => false,
      error: () => undefined,
      filterFields: () => message,
      lockAfterMinutes: () => 5,
      onMessage: (m) => void handle(m),
    });
    panel.open();
    panels[0]!.post({ type: "ready" });
    panels[0]!.post({ type: "filterFields" });
    panels[0]!.post({ type: "addFilterField", ref: "My.Text" });
    panels[0]!.post({ type: "removeFilterField", ref: "My.Text" });
    panels[0]!.post({ type: "addFilterField", ref: "" });
    expect(store.askFilterFields).toHaveBeenCalledTimes(1);
    expect(store.addFilterField).toHaveBeenCalledExactlyOnceWith("My.Text");
    expect(store.removeFilterField).toHaveBeenCalledExactlyOnceWith("My.Text");
    panel.sendFilterFields();
    expect(panels[0]!.posted).toContainEqual(message);
  });
});
