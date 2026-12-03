import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const item = {
    text: "",
    tooltip: undefined as unknown,
    command: undefined as unknown,
    name: "",
    color: undefined as unknown,
    backgroundColor: undefined as unknown,
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn(),
  };
  return { item, create: vi.fn() };
});

vi.mock("vscode", () => {
  class MarkdownString {
    value = "";
    appendMarkdown(v: string) {
      this.value += v;
      return this;
    }
    appendText(v: string) {
      this.value += v;
      return this;
    }
  }
  return {
    StatusBarAlignment: { Left: 1, Right: 2 },
    ThemeColor: class {
      constructor(public id: string) {}
    },
    MarkdownString,
    window: {
      createStatusBarItem: (...a: unknown[]) => {
        h.create(...a);
        return h.item;
      },
    },
    workspace: { onDidChangeConfiguration: () => ({ dispose() {} }) },
  };
});
vi.mock("./settings", () => ({ affectsCi: () => false }));

import type { RunModel } from "../core/ci/pipelines";
import { STATUS_BAR_PRIORITY } from "../core/statusBar/order";
import type { PrRunsSnapshot } from "../store/prRunsStore";
import { CiStatusBar, ciGroupsOf } from "./ciStatusBar";

const run = (id: number, state: RunModel["state"]): RunModel => ({
  id,
  pipeline: "CI",
  state,
  url: `https://x/${id}`,
});

const snapshot = (over: Partial<PrRunsSnapshot> = {}): PrRunsSnapshot => ({
  runs: new Map(),
  branchRuns: [],
  mergeRuns: [],
  ...over,
});

function make(snap: PrRunsSnapshot, enabled = true, branch?: string) {
  let listener = () => {};
  const bar = new CiStatusBar({
    store: {
      get snapshot() {
        return snap;
      },
      onDidChange: (l) => {
        listener = l;
        return { dispose() {} };
      },
    },
    pullRequest: (id) => ({ title: `PR title ${id}`, sourceRefName: "refs/heads/feat" }),
    currentBranch: () => branch,
    onDidChangeBranch: () => ({ dispose() {} }),
    enabled: () => enabled,
  });
  return { bar, fire: () => listener() };
}

describe("CiStatusBar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.item.color = undefined;
    h.item.backgroundColor = undefined;
  });

  it("sits just right of the work item (priority 89) and opens the picker", () => {
    make(snapshot());
    expect(h.create).toHaveBeenCalledWith("romeo-azdo.ci.runs", 1, STATUS_BAR_PRIORITY.ci);
    expect(STATUS_BAR_PRIORITY.ci).toBe(STATUS_BAR_PRIORITY.workItem - 1);
    expect((h.item.command as { command: string }).command).toBe("romeo-azdo.pickCiRun");
  });

  it("hidden without runs or with the setting off", () => {
    make(snapshot());
    expect(h.item.hide).toHaveBeenCalled();
    h.item.hide.mockClear();
    make(snapshot({ runs: new Map([[1, [run(1, "failed")]]]) }), false);
    expect(h.item.hide).toHaveBeenCalled();
  });

  it("counts by state, red for the checked-out branch's failure, tooltip per PR", () => {
    const { fire } = make(
      snapshot({
        runs: new Map([[7, [run(1, "failed"), run(2, "running"), run(3, "succeeded")]]]),
      }),
      true,
      "feat",
    );
    fire();
    expect(h.item.text).toBe("CI  ❌ 1  $(sync~spin) 1  ✅ 1");
    expect((h.item.backgroundColor as { id: string }).id).toBe("statusBarItem.errorBackground");
    const tip = (h.item.tooltip as { value: string }).value;
    expect(tip).toContain("PR 7");
    expect(tip).toContain("PR title 7");
    expect(h.item.show).toHaveBeenCalled();
  });
});

describe("ciGroupsOf", () => {
  it("PR groups first with the current one, then merges and runs by hand", () => {
    const groups = ciGroupsOf(
      snapshot({
        runs: new Map([[7, [run(1, "succeeded")]]]),
        mergeRuns: [{ pullRequestId: 5, targetBranch: "main", run: run(2, "running") }],
        branchRuns: [{ branch: "exp", run: run(3, "failed") }],
      }),
      (id) => ({ title: `T${id}`, sourceRefName: "refs/heads/feat" }),
      "feat",
    );
    expect(groups.map((g) => g.kind)).toEqual(["pullRequest", "merge", "branch"]);
    expect(groups[0]).toMatchObject({ current: true, title: "T7" });
  });
});
