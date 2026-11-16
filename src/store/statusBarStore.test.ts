import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Emitter } from "../core/emitter";
import type { BranchRef } from "../core/sidebar/inputs";
import type { StatusBarEntry } from "../core/statusBar/inputs";
import type { StatusBarSettings } from "../core/statusBar/settings";
import { REPO } from "../core/statusBar/testing";
import { ME, listOf } from "../../test/support/myWorkFixtures";
import { processModelOf } from "../../test/support/processFixtures";
import type { GitWindowState } from "../vscode/gitState";
import type { MyWorkState } from "./myWorkStore";

import { StatusBarStore } from "./statusBarStore";

const repoState = (branch?: string): GitWindowState => ({
  kind: "repository",
  root: "/r",
  ...(branch ? { branch } : {}),
  worktrees: [],
});

function ready(): MyWorkState {
  const list = listOf("agile");
  return {
    kind: "ready",
    data: {
      list,
      groups: [],
      process: processModelOf("agile"),
      asOf: "",
      loadedAt: 0,
      me: { id: ME, displayName: "User 1", uniqueName: "u1" },
      connection: {} as never,
    },
  };
}

function setup(branch = "16-pay", remote?: unknown) {
  const git = new Emitter<GitWindowState>();
  const work = new Emitter<MyWorkState>();
  let gitState = repoState(branch);
  let list: MyWorkState = ready();
  let settings: StatusBarSettings = { enabled: true, label: "id", maxItems: 3 };
  // Every source of data goes through these two fakes: they are the only ways to "read".
  const currentBranch = vi.fn(async (g: GitWindowState): Promise<BranchRef | null> =>
    g.kind === "repository" && g.branch ? { repoId: REPO, branch: g.branch } : null,
  );
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const store = new (StatusBarStore as new (d: unknown) => StatusBarStore)({
    git: {
      get state() {
        return gitState;
      },
      onDidChange: git.event,
    },
    myWork: {
      get state() {
        return list;
      },
      onDidChange: work.event,
    },
    settings: () => settings,
    ...(remote ? { remote } : {}),
    currentBranch,
    now: () => new Date(2026, 10, 12, 9),
  });
  const seen: (StatusBarEntry | undefined)[] = [];
  store.onDidChange((e) => seen.push(e));
  return {
    store,
    seen,
    currentBranch,
    fetchSpy,
    switchTo: (b: string) => {
      gitState = repoState(b);
      git.fire(gitState);
    },
    setSettings: (s: Partial<StatusBarSettings>) => {
      settings = { ...settings, ...s };
      store.settingsChanged();
    },
    setList: (s: MyWorkState) => {
      list = s;
      work.fire(s);
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("StatusBarStore (011 T015)", () => {
  it("draws the item of the branch with no request (SC-001)", async () => {
    const t = setup();
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.store.entry?.text).toMatch(/#16$/);
    expect(t.fetchSpy).not.toHaveBeenCalled();
    expect(t.currentBranch).toHaveBeenCalledTimes(1);
  });

  it("a switch of branch emits a new entry, debounced 300 ms", async () => {
    const t = setup();
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    t.switchTo("main");
    t.switchTo("20-fix");
    await vi.advanceTimersByTimeAsync(299);
    expect(t.store.entry?.text).toMatch(/#16$/);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.store.entry?.text).toMatch(/#20$/);
    expect(t.currentBranch).toHaveBeenCalledTimes(2); // the burst made one read
    t.switchTo("main");
    await vi.advanceTimersByTimeAsync(300);
    expect(t.store.entry).toBeUndefined();
    expect(t.fetchSpy).not.toHaveBeenCalled();
  });

  it("a change of label redraws from the list with no read", async () => {
    const t = setup();
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    t.setSettings({ label: "idAndTitle" });
    expect(t.store.entry?.text).toMatch(/#16 \S/);
    expect(t.currentBranch).toHaveBeenCalledTimes(1);
  });

  it("enabled: false emits undefined and stops listening; true starts again", async () => {
    const t = setup();
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    t.setSettings({ enabled: false });
    expect(t.store.entry).toBeUndefined();
    t.switchTo("20-fix");
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.store.entry).toBeUndefined();
    expect(t.currentBranch).toHaveBeenCalledTimes(1);
    t.setSettings({ enabled: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(t.store.entry?.text).toMatch(/#20$/);
  });

  it("nothing while the list is not ready; it appears when it is", async () => {
    const t = setup();
    t.setList({ kind: "loading" });
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.store.entry).toBeUndefined();
    t.setList(ready());
    expect(t.store.entry?.text).toMatch(/#16$/);
  });

  it("a branch read that fails shows nothing; the in-flight result of an old branch is ignored", async () => {
    const t = setup();
    t.currentBranch.mockRejectedValueOnce(new Error("git"));
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.store.entry).toBeUndefined();
    let release!: (b: BranchRef) => void;
    t.currentBranch.mockImplementationOnce(() => new Promise((r) => (release = r)));
    t.switchTo("16-pay");
    await vi.advanceTimersByTimeAsync(300);
    t.switchTo("20-fix");
    await vi.advanceTimersByTimeAsync(300);
    release({ repoId: REPO, branch: "16-pay" }); // late answer for the first switch
    await vi.advanceTimersByTimeAsync(0);
    expect(t.store.entry?.text).toMatch(/#20$/);
  });
});

describe("StatusBarStore, a colleague's branch (011 T026, SC-004)", () => {
  const colleagueItem = (over: Record<string, unknown> = {}) => ({
    id: 99,
    fields: {
      "System.Title": "Theirs",
      "System.State": "Active",
      "System.WorkItemType": "User Story",
      "System.AssignedTo": { id: "u2", displayName: "User 2" },
      "System.IterationPath": "My Agile Project\\Iteration 2",
      ...over,
    },
    relations: [],
  });

  function remoteSetup(branch = "feat") {
    const calls = { list: 0, prItems: 0, batch: 0, creator: 0 };
    const script = {
      pr: true,
      fail: false,
      items: [colleagueItem()] as ReturnType<typeof colleagueItem>[],
      release: undefined as undefined | (() => void),
    };
    let tick: () => void = () => undefined;
    const disposed = vi.fn();
    const remote = {
      connection: () => ({ org: "o", project: "p" }),
      activePrs: () => undefined,
      listActive: async () => {
        calls.list++;
        if (script.fail) throw new Error("down");
        return script.pr
          ? [
              {
                pullRequestId: 7,
                repository: { id: REPO, name: "r" },
                sourceRefName: `refs/heads/${branch}`,
              } as never,
            ]
          : [];
      },
      prWorkItems: async () => {
        calls.prItems++;
        return [99];
      },
      readItems: async () => {
        calls.batch++;
        return script.items;
      },
      creator: async () => {
        calls.creator++;
        return "User 9";
      },
      canRead: () => true,
      focused: () => true,
      slowIntervalMs: () => 600_000,
      every: (fn: () => void) => {
        tick = fn;
        return { dispose: disposed };
      },
    };
    const t = setup(branch, remote);
    return {
      ...t,
      calls,
      script,
      disposed,
      tick: () => tick(),
      total: () => Object.values(calls).reduce((a, b) => a + b, 0),
    };
  }

  it("checkout costs at most 4 requests and shows the eye, the item and the creator", async () => {
    const t = remoteSetup();
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.calls).toEqual({ list: 1, prItems: 1, batch: 1, creator: 1 });
    expect(t.store.entry?.text).toMatch(/^\$\(eye\) \$\([a-z-]+\) #99 · User 9$/);
    await vi.advanceTimersByTimeAsync(3_600_000); // no timer of its own between cycles
    expect(t.total()).toBe(4);
  });

  it("a slow cycle costs at most 3 and never reads the creator again", async () => {
    const t = remoteSetup();
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    t.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.calls).toEqual({ list: 2, prItems: 2, batch: 2, creator: 1 });
  });

  it("a branch with no active pull request and no named item reads nothing more and shows nothing", async () => {
    const t = remoteSetup();
    t.script.pr = false;
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.calls).toEqual({ list: 1, prItems: 0, batch: 0, creator: 0 });
    expect(t.store.entry).toBeUndefined();
  });

  it("a number alone in the name shows nothing: the item does not link the branch (FR-011)", async () => {
    const t = remoteSetup("release/2026");
    t.script.pr = false;
    t.script.items = [colleagueItem({}) as never];
    (t.script.items[0] as { id: number }).id = 2026;
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.store.entry).toBeUndefined();
  });

  it("a failed read shows nothing and is tried again at the next slow cycle", async () => {
    const t = remoteSetup();
    t.script.fail = true;
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.store.entry).toBeUndefined();
    t.script.fail = false;
    t.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.store.entry?.text).toContain("#99");
  });

  it("a branch with listed items makes no story 3 read", async () => {
    const t = remoteSetup("16-pay");
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    t.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.total()).toBe(0);
    expect(t.store.entry?.text).toMatch(/#16$/);
  });

  it("a switch of branch while reading: the late answer is ignored", async () => {
    const t = remoteSetup();
    let release!: () => void;
    t.script.release = undefined;
    const gate = new Promise<void>((r) => (release = r));
    const read = t.calls;
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(read.list).toBe(1);
    t.switchTo("16-pay");
    await vi.advanceTimersByTimeAsync(300);
    release();
    await gate;
    expect(t.store.entry?.text).toMatch(/^\$\([a-z-]+\) #16$/);
  });

  it("enabled: false stops the timer and makes no read", async () => {
    const t = remoteSetup();
    t.store.start();
    await vi.advanceTimersByTimeAsync(0);
    t.setSettings({ enabled: false });
    expect(t.disposed).toHaveBeenCalled();
    t.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.total()).toBe(4);
    expect(t.store.entry).toBeUndefined();
  });
});
