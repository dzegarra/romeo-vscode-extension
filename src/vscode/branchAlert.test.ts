import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  item: {
    text: "",
    tooltip: "" as unknown,
    command: undefined as unknown,
    name: "",
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn(),
  },
  create: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("vscode", () => ({
  StatusBarAlignment: { Left: 1, Right: 2 },
  window: {
    createStatusBarItem: (...args: unknown[]) => {
      h.create(...args);
      return h.item;
    },
    showWarningMessage: h.warn,
  },
}));

import type * as vscode from "vscode";
import type { BranchSnapshot } from "../store/branchRunsStore";
import type { Run } from "../core/branches/branchHealth";
import { branchHealth } from "../core/branches/branchHealth";
import { STATUS_BAR_PRIORITY } from "../core/statusBar/order";
import { ActivityBadge } from "./activityBadge";
import { BranchAlert, NOTIFIED_KEY, breakItemText, brokenEntries } from "./branchAlert";

const NOW = new Date("2026-10-22T12:00:00Z");
const run = (id: number, overrides: Partial<Run> = {}): Run => ({
  id,
  pipeline: { id: 1, name: "CI" },
  branch: "main",
  reason: "individualCI",
  status: "completed",
  result: "succeeded",
  queueTime: `2026-10-22T10:0${id}:00Z`,
  finishTime: `2026-10-22T10:3${id}:00Z`,
  sourceVersion: `c${id}`,
  requestedFor: { id: "ana", displayName: "Ana" },
  webUrl: `https://build/${id}`,
  ...overrides,
});
const merges = [
  { pullRequestId: 100, at: "2026-10-22T09:00:00Z", commit: "c2", title: "Change 100" },
];

function snapshot(repo: string, branch: string, broken: boolean): BranchSnapshot {
  const runs = (broken ? [run(2, { result: "failed" }), run(1)] : [run(1)]).map((r) => ({
    ...r,
    branch,
  }));
  return {
    repository: { id: `id-${repo}`, name: repo },
    branch,
    isBase: true,
    status: "known",
    runs,
    health: branchHealth(runs, branch, [], NOW, new Map(), merges),
    merges,
    progress: new Map(),
    known: new Map(),
  };
}

function setup(over: { me?: string[]; alertOn?: boolean } = {}) {
  const store: { value: string[] } = { value: [] };
  const order: string[] = [];
  const state = {
    get: ((_k: string, d?: unknown) =>
      store.value.length ? store.value : d) as vscode.Memento["get"],
    update: vi.fn(async (_k: string, v: string[]) => {
      order.push("update");
      store.value = v;
    }),
  };
  h.warn.mockImplementation(() => {
    order.push("show");
    return Promise.resolve(undefined);
  });
  const set = vi.fn();
  const alert = new BranchAlert({
    state,
    badge: { set },
    alertOn: () => over.alertOn ?? true,
    itemOn: () => true,
    me: () => over.me ?? [],
    pullRequestUrl: (r, id) => `https://pr/${r.name}/${String(id)}`,
    open: vi.fn(),
    now: () => NOW,
  });
  return { alert, state, order, set };
}

describe("BranchAlert (024 T011)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.item.text = "";
  });

  it("makes the break item first on the left", () => {
    setup();
    expect(h.create).toHaveBeenCalledWith(
      "romeo-azdo.ci.branchBreak",
      1,
      STATUS_BAR_PRIORITY.branchBreak,
    );
    expect(h.item.command).toBe("romeo-azdo.showWhatBrokeBaseBranch");
  });

  it("writes the key to globalState before showing, and shows once per break", async () => {
    const { alert, order, state } = setup();
    const snaps = [snapshot("app", "main", true)];
    await alert.update(snaps);
    expect(order).toEqual(["update", "show"]);
    expect(h.warn).toHaveBeenCalledWith(
      "🔥 main is broken. It must be fixed as soon as possible.",
      expect.objectContaining({ modal: true }),
      "Open run",
      "Open PR 100",
    );
    await alert.update(snaps);
    expect(h.warn).toHaveBeenCalledTimes(1);
    expect(state.update).toHaveBeenCalledWith(NOTIFIED_KEY, ["id-app|main:1:2"]);
  });

  it("says 'Your merge broke' for the user's own merge", async () => {
    const { alert } = setup({ me: ["ana"] });
    await alert.update([snapshot("app", "main", true)]);
    expect(h.warn.mock.calls[0]?.[0]).toBe("🔥 Your merge broke main");
  });

  it("keeps the same branch of two repositories apart", async () => {
    const { alert } = setup();
    await alert.update([snapshot("a", "main", true), snapshot("b", "main", true)]);
    expect(h.warn).toHaveBeenCalledTimes(2);
  });

  it("shows no modal, item or badge with the alert off", async () => {
    const { alert, set } = setup({ alertOn: false });
    await alert.update([snapshot("app", "main", true)]);
    expect(h.warn).not.toHaveBeenCalled();
    expect(h.item.hide).toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith("branches", 0, []);
  });

  it("counts +1 per broken branch in the badge and names them", async () => {
    const { alert, set } = setup();
    await alert.update([snapshot("a", "main", true), snapshot("b", "dev", true)]);
    expect(set).toHaveBeenCalledWith("branches", 2, ["a/main is broken", "b/dev is broken"]);
  });

  it("opens the first failed run for Show what broke", async () => {
    const { alert } = setup();
    await alert.update([snapshot("app", "main", true)]);
    expect(alert.firstUrl()).toBe("https://build/2");
  });
});

describe("breakItemText", () => {
  it("names the first, adds +N and the repository when several are watched", () => {
    const snaps = [snapshot("a", "main", true), snapshot("b", "dev", true)];
    const text = breakItemText(brokenEntries(snaps), snaps, NOW);
    expect(text).toContain("$(flame) a/main broken");
    expect(text.endsWith(" +1")).toBe(true);
  });

  it("leaves the repository out with one watched repository", () => {
    const snaps = [snapshot("a", "main", true)];
    expect(breakItemText(brokenEntries(snaps), snaps, NOW)).toContain("$(flame) main broken");
  });
});

describe("ActivityBadge", () => {
  it("sums the sources and clears at zero", () => {
    const set = vi.fn();
    const badge = new ActivityBadge({ set });
    badge.set("branches", 2, ["a", "b"]);
    badge.set("other", 3, ["c"]);
    expect(set).toHaveBeenLastCalledWith({ value: 5, tooltip: "a\nb\nc" });
    badge.set("branches", 0);
    badge.set("other", 0);
    expect(set).toHaveBeenLastCalledWith(undefined);
  });
});
