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

function setup(branch = "16-pay") {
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
