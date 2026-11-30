import { describe, expect, it, vi } from "vitest";
import { pullLatestChanges, rebaseOverDefault, type SyncDeps, type SyncRepo } from "./syncBranch";

function setup(over: Partial<SyncRepo> = {}, hasRepo = true) {
  const calls: string[] = [];
  const repo: SyncRepo = {
    currentBranch: () => "feature/a",
    hasChanges: () => false,
    remote: () => "origin",
    pull: vi.fn(async () => void calls.push("pull")),
    fetch: vi.fn(async (r: string, b: string) => void calls.push(`fetch ${r} ${b}`)),
    rebase: vi.fn(async (onto: string) => void calls.push(`rebase ${onto}`)),
    ...over,
  };
  const titles: string[] = [];
  const info = vi.fn<(message: string) => void>();
  const modal = vi.fn<(message: string, detail: string) => Promise<void>>(async () => undefined);
  const ui = {
    progress: (title, task) => {
      titles.push(title);
      return task();
    },
    info,
    modal,
  } satisfies SyncDeps["ui"];
  const deps: SyncDeps = { repo: async () => (hasRepo ? repo : undefined), ui };
  return { repo, ui, deps, calls, titles };
}

describe("pullLatestChanges", () => {
  it("pulls the checked-out branch with progress", async () => {
    const t = setup();
    await pullLatestChanges(t.deps, "feature/a");
    expect(t.titles).toEqual(["Pulling feature/a…"]);
    expect(t.calls).toEqual(["pull"]);
    expect(t.ui.info).toHaveBeenCalledWith("Pulled the latest changes of feature/a.");
  });

  it("says so when the branch is not the one checked out", async () => {
    const t = setup();
    await pullLatestChanges(t.deps, "other");
    expect(t.calls).toEqual([]);
    expect(t.ui.info).toHaveBeenCalledWith("other is not the branch checked out in this window.");
  });

  it("says so when no repository is open", async () => {
    const t = setup({}, false);
    await pullLatestChanges(t.deps, "feature/a");
    expect(t.ui.info).toHaveBeenCalledWith(
      "feature/a is not the branch checked out in this window.",
    );
  });

  it("reports a failed pull", async () => {
    const t = setup({ pull: async () => Promise.reject(new Error("no upstream")) });
    await pullLatestChanges(t.deps, "feature/a");
    expect(t.ui.modal).toHaveBeenCalledWith("feature/a could not be pulled.", "no upstream");
  });
});

describe("rebaseOverDefault", () => {
  it("fetches the default branch, then rebases over the remote one", async () => {
    const t = setup();
    await rebaseOverDefault(t.deps, "feature/a", "main");
    expect(t.titles).toEqual(["Rebasing feature/a over origin/main…"]);
    expect(t.calls).toEqual(["fetch origin main", "rebase origin/main"]);
    expect(t.ui.info).toHaveBeenCalledWith(
      "Rebased feature/a over origin/main. Push it with a forced push (--force-with-lease) when you are ready.",
    );
  });

  it("uses the remote of the upstream", async () => {
    const t = setup({ remote: () => "upstream" });
    await rebaseOverDefault(t.deps, "feature/a", "main");
    expect(t.calls).toEqual(["fetch upstream main", "rebase upstream/main"]);
  });

  it("refuses with uncommitted changes and runs nothing", async () => {
    const t = setup({ hasChanges: () => true });
    await rebaseOverDefault(t.deps, "feature/a", "main");
    expect(t.calls).toEqual([]);
    expect(t.ui.info).toHaveBeenCalledWith(
      "feature/a has uncommitted changes: commit or stash them first, then rebase again.",
    );
  });

  it("does nothing when the branch is not checked out here", async () => {
    const t = setup();
    await rebaseOverDefault(t.deps, "other", "main");
    expect(t.calls).toEqual([]);
    expect(t.ui.info).toHaveBeenCalledWith("other is not the branch checked out in this window.");
  });

  it("says when the default branch is not known", async () => {
    const t = setup();
    await rebaseOverDefault(t.deps, "feature/a", undefined);
    expect(t.calls).toEqual([]);
    expect(t.ui.info).toHaveBeenCalledWith("The default branch of this repository is not known.");
  });

  it("leaves a stopped rebase to Source Control with a modal", async () => {
    const t = setup({ rebase: async () => Promise.reject(new Error("CONFLICT in a.ts")) });
    await rebaseOverDefault(t.deps, "feature/a", "main");
    expect(t.ui.modal).toHaveBeenCalledWith(
      "The rebase of feature/a over origin/main did not finish.",
      "CONFLICT in a.ts\n\nWith conflicts, resolve them in Source Control and continue, or run git rebase --abort.",
    );
    expect(t.ui.info).not.toHaveBeenCalled();
  });
});
