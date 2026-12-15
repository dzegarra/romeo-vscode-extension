import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const make = () => ({
    text: "",
    tooltip: undefined as unknown,
    command: undefined as unknown,
    name: "",
    backgroundColor: undefined as unknown,
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn(),
  });
  return {
    items: [] as ReturnType<typeof make>[],
    priorities: [] as number[],
    make,
    settings: {} as Record<string, unknown>,
    changed: undefined as
      | undefined
      | ((e: { affectsConfiguration: (s: string) => boolean }) => void),
  };
});

vi.mock("vscode", () => ({
  commands: { registerCommand: vi.fn() },
  StatusBarAlignment: { Left: 1, Right: 2 },
  ThemeColor: class {
    constructor(public id: string) {}
  },
  MarkdownString: class {
    constructor(public value: string) {}
  },
  window: {
    createStatusBarItem: (_id: string, _a: number, priority: number) => {
      const item = h.make();
      h.items.push(item);
      h.priorities.push(priority);
      return item;
    },
  },
  workspace: {
    getConfiguration: () => ({ get: (k: string) => h.settings[k] }),
    onDidChangeConfiguration: (f: typeof h.changed) => {
      h.changed = f;
      return { dispose: vi.fn() };
    },
  },
}));

import type { PullRequestAnswer } from "../core/answers";
import { STATUS_BAR_PRIORITY } from "../core/statusBar/order";
import type { PrPollResult } from "../store/prEventsStore";
import { SHOW_PULL_REQUESTS } from "../commands/sidebar";
import { PrStatusBar } from "./prStatusBar";

const pr = (extra: Partial<PullRequestAnswer>) =>
  ({
    pullRequestId: 7,
    title: "Fix *it*",
    status: "active",
    createdBy: { id: "me", displayName: "Me" },
    reviewers: [],
    ...extra,
  }) as PullRequestAnswer;
const result = (p: PullRequestAnswer): PrPollResult => ({
  key: "k",
  pr: p,
  input: { pr: p, meId: "me" },
  card: { events: [], states: [] },
  notified: { events: [], states: [] },
});
const rejected = pr({
  reviewers: [{ id: "r", displayName: "Bo", vote: -10 }],
} as Partial<PullRequestAnswer>);

describe("PrStatusBar", () => {
  beforeEach(() => {
    h.items.length = 0;
    h.priorities.length = 0;
    h.settings = {};
  });

  it("sits at the reviews and my PRs priorities and runs the show command", () => {
    const bar = new PrStatusBar();
    expect(h.priorities).toEqual([STATUS_BAR_PRIORITY.myPullRequests, STATUS_BAR_PRIORITY.reviews]);
    expect(h.items[0]?.command).toMatchObject({ command: SHOW_PULL_REQUESTS });
    bar.dispose();
    expect(h.items.every((i) => i.dispose.mock.calls.length === 1)).toBe(true);
  });

  it("shows my PRs item with its background and tooltip, hides at 0", () => {
    const bar = new PrStatusBar();
    const [mine, reviews] = h.items;
    bar.update([result(rejected)]);
    expect(mine?.text).toBe("$(git-pull-request) 1 need you");
    expect(mine?.backgroundColor).toMatchObject({ id: "statusBarItem.errorBackground" });
    expect((mine?.tooltip as { value: string } | undefined)?.value).toContain("Fix \\*it\\*");
    expect(mine?.show).toHaveBeenCalled();
    expect(reviews?.hide).toHaveBeenCalled();
    bar.update([]);
    expect(mine?.hide).toHaveBeenCalled();
  });

  it("hides an item whose setting is off, and redraws when the setting changes", () => {
    const bar = new PrStatusBar();
    const [mine] = h.items;
    h.settings["romeo-azdo.pullRequests.showInStatusBar"] = false;
    bar.update([result(rejected)]);
    expect(mine?.show).not.toHaveBeenCalled();
    h.settings["romeo-azdo.pullRequests.showInStatusBar"] = true;
    h.changed?.({ affectsConfiguration: (s) => s === "romeo-azdo.pullRequests.showInStatusBar" });
    expect(mine?.show).toHaveBeenCalled();
  });
});
