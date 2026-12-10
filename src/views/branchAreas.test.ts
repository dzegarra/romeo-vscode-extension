import { describe, expect, it, vi } from "vitest";
import { branchHealth, type Run } from "../core/branches/branchHealth";
import type { BranchSnapshot } from "../store/branchRunsStore";
import { isPageMessage } from "../webview/protocol";
import {
  branchAreasMessage,
  handleBranchMessage,
  HIDE_BRANCH_STATUS_COMMAND,
  SHOW_WHAT_BROKE_COMMAND,
  type BranchAreasContext,
} from "./branchAreas";

const NOW = new Date("2026-11-03T16:00:00Z");
const run = (id: number, result: "succeeded" | "failed"): Run => ({
  id,
  pipeline: { id: 1, name: "Web-CI" },
  branch: "main",
  reason: "batchedCI",
  status: "completed",
  result,
  queueTime: "2026-11-03T14:00:00Z",
  startTime: "2026-11-03T14:02:00Z",
  finishTime: "2026-11-03T14:40:00Z",
  sourceVersion: `c${String(id)}`,
  webUrl: `https://dev.azure.com/o/p/_build/results?buildId=${String(id)}`,
});

function snapshot(
  repo: string,
  branch: string,
  runs: Run[],
  extra: Partial<BranchSnapshot> = {},
): BranchSnapshot {
  return {
    repository: { id: repo, name: `Repo ${repo}` },
    branch,
    isBase: branch === "main",
    status: "known",
    runs,
    health: { branch, broken: [] },
    merges: [],
    progress: new Map(),
    known: new Map(),
    ...extra,
  };
}

const broken = (repo: string): BranchSnapshot => {
  const runs = [run(2, "failed"), run(1, "succeeded")];
  return snapshot(repo, "main", runs, { health: branchHealth(runs, "main", [], NOW) });
};

const ctx = (over: Partial<BranchAreasContext> = {}): BranchAreasContext => ({
  show: () => true,
  thresholds: { minimum: 50 },
  isMine: () => false,
  now: NOW,
  ...over,
});

describe("branchAreasMessage (024 T009)", () => {
  it("makes one area per branch with runs, in the store's order", () => {
    const m = branchAreasMessage(
      [
        snapshot("a", "main", [run(1, "succeeded")]),
        snapshot("a", "release", [run(3, "succeeded")]),
      ],
      ctx(),
      true,
    );
    expect(m.areas.map((a) => a.branch)).toEqual(["main", "release"]);
    expect(m.areas[0]).toMatchObject({ repositoryId: "a", repository: "Repo a" });
    expect(m.showRepositoryNames).toBe(false);
    expect(m.siren).toBe(false);
  });

  it("leaves out an unknown branch; a branch read without runs is an empty, calm area", () => {
    const m = branchAreasMessage(
      [
        snapshot("a", "main", [], { status: "unknown" }),
        snapshot("a", "dev", []),
        snapshot("a", "x", [run(1, "succeeded")]),
      ],
      ctx(),
      true,
    );
    expect(m.areas.map((a) => a.branch)).toEqual(["dev", "x"]);
    expect(m.areas[0]?.status).toMatchObject({ tone: "calm", empty: true });
    expect(m.areas[1]?.status.empty).toBeUndefined();
    expect(m.siren).toBe(false);
  });

  it("names the repositories only when several are shown", () => {
    const m = branchAreasMessage(
      [snapshot("a", "main", [run(1, "succeeded")]), snapshot("b", "main", [run(1, "succeeded")])],
      ctx(),
      true,
    );
    expect(m.showRepositoryNames).toBe(true);
    const one = branchAreasMessage(
      [snapshot("a", "main", [run(1, "succeeded")]), snapshot("b", "main", [run(1, "succeeded")])],
      ctx({ show: (id) => id === "a" }),
      true,
    );
    expect(one.areas).toHaveLength(1);
    expect(one.showRepositoryNames).toBe(false);
  });

  it("sends nothing when the areas are hidden, and no siren", () => {
    const m = branchAreasMessage([broken("a")], ctx({ show: () => false }), true);
    expect(m).toMatchObject({ areas: [], siren: false });
  });

  it("sirens for a broken shown branch only when the sound setting is on", () => {
    expect(branchAreasMessage([broken("a")], ctx(), true).siren).toBe(true);
    expect(branchAreasMessage([broken("a")], ctx(), false).siren).toBe(false);
    expect(
      branchAreasMessage([snapshot("a", "main", [run(1, "succeeded")])], ctx(), true).siren,
    ).toBe(false);
  });
});

describe("the page's messages about the areas", () => {
  it("are validated", () => {
    expect(isPageMessage({ type: "hideBranchStatus" })).toBe(true);
    expect(
      isPageMessage({ type: "openRun", url: "https://dev.azure.com/o/p/_build/results?buildId=1" }),
    ).toBe(true);
    expect(isPageMessage({ type: "openRun", url: "javascript:alert(1)" })).toBe(false);
    expect(isPageMessage({ type: "openRun", url: "file:///etc/passwd" })).toBe(false);
    expect(isPageMessage({ type: "openRun" })).toBe(false);
    expect(isPageMessage({ type: "showWhatBroke", repositoryId: "r", branch: "main" })).toBe(true);
    expect(isPageMessage({ type: "showWhatBroke", repositoryId: "", branch: "main" })).toBe(false);
    expect(isPageMessage({ type: "showWhatBroke", repositoryId: "r" })).toBe(false);
  });

  it("run the browser and the commands", () => {
    const deps = { openUrl: vi.fn(), run: vi.fn() };
    expect(handleBranchMessage({ type: "openRun", url: "https://x.test/r" }, deps)).toBe(true);
    expect(deps.openUrl).toHaveBeenCalledWith("https://x.test/r");
    expect(
      handleBranchMessage({ type: "showWhatBroke", repositoryId: "r", branch: "main" }, deps),
    ).toBe(true);
    expect(deps.run).toHaveBeenLastCalledWith(SHOW_WHAT_BROKE_COMMAND);
    expect(handleBranchMessage({ type: "hideBranchStatus" }, deps)).toBe(true);
    expect(deps.run).toHaveBeenLastCalledWith(HIDE_BRANCH_STATUS_COMMAND);
    expect(handleBranchMessage({ type: "refresh" }, deps)).toBe(false);
  });
});
