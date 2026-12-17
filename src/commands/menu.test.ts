import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  handlers: new Map<string, (arg?: unknown) => Promise<void> | void>(),
  execute: vi.fn(),
  writeText: vi.fn(),
  status: vi.fn(),
  info: vi.fn(),
  pick: vi.fn(),
  input: vi.fn(),
  error: vi.fn(),
  createQuickPick: vi.fn(),
  warn: vi.fn(),
  open: vi.fn(),
}));

vi.mock("vscode", () => ({
  commands: {
    registerCommand: (id: string, fn: (arg?: unknown) => Promise<void> | void) => {
      h.handlers.set(id, fn);
      return { dispose: () => undefined };
    },
    executeCommand: h.execute,
  },
  env: { clipboard: { writeText: h.writeText }, openExternal: h.open },
  Uri: { parse: (s: string) => s },
  QuickPickItemKind: { Separator: -1 },
  ThemeIcon: class {
    constructor(public id: string) {}
  },
  ProgressLocation: { Window: 10 },
  window: {
    setStatusBarMessage: h.status,
    showInformationMessage: h.info,
    showWarningMessage: h.warn,
    showQuickPick: h.pick,
    showInputBox: h.input,
    createQuickPick: h.createQuickPick,
    withProgress: async (_o: unknown, task: () => Promise<unknown>) => task(),
  },
}));

import type * as vscode from "vscode";
import type { BatchItem } from "../azdo/batch";
import { ACTION_CATALOG } from "../core/menu/catalog";
import type { ChildFields } from "../azdo/endpoints/wit";
import { menuContext, type MenuTarget } from "../core/menu/target";
import {
  MENU_COMMANDS,
  registerMenuCommands,
  runEntry,
  showActionsQuickPick,
  writeItem,
  type MenuDeps,
  type WriteDeps,
} from "./menu";

const ANN = { name: "Ann Lee", uniqueName: "ann@example.test", photoKey: "aad.ann" };
const LEE = { name: "Lee Chen", uniqueName: "lee@example.test" };
const PARENT = { id: 40, title: "Parent", type: "Mid", parentId: 41, assignee: ANN };
const TOP = { id: 41, title: "Top title", type: "Top" };

const item = (rev: number, type = "Story"): BatchItem => ({
  id: 24,
  rev,
  fields: { "System.WorkItemType": type },
  url: "u",
});

function deps(over: Partial<WriteDeps> = {}) {
  const write: WriteDeps = {
    read: vi.fn(async () => item(5)),
    applied: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
    ...over,
  };
  const menu: MenuDeps = {
    page: vi.fn(async () => undefined),
    openDetails: vi.fn(),
    openTimeline: vi.fn(),
    openWeb: vi.fn(),
    headOf: vi.fn((id: number) =>
      id === 24
        ? { type: "Product Backlog Item", title: " Pay with a saved card " }
        : id === 31
          ? { type: "Story", title: "Show the order history" }
          : undefined,
    ),
    pullRequestTitle: vi.fn((key: string) => (key === "repo-1/61" ? "Fix the login" : undefined)),
    write,
    statesOf: vi.fn((type: string) =>
      type === "Story"
        ? [
            { name: "Alpha", category: "Proposed" as const },
            { name: "Beta", category: "InProgress" as const },
          ]
        : undefined,
    ),
    taskTypesFor: vi.fn(() => ["Job"]),
    me: vi.fn(() => "me@example.test"),
    writeState: vi.fn(async (fresh: BatchItem, to: string) => ({
      ok: true as const,
      item: { ...fresh, rev: fresh.rev + 1, fields: { ...fresh.fields, "System.State": to } },
    })),
    createChild: vi.fn(async (parent: BatchItem, type: string, fields: ChildFields) => ({
      ok: true as const,
      item: {
        id: 90,
        rev: 1,
        fields: { "System.WorkItemType": type, "System.Title": fields.title },
        url: "child",
      },
    })),
    taskAdded: vi.fn(),
    lastRunUrl: vi.fn((key: string) => (key === "repo-1/51" ? "https://run.test/9" : undefined)),
    branch: {
      checkOut: vi.fn(async () => undefined),
      openWorktree: vi.fn(async () => undefined),
      removeWorktree: vi.fn(async () => undefined),
      createPullRequest: vi.fn(async () => undefined),
      deleteBranch: vi.fn(async () => undefined),
      pull: vi.fn(async () => undefined),
      rebase: vi.fn(async () => undefined),
    },
    addDependency: vi.fn(async (fresh: BatchItem) => ({
      ok: true as const,
      item: { ...fresh, rev: fresh.rev + 1 },
    })),
    link: {
      pullRequests: vi.fn(() => ({
        mine: [
          {
            id: 57,
            repoId: "repo-1",
            title: "Add the saved card form",
            sourceBranch: "feature/24-saved-card",
          },
          {
            id: 58,
            repoId: "repo-1",
            title: "Store the card token",
            sourceBranch: "feature/24-card-token",
          },
        ],
        reviews: [
          {
            id: 61,
            repoId: "repo-1",
            title: "Retry a failed payment",
            sourceBranch: "feature/27-retry",
          },
        ],
      })),
      pullRequestRef: vi.fn(async () => ({ repoId: "repo-9", projectId: "proj-9" })),
      projectId: vi.fn(() => "proj-1"),
      listed: vi.fn(() => [
        {
          id: 24,
          title: "Pay with a saved card",
          type: "Mid",
          level: "requirement" as const,
          state: "Open",
          assignee: "You",
          branches: [],
        },
        {
          id: 33,
          title: "Remember the last address",
          type: "Defect",
          level: "bug" as const,
          state: "Open",
          branches: ["other"],
        },
        {
          id: 26,
          title: "Call the payments API",
          type: "Leaf",
          level: "task" as const,
          parentId: 24,
          branches: [],
        },
        {
          id: 29,
          title: "Handle an expired card",
          type: "Leaf",
          level: "task" as const,
          parentId: 31,
          branches: [],
        },
      ]),
      tasksNear: vi.fn(async () => [
        { id: 28, title: "Write the end-to-end test", type: "Leaf", state: "Open" },
      ]),
      branchesOf: vi.fn(() => []),
      pullRequestBranch: vi.fn(() => ({ repoId: "repo-1", name: "feature/24-saved-card" })),
      branchExists: vi.fn(async () => true),
      addLink: vi.fn(async () => ({ linked: true })),
      alsoLinkToParent: vi.fn(() => false),
      changed: vi.fn(),
    },
    assign: {
      heads: vi.fn(async (ids: readonly number[]) =>
        ids.flatMap((id) => (id === 40 ? [PARENT] : id === 41 ? [TOP] : [])),
      ),
      isAboveRequirement: vi.fn((type: string) => type === "Top"),
      descendants: vi.fn(async () => ({
        edges: [
          { source: null, target: 41 },
          { source: 41, target: 40 },
          { source: 40, target: 24 },
          { source: 41, target: 50 },
        ],
        facts: new Map([
          [50, { assignee: LEE, removed: false }],
          [24, { assignee: LEE, removed: false }],
        ]),
      })),
      teams: vi.fn(async () => [
        { name: "Team One", badge: "TO", members: [ANN, LEE, { name: "Cy Roe" }] },
      ]),
      icon: vi.fn(async (key: string) =>
        key === "aad.ann" ? ({ fsPath: "/ann.svg" } as never) : undefined,
      ),
      write: vi.fn(async (fresh: BatchItem, to: string | undefined) => ({
        ok: true as const,
        item: {
          ...fresh,
          rev: fresh.rev + 1,
          fields: { ...fresh.fields, "System.AssignedTo": to ? { displayName: to } : undefined },
        },
      })),
    },
  };
  return { menu, write };
}

const WORK_ITEM: MenuTarget = { kind: "workItem", id: 24, level: "requirement", typeName: "Story" };
const arg = (target: MenuTarget) => menuContext(target, {});

beforeEach(() => {
  vi.clearAllMocks();
  h.handlers.clear();
});

describe("the menu's commands (017 T007)", () => {
  it("registers every command of the catalogue that no other module owns, once", () => {
    const { menu } = deps();
    registerMenuCommands({ subscriptions: [] } as unknown as vscode.ExtensionContext, menu);
    expect([...h.handlers.keys()].sort()).toEqual(MENU_COMMANDS.map((e) => e.command).sort());
    const elsewhere = ACTION_CATALOG.filter((e) => !h.handlers.has(e.command)).map(
      (e) => e.command,
    );
    expect(elsewhere.sort()).toEqual([
      "romeo-azdo.autoCompletePullRequest",
      "romeo-azdo.cancelAutoComplete",
      "romeo-azdo.completePullRequest",
      "romeo-azdo.createBranch",
      "romeo-azdo.fixTeamRule",
      "romeo-azdo.hideBranchStatus",
      "romeo-azdo.publishPullRequest",
      "romeo-azdo.restartPullRequestMerge",
      "romeo-azdo.retargetPullRequest",
      "romeo-azdo.reviewPullRequest",
      "romeo-azdo.showCiFailure",
      "romeo-azdo.snoozeAlert",
      "romeo-azdo.snoozeWarning",
      "romeo-azdo.unsnoozeAlerts",
      "romeo-azdo.votePullRequest",
    ]);
  });

  it("the commands of other modules are really registered there", async () => {
    const { readFileSync } = await import("node:fs");
    const sources = ["branches", "ci", "pullRequests", "reviews", "rules", "snooze"]
      .map((f) => readFileSync(`src/commands/${f}.ts`, "utf8"))
      .join("\n");
    for (const e of ACTION_CATALOG.filter(
      (x) => !h.handlers.has(x.command) && !MENU_COMMANDS.includes(x),
    ))
      expect(sources, e.command).toContain(`"${e.command}"`);
  });

  it("copies the id and the link, opens the item, as before the menu was one module", async () => {
    const { menu } = deps();
    registerMenuCommands({ subscriptions: [] } as unknown as vscode.ExtensionContext, menu);
    await h.handlers.get("romeo-azdo.copyId")!(arg(WORK_ITEM));
    expect(h.writeText).toHaveBeenCalledWith("24");
    await h.handlers.get("romeo-azdo.copyLink")!(arg(WORK_ITEM));
    expect(menu.page).toHaveBeenCalledWith({ type: "copyLink", id: 24 });
    await h.handlers.get("romeo-azdo.details.openCard")!(arg(WORK_ITEM));
    expect(menu.openDetails).toHaveBeenCalledWith(24);
    const pr: MenuTarget = { kind: "pullRequest", key: "repo-1/51", id: 51, workItems: [] };
    await h.handlers.get("romeo-azdo.openPullRequest")!(arg(pr));
    await h.handlers.get("romeo-azdo.copyPullRequestLink")!(arg(pr));
    expect(menu.page).toHaveBeenCalledWith({ type: "openPullRequest", key: "repo-1/51" });
    expect(menu.page).toHaveBeenCalledWith({ type: "copyPullRequestLink", key: "repo-1/51" });
  });

  it("does nothing for an argument that is not a target, or for a target of another kind", async () => {
    const { menu } = deps();
    registerMenuCommands({ subscriptions: [] } as unknown as vscode.ExtensionContext, menu);
    for (const bad of [undefined, "24", { adoKind: "none" }]) {
      await h.handlers.get("romeo-azdo.copyId")!(bad);
      await h.handlers.get("romeo-azdo.menu.changeState")!(bad);
      await h.handlers.get("romeo-azdo.menu.addTask")!(bad);
    }
    await h.handlers.get("romeo-azdo.copyId")!(
      arg({ kind: "pullRequest", key: "r/1", id: 1, workItems: [] }),
    );
    expect(h.writeText).not.toHaveBeenCalled();
    expect(h.info).not.toHaveBeenCalled();
  });

  it("Open last CI run opens the run held for the pull request, or says there is none", async () => {
    const { menu } = deps();
    registerMenuCommands({ subscriptions: [] } as unknown as vscode.ExtensionContext, menu);
    const pr = (key: string): MenuTarget => ({ kind: "pullRequest", key, id: 51, workItems: [] });
    await h.handlers.get("romeo-azdo.menu.openRun")!(arg(pr("repo-1/51")));
    expect(h.open).toHaveBeenCalledWith("https://run.test/9");
    await h.handlers.get("romeo-azdo.menu.openRun")!(arg(pr("repo-1/99")));
    expect(h.open).toHaveBeenCalledTimes(1);
    expect(h.info).toHaveBeenCalledWith("This pull request has no CI run yet.");
  });

  it("runEntry calls the command of another module with the target's context", async () => {
    const { menu } = deps();
    const entry = ACTION_CATALOG.find((e) => e.action === "createBranch")!;
    await runEntry(menu, entry, WORK_ITEM);
    expect(h.execute).toHaveBeenCalledWith("romeo-azdo.createBranch", arg(WORK_ITEM));
  });
});

describe("the open and copy entries (017 US1)", () => {
  const run = (menu: MenuDeps, action: string, target: MenuTarget) =>
    runEntry(
      menu,
      ACTION_CATALOG.find((e) => e.action === action)!,
      target,
    );
  const pr = (workItems: number[]): MenuTarget => ({
    kind: "pullRequest",
    key: "repo-1/61",
    id: 61,
    workItems,
  });

  it("opens a work item in the timeline and in Azure DevOps", async () => {
    const { menu } = deps();
    await run(menu, "openInTimeline", WORK_ITEM);
    await run(menu, "openInAzure", WORK_ITEM);
    expect(menu.openTimeline).toHaveBeenCalledWith(24);
    expect(menu.openWeb).toHaveBeenCalledWith(24);
  });

  it("copies the type as the process names it, the id and the trimmed title", async () => {
    const { menu } = deps();
    await run(menu, "copyIdAndTitle", WORK_ITEM);
    expect(h.writeText).toHaveBeenCalledWith("Product Backlog Item 24: Pay with a saved card");
    expect(h.status).toHaveBeenCalledWith(
      "Copied: Product Backlog Item 24: Pay with a saved card",
      3000,
    );
  });

  it("copies PR <id>: <title> for a pull request", async () => {
    const { menu } = deps();
    await run(menu, "copyIdAndTitle", pr([]));
    expect(h.writeText).toHaveBeenCalledWith("PR 61: Fix the login");
  });

  it("copies nothing and says so when the title is not held", async () => {
    const { menu } = deps();
    await run(menu, "copyIdAndTitle", { ...WORK_ITEM, id: 99 });
    expect(h.writeText).not.toHaveBeenCalled();
    expect(h.info).toHaveBeenCalled();
  });

  it("a pull request with one work item opens it at once", async () => {
    const { menu } = deps();
    await run(menu, "openWorkItemInDetails", pr([24]));
    await run(menu, "openWorkItemInAzure", pr([24]));
    expect(menu.openDetails).toHaveBeenCalledWith(24);
    expect(menu.openWeb).toHaveBeenCalledWith(24);
    expect(h.pick).not.toHaveBeenCalled();
  });

  it("a pull request with several work items asks which", async () => {
    const { menu } = deps();
    h.pick.mockImplementationOnce(async (items: { id: number }[]) => items[1]);
    await run(menu, "openWorkItemInTimeline", pr([24, 31]));
    const [items, options] = h.pick.mock.calls[0]!;
    expect(items.map((i: { label: string }) => i.label)).toEqual([
      "#24 Pay with a saved card",
      "#31 Show the order history",
    ]);
    expect(options).toEqual({
      title: "PR 61 is linked to several work items",
      placeHolder: "Select a work item",
    });
    expect(menu.openTimeline).toHaveBeenCalledWith(31);
  });

  it("does nothing when the pick is cancelled", async () => {
    const { menu } = deps();
    h.pick.mockResolvedValueOnce(undefined);
    await run(menu, "openWorkItemInDetails", pr([24, 31]));
    expect(menu.openDetails).not.toHaveBeenCalled();
  });
});

function fakeQuickPick() {
  const qp = {
    title: "",
    placeholder: "",
    busy: false,
    enabled: true,
    ignoreFocusOut: false,
    items: [] as {
      label: string;
      name?: string;
      current?: boolean;
      description?: string;
      detail?: string;
      iconPath?: unknown;
      row?: unknown;
    }[],
    activeItems: [] as unknown[],
    matchOnDescription: false,
    matchOnDetail: false,
    selectedItems: [] as unknown[],
    value: "",
    change: () => undefined as void,
    onDidChangeValue: (f: () => void) => void (qp.change = f),
    accept: () => undefined as void,
    hide: () => undefined as void,
    onDidAccept: (f: () => void) => void (qp.accept = f),
    onDidHide: (f: () => void) => void (qp.hide = f),
    show: vi.fn(),
    dispose: vi.fn(),
  };
  h.createQuickPick.mockReturnValue(qp);
  return qp;
}

describe("Change state… (017 FR-006)", () => {
  const start = async (menu: MenuDeps) => {
    const qp = fakeQuickPick();
    const done = runEntry(
      menu,
      ACTION_CATALOG.find((e) => e.action === "changeState")!,
      WORK_ITEM,
    );
    await vi.waitFor(() => expect(qp.items.length).toBeGreaterThan(0));
    return { qp, done };
  };

  it("lists the states of the type, marks the current one and writes the picked one", async () => {
    const { menu, write } = deps({
      read: vi.fn(async () => ({
        ...item(5),
        fields: { "System.WorkItemType": "Story", "System.State": "Alpha" },
      })),
    });
    const { qp, done } = await start(menu);
    expect(qp.busy).toBe(false);
    expect(qp.items.map((i) => [i.label, i.description])).toEqual([
      ["Alpha", "current"],
      ["Beta", "In progress"],
    ]);
    qp.selectedItems = [qp.items[1]];
    qp.accept();
    await done;
    expect(menu.writeState).toHaveBeenCalledWith(expect.objectContaining({ rev: 5 }), "Beta");
    expect(write.read).toHaveBeenCalledTimes(1);
    expect(write.applied).toHaveBeenCalledWith(expect.objectContaining({ rev: 6 }));
    expect(write.info).toHaveBeenCalledWith("24 moved to Beta.");
    expect(qp.dispose).toHaveBeenCalled();
  });

  it("calls afterMove with the item before and the one written, without waiting for it (029 US2)", async () => {
    const afterMove = vi.fn(() => new Promise<void>(() => {}));
    const { menu } = deps({
      read: vi.fn(async () => ({
        ...item(5),
        fields: { "System.WorkItemType": "Story", "System.State": "Alpha" },
      })),
    });
    menu.afterMove = afterMove;
    const { qp, done } = await start(menu);
    qp.selectedItems = [qp.items[1]];
    qp.accept();
    await done;
    expect(afterMove).toHaveBeenCalledWith(
      expect.objectContaining({ rev: 5 }),
      expect.objectContaining({ rev: 6 }),
    );
    const none = deps();
    none.menu.afterMove = vi.fn();
    const again = await start(none.menu);
    again.qp.hide();
    await again.done;
    expect(none.menu.afterMove).not.toHaveBeenCalled();
  });

  it("picking the current state, or closing, writes nothing", async () => {
    const { menu } = deps({
      read: vi.fn(async () => ({
        ...item(5),
        fields: { "System.WorkItemType": "Story", "System.State": "Alpha" },
      })),
    });
    const { qp, done } = await start(menu);
    qp.selectedItems = [qp.items[0]];
    qp.accept();
    await done;
    expect(menu.writeState).not.toHaveBeenCalled();
    const second = deps();
    const again = fakeQuickPick();
    const closed = runEntry(
      second.menu,
      ACTION_CATALOG.find((e) => e.action === "changeState")!,
      WORK_ITEM,
    );
    await vi.waitFor(() => expect(again.items.length).toBeGreaterThan(0));
    again.hide();
    await closed;
    expect(second.menu.writeState).not.toHaveBeenCalled();
  });

  it("says when no state is known for the type", async () => {
    const { menu } = deps({ read: vi.fn(async () => item(5, "Unknown")) });
    const qp = fakeQuickPick();
    const done = runEntry(
      menu,
      ACTION_CATALOG.find((e) => e.action === "changeState")!,
      {
        ...WORK_ITEM,
        typeName: "Unknown",
      },
    );
    await vi.waitFor(() => expect(qp.items.length).toBeGreaterThan(0));
    expect(qp.items[0]?.label).toBe("No states are known for this type");
    qp.hide();
    await done;
    expect(menu.writeState).not.toHaveBeenCalled();
  });

  it("a stale revision says so and is not a success", async () => {
    const { menu, write } = deps({
      read: vi.fn(async () => ({
        ...item(5),
        fields: { "System.WorkItemType": "Story", "System.State": "Alpha" },
      })),
    });
    vi.mocked(menu.writeState).mockResolvedValueOnce({ ok: false, error: { kind: "conflict" } });
    const { qp, done } = await start(menu);
    qp.selectedItems = [qp.items[1]];
    qp.accept();
    await done;
    expect(write.error).toHaveBeenCalledWith(expect.stringContaining("changed in Azure DevOps"));
    expect(write.info).not.toHaveBeenCalled();
    expect(write.read).toHaveBeenCalledTimes(2);
  });
});

describe("Fill field value… (029 FR-007)", () => {
  const entry = ACTION_CATALOG.find((e) => e.action === "fillField")!;
  it("calls fill with the item's id", async () => {
    const { menu } = deps();
    const fill = vi.fn();
    await runEntry({ ...menu, fill }, entry, WORK_ITEM);
    expect(fill).toHaveBeenCalledWith(24);
  });
  it("does nothing, without error, when fill is not wired", async () => {
    const { menu } = deps();
    await expect(runEntry(menu, entry, WORK_ITEM)).resolves.toBeUndefined();
  });
});

describe("Add task… (017 FR-008)", () => {
  const add = (menu: MenuDeps) =>
    runEntry(
      menu,
      ACTION_CATALOG.find((e) => e.action === "addTask")!,
      WORK_ITEM,
    );
  const parent = {
    ...item(5),
    fields: {
      "System.WorkItemType": "Story",
      "System.IterationPath": "P\\Sprint 1",
      "System.AreaPath": "P\\Area",
    },
  };

  it("creates the task in the item's sprint and area, assigned to me", async () => {
    const { menu, write } = deps({ read: vi.fn(async () => parent) });
    h.input.mockResolvedValueOnce("  Wire it up ");
    await add(menu);
    expect(h.pick).not.toHaveBeenCalled();
    expect(menu.createChild).toHaveBeenCalledWith(parent, "Job", {
      title: "Wire it up",
      assignedTo: "me@example.test",
      iterationPath: "P\\Sprint 1",
      areaPath: "P\\Area",
    });
    expect(menu.taskAdded).toHaveBeenCalledWith(parent, expect.objectContaining({ id: 90 }));
    expect(write.info).toHaveBeenCalledWith("Job 90 created under 24.");
  });

  it("asks which task type when the level has several", async () => {
    const { menu } = deps({ read: vi.fn(async () => parent) });
    vi.mocked(menu.taskTypesFor).mockReturnValue(["Job", "Chore"]);
    h.pick.mockImplementationOnce(async (items: { label: string }[]) => items[1]);
    h.input.mockResolvedValueOnce("Title");
    await add(menu);
    expect(menu.createChild).toHaveBeenCalledWith(parent, "Chore", expect.anything());
  });

  it("writes nothing without a title, a task type or a signed-in user", async () => {
    const { menu } = deps({ read: vi.fn(async () => parent) });
    h.input.mockResolvedValueOnce(undefined);
    await add(menu);
    vi.mocked(menu.taskTypesFor).mockReturnValueOnce([]);
    await add(menu);
    vi.mocked(menu.me).mockReturnValueOnce(undefined);
    await add(menu);
    expect(menu.createChild).not.toHaveBeenCalled();
    expect(menu.taskAdded).not.toHaveBeenCalled();
  });

  it("a refusal is shown and no task is added to the views", async () => {
    const { menu, write } = deps({ read: vi.fn(async () => parent) });
    vi.mocked(menu.createChild).mockResolvedValueOnce({
      ok: false,
      error: { kind: "refused", message: "No." },
    });
    h.input.mockResolvedValueOnce("Title");
    await add(menu);
    expect(write.error).toHaveBeenCalledWith("Story 24 was not changed: No.");
    expect(menu.taskAdded).not.toHaveBeenCalled();
  });
});

describe("Add a predecessor / successor by ID… (017 FR-010)", () => {
  const run = (menu: MenuDeps, action: "addPredecessor" | "addSuccessor") =>
    runEntry(
      menu,
      ACTION_CATALOG.find((e) => e.action === action)!,
      WORK_ITEM,
    );
  const other = (id: number): BatchItem => ({
    id,
    rev: 1,
    fields: { "System.WorkItemType": "Product Backlog Item", "System.Title": "Show the history" },
    url: `https://example.test/org/_apis/wit/workItems/${id}`,
  });
  const own = (relations: BatchItem["relations"] = []): BatchItem => ({
    ...item(5),
    url: "https://example.test/org/_apis/wit/workItems/24",
    relations,
  });
  const readBoth = (relations?: BatchItem["relations"]) =>
    vi.fn(async (id: number) => (id === 24 ? own(relations) : id === 31 ? other(31) : undefined));

  it("asks for the id, confirms in a modal, then writes the reverse link behind the rev", async () => {
    const { menu, write } = deps({ read: readBoth() });
    h.input.mockResolvedValueOnce("31");
    h.info.mockResolvedValueOnce("Add");
    await run(menu, "addPredecessor");
    const options = h.input.mock.calls[0]![0] as {
      title: string;
      prompt: string;
      validateInput: (v: string) => string | undefined;
    };
    expect(options.title).toBe("Add a predecessor to 24");
    expect(options.prompt).toBe("The ID of the predecessor work item");
    expect(options.validateInput("24")).toBe("A work item cannot be its own predecessor");
    expect(options.validateInput("12a")).toBe("Type a number");
    expect(options.validateInput("31")).toBeUndefined();
    expect(h.info).toHaveBeenCalledWith(
      "Add predecessor?",
      {
        modal: true,
        detail:
          "Product Backlog Item 31: Show the history\nbecomes a predecessor of\nProduct Backlog Item 24: Pay with a saved card",
      },
      "Add",
    );
    expect(menu.addDependency).toHaveBeenCalledWith(
      expect.objectContaining({ id: 24, rev: 5 }),
      "System.LinkTypes.Dependency-Reverse",
      "https://example.test/org/_apis/wit/workItems/31",
    );
    expect(write.info).toHaveBeenCalledWith("24: 31 added as predecessor");
  });

  it("a successor uses the forward link", async () => {
    const { menu, write } = deps({ read: readBoth() });
    h.input.mockResolvedValueOnce("31");
    h.info.mockResolvedValueOnce("Add");
    await run(menu, "addSuccessor");
    expect(menu.addDependency).toHaveBeenCalledWith(
      expect.anything(),
      "System.LinkTypes.Dependency-Forward",
      expect.any(String),
    );
    expect(write.info).toHaveBeenCalledWith("24: 31 added as successor");
  });

  it("says when the other item is not found, and writes nothing", async () => {
    const { menu, write } = deps({ read: readBoth() });
    h.input.mockResolvedValueOnce("99");
    await run(menu, "addPredecessor");
    expect(write.error).toHaveBeenCalledWith("Work item 99 was not found.");
    expect(h.info).not.toHaveBeenCalled();
    expect(menu.addDependency).not.toHaveBeenCalled();
  });

  it("writes nothing when the input or the modal is dismissed", async () => {
    const { menu } = deps({ read: readBoth() });
    h.input.mockResolvedValueOnce(undefined);
    await run(menu, "addPredecessor");
    h.input.mockResolvedValueOnce("31");
    h.info.mockResolvedValueOnce(undefined);
    await run(menu, "addPredecessor");
    expect(menu.addDependency).not.toHaveBeenCalled();
  });

  it("refuses the reverse link and an existing link from the fresh relations", async () => {
    const relations = [
      {
        rel: "System.LinkTypes.Dependency-Forward",
        url: "https://example.test/org/_apis/wit/workItems/31",
      },
    ];
    const { menu, write } = deps({ read: readBoth(relations) });
    h.input.mockResolvedValue("31");
    h.info.mockResolvedValue("Add");
    await run(menu, "addPredecessor");
    expect(write.error).toHaveBeenCalledWith(
      "#31 is already a successor of 24: it cannot be both.",
    );
    await run(menu, "addSuccessor");
    expect(write.error).toHaveBeenCalledWith("#31 is already a successor of 24.");
    expect(menu.addDependency).not.toHaveBeenCalled();
    expect(write.info).not.toHaveBeenCalled();
  });

  it("a stale revision says so and writes nothing more", async () => {
    const { menu, write } = deps({ read: readBoth() });
    vi.mocked(menu.addDependency).mockResolvedValueOnce({
      ok: false,
      error: { kind: "conflict" },
    });
    h.input.mockResolvedValueOnce("31");
    h.info.mockResolvedValueOnce("Add");
    await run(menu, "addSuccessor");
    expect(write.error).toHaveBeenCalledWith(expect.stringContaining("changed in Azure DevOps"));
  });
});

describe("the write helper (017 FR-014, FR-015)", () => {
  const change = (result: Awaited<ReturnType<Parameters<typeof writeItem>[2]["write"]>>) => ({
    write: vi.fn(async () => result),
    done: (before: BatchItem, after: BatchItem) => `#24 rev ${before.rev} to ${after.rev}`,
  });

  it("one read, one write on the revision it read; the views take the answer", async () => {
    const { write } = deps();
    const c = change({ ok: true, item: item(6) });
    expect(await writeItem(write, 24, c)).toBe("written");
    expect(write.read).toHaveBeenCalledTimes(1);
    expect(c.write).toHaveBeenCalledTimes(1);
    expect(c.write).toHaveBeenCalledWith(expect.objectContaining({ rev: 5 }));
    expect(write.applied).toHaveBeenCalledWith(expect.objectContaining({ rev: 6 }));
    expect(write.info).toHaveBeenCalledWith("#24 rev 5 to 6");
    expect(write.error).not.toHaveBeenCalled();
  });

  it("a stale revision writes nothing, says so with the type, and reads the item again", async () => {
    const read = vi.fn().mockResolvedValueOnce(item(5)).mockResolvedValueOnce(item(7));
    const { write } = deps({ read });
    expect(await writeItem(write, 24, change({ ok: false, error: { kind: "conflict" } }))).toBe(
      "conflict",
    );
    expect(write.error).toHaveBeenCalledWith(
      "Story 24 changed in Azure DevOps since it was read: nothing was written. It has been read again; try once more.",
    );
    expect(read).toHaveBeenCalledTimes(2);
    expect(write.applied).toHaveBeenCalledWith(expect.objectContaining({ rev: 7 }));
    expect(write.info).not.toHaveBeenCalled();
  });

  it("a refusal shows Azure DevOps' message and changes nothing in the views", async () => {
    const { write } = deps();
    expect(
      await writeItem(
        write,
        24,
        change({ ok: false, error: { kind: "refused", message: "Not allowed." } }),
      ),
    ).toBe("refused");
    expect(write.error).toHaveBeenCalledWith("Story 24 was not changed: Not allowed.");
    expect(write.applied).not.toHaveBeenCalled();
  });

  it("an item that cannot be read is not written", async () => {
    const c = change({ ok: true, item: item(6) });
    const { write } = deps({ read: vi.fn(async () => undefined) });
    expect(await writeItem(write, 24, c)).toBe("unreadable");
    expect(c.write).not.toHaveBeenCalled();
    expect(write.error).toHaveBeenCalledWith(
      "Work item 24 could not be read: nothing was written.",
    );
  });

  it("a request that fails is reported, never thrown", async () => {
    const { write } = deps();
    const c = { write: vi.fn().mockRejectedValue(new Error("offline")), done: () => "" };
    expect(await writeItem(write, 24, c)).toBe("failed");
    expect(write.error).toHaveBeenCalledWith("Story 24 was not changed: offline");
    const bad = deps({ read: vi.fn().mockRejectedValue(new Error("offline")) }).write;
    expect(await writeItem(bad, 24, c)).toBe("unreadable");
  });
});

describe("All actions… of the Details panel (017 FR-013)", () => {
  it("lists the catalogue entries of the item with separators, then Reload; a pick runs it", async () => {
    const { menu } = deps();
    const reload = vi.fn();
    h.pick.mockImplementationOnce(async (items: { label: string }[]) =>
      items.find((i) => i.label === "Copy ID"),
    );
    const flags = { sameProject: true, onTimeline: true, canAddTask: true, defaultBranch: "main" };
    await showActionsQuickPick(menu, WORK_ITEM, flags, reload);
    const [items, options] = h.pick.mock.calls.at(-1) as [
      { label: string; kind?: number }[],
      { title: string },
    ];
    expect(options.title).toBe("Product Backlog Item 24: Pay with a saved card");
    const labels = items.map((i) => (i.kind === -1 ? "-" : i.label));
    expect(labels.slice(0, 7)).toEqual([
      "Open in Details panel",
      "Open in Sprint timeline",
      "Open in Azure DevOps",
      "-",
      "Assign to…",
      "Add task…",
      "-",
    ]);
    // A titled separator names each submenu (055/FR-006).
    const titled = items.filter((i) => i.kind === -1 && i.label).map((i) => i.label);
    expect(titled).toEqual(["Link", "Copy"]);
    expect(labels.slice(-3)).toEqual(["Copy link", "-", "Reload"]);
    expect(labels).toContain("Add task…");
    expect(h.writeText).toHaveBeenCalledWith("24");
    expect(reload).not.toHaveBeenCalled();
  });

  it("Reload runs the reload; an item of another project has Open and Copy only", async () => {
    const { menu } = deps();
    const reload = vi.fn();
    h.pick.mockImplementationOnce(async (items: { label: string }[]) =>
      items.find((i) => i.label === "Reload"),
    );
    await showActionsQuickPick(menu, WORK_ITEM, {}, reload);
    const [items] = h.pick.mock.calls.at(-1) as [{ label: string; kind?: number }[]];
    expect(items.map((i) => i.label).filter(Boolean)).toEqual([
      "Open in Details panel",
      "Open in Azure DevOps",
      "Copy",
      "Copy ID and title",
      "Copy ID",
      "Copy link",
      "Reload",
    ]);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("Assign to… (017 FR-007)", () => {
  const read = vi.fn(async () => ({
    ...item(5),
    fields: {
      "System.WorkItemType": "Story",
      "System.Title": "Pay",
      "System.Parent": 40,
      "System.AssignedTo": { displayName: "Lee Chen", uniqueName: "lee@example.test" },
    },
  }));
  const start = async (menu: MenuDeps) => {
    const qp = fakeQuickPick();
    const done = runEntry(
      menu,
      ACTION_CATALOG.find((e) => e.action === "assignTo")!,
      WORK_ITEM,
    );
    await vi.waitFor(() => expect(qp.items.length).toBeGreaterThan(0));
    return { qp, done };
  };
  const shape = (qp: ReturnType<typeof fakeQuickPick>) =>
    qp.items.map((i) =>
      i.label === "" || !i.description ? i.label : `${i.label} | ${i.description}`,
    );

  it("shows the parent's assignee and the team, then the counts, in place, with Unassigned last", async () => {
    const { menu } = deps({ read });
    const { qp, done } = await start(menu);
    await vi.waitFor(() => expect(qp.busy).toBe(false));
    expect(shape(qp)).toEqual([
      "Assigned to the parent · Mid #40",
      "Ann Lee | TO",
      "Most work under Top #41 · Top title",
      "Lee Chen | current",
      "Team members",
      "Cy Roe | TO",
      "",
      "$(circle-slash) Unassigned | remove the assignee",
    ]);
    expect(menu.assign.descendants).toHaveBeenCalledTimes(1);
    expect(menu.assign.descendants).toHaveBeenCalledWith(41);
    qp.hide();
    await done;
  });

  it("first draws without counts, a Counting row, then replaces the items", async () => {
    const { menu } = deps({ read });
    let release: (v: never) => void = () => undefined;
    vi.mocked(menu.assign.descendants).mockReturnValueOnce(
      new Promise((resolve) => (release = resolve as never)),
    );
    const { qp, done } = await start(menu);
    expect(qp.busy).toBe(true);
    expect(qp.items.some((i) => i.label.includes("Counting"))).toBe(true);
    release({ edges: [], facts: new Map() } as never);
    await vi.waitFor(() => expect(qp.busy).toBe(false));
    expect(qp.items.some((i) => i.label.includes("Counting"))).toBe(false);
    qp.hide();
    await done;
  });

  it("puts the photo icon of a person in once it is ready, `account` until then", async () => {
    const { menu } = deps({ read });
    const { qp, done } = await start(menu);
    await vi.waitFor(() =>
      expect(qp.items.find((i) => i.label === "Ann Lee")?.iconPath).toEqual({ fsPath: "/ann.svg" }),
    );
    expect(qp.items.find((i) => i.label === "Cy Roe")?.iconPath).toMatchObject({ id: "account" });
    qp.hide();
    await done;
  });

  it("writes the sign-in name of the picked person and says so", async () => {
    const { menu, write } = deps({ read });
    const { qp, done } = await start(menu);
    await vi.waitFor(() => expect(qp.busy).toBe(false));
    qp.selectedItems = [qp.items.find((i) => i.label === "Ann Lee")];
    qp.accept();
    await done;
    expect(menu.assign.write).toHaveBeenCalledWith(
      expect.objectContaining({ rev: 5 }),
      "ann@example.test",
    );
    expect(write.read).toHaveBeenCalledTimes(1);
    expect(write.info).toHaveBeenCalledWith("Story 24 assigned to Ann Lee.");
  });

  it("Unassigned removes the assignee", async () => {
    const { menu, write } = deps({ read });
    const { qp, done } = await start(menu);
    await vi.waitFor(() => expect(qp.busy).toBe(false));
    qp.selectedItems = [qp.items.at(-1)];
    qp.accept();
    await done;
    expect(menu.assign.write).toHaveBeenCalledWith(expect.anything(), undefined);
    expect(write.info).toHaveBeenCalledWith("Story 24 unassigned.");
  });

  it("the current assignee, or closing, writes nothing", async () => {
    const { menu } = deps({ read });
    const { qp, done } = await start(menu);
    await vi.waitFor(() => expect(qp.busy).toBe(false));
    qp.selectedItems = [qp.items.find((i) => i.label === "Lee Chen")];
    qp.accept();
    await done;
    expect(menu.assign.write).not.toHaveBeenCalled();
  });

  it("a stale revision says so and is not a success", async () => {
    const { menu, write } = deps({ read });
    vi.mocked(menu.assign.write).mockResolvedValueOnce({ ok: false, error: { kind: "conflict" } });
    const { qp, done } = await start(menu);
    await vi.waitFor(() => expect(qp.busy).toBe(false));
    qp.selectedItems = [qp.items.find((i) => i.label === "Ann Lee")];
    qp.accept();
    await done;
    expect(write.error).toHaveBeenCalledWith(expect.stringContaining("changed in Azure DevOps"));
    expect(write.info).not.toHaveBeenCalled();
  });

  it("works without counts when the query fails", async () => {
    const { menu } = deps({ read });
    vi.mocked(menu.assign.descendants).mockRejectedValueOnce(new Error("x"));
    const { qp, done } = await start(menu);
    await vi.waitFor(() => expect(qp.busy).toBe(false));
    expect(qp.items.some((i) => i.label.startsWith("Cy Roe"))).toBe(true);
    qp.hide();
    await done;
  });
});

describe("Link to a PR… and Link to a work item… (017 FR-009)", () => {
  const prTarget = (workItems: number[] = [24]): MenuTarget => ({
    kind: "pullRequest",
    key: "repo-1/57",
    id: 57,
    workItems,
  });
  const read = vi.fn(async () => item(5));
  const go = (menu: MenuDeps, action: string, target: MenuTarget) => {
    registerMenuCommands({ subscriptions: [] }, menu);
    const entry = ACTION_CATALOG.find((e) => e.action === action);
    return h.handlers.get(entry?.command ?? "")?.(arg(target));
  };

  it("offers my PRs and the ones I review, then the typed one, and links the picked PR", async () => {
    const { menu, write } = deps({ read });
    h.pick.mockImplementationOnce(async (items: { label: string; pr?: unknown }[]) => items[0]);
    await go(menu, "linkToPullRequest", WORK_ITEM);
    const [items, options] = h.pick.mock.calls[0] as [
      { label: string; detail?: string }[],
      { title: string },
    ];
    expect(options.title).toBe("Link a PR to work item 24");
    expect(items.map((i) => i.label)).toEqual([
      "PR 57: Add the saved card form",
      "PR 58: Store the card token",
      "PR 61: Retry a failed payment",
      "Another one, by its number…",
    ]);
    expect(items[0]?.detail).toBe("feature/24-saved-card");
    expect(menu.link.addLink).toHaveBeenCalledWith(
      expect.objectContaining({ id: 24 }),
      "vstfs:///Git/PullRequestId/proj-1%2frepo-1%2f57",
      "Pull Request",
    );
    expect(write.info).toHaveBeenCalledWith("24: PR 57 linked");
    expect(menu.link.changed).toHaveBeenCalled();
  });

  it("leaves out the PRs the item already has and asks a number for another one", async () => {
    const linked: BatchItem = {
      ...item(5),
      relations: [
        {
          rel: "ArtifactLink",
          url: "vstfs:///Git/PullRequestId/proj-1%2frepo-1%2f57",
          attributes: { name: "Pull Request" },
        },
      ],
    };
    const { menu } = deps({ read: vi.fn(async () => linked) });
    h.pick.mockImplementationOnce(async (items: { label: string }[]) => items.at(-1));
    h.input.mockResolvedValueOnce("70");
    await go(menu, "linkToPullRequest", WORK_ITEM);
    const [items] = h.pick.mock.calls[0] as [{ label: string }[]];
    expect(items.map((i) => i.label)).not.toContain("PR 57: Add the saved card form");
    const box = h.input.mock.calls[0]?.[0] as {
      title: string;
      placeHolder: string;
      validateInput: (v: string) => string | undefined;
    };
    expect(box.placeHolder).toBe("PR to link to work item 24");
    expect(box.validateInput("12a")).toBe("Type a number");
    expect(box.validateInput("12")).toBeUndefined();
    expect(menu.link.pullRequestRef).toHaveBeenCalledWith(70);
    expect(menu.link.addLink).toHaveBeenCalledWith(
      expect.anything(),
      "vstfs:///Git/PullRequestId/proj-9%2frepo-9%2f70",
      "Pull Request",
    );
  });

  it("writes nothing when the pick is closed, and says when the link was already there", async () => {
    const { menu, write } = deps({ read });
    h.pick.mockResolvedValueOnce(undefined);
    await go(menu, "linkToPullRequest", WORK_ITEM);
    expect(menu.link.addLink).not.toHaveBeenCalled();
    h.pick.mockImplementationOnce(async (items: unknown[]) => items[0]);
    vi.mocked(menu.link.addLink).mockResolvedValueOnce({ linked: false });
    await go(menu, "linkToPullRequest", WORK_ITEM);
    expect(write.info).toHaveBeenCalledWith("24: PR 57 is already linked");
  });

  it("Link to a work item…: the typed number first, the tasks near the PR, then the list", async () => {
    const { menu, write } = deps({ read });
    const qp = fakeQuickPick();
    const done = go(menu, "linkToWorkItem", prTarget());
    await vi.waitFor(() => expect(qp.show).toHaveBeenCalled());
    expect(qp.title).toBe("Link PR 57 to a work item");
    expect(qp.placeholder).toBe("Type a work item number, or pick one");
    await vi.waitFor(() => expect(qp.busy).toBe(false));
    const labels = qp.items.map((i) => i.label);
    expect(labels).toEqual([
      "Tasks of the PR's work items",
      "28 Write the end-to-end test",
      "Your list",
      "33 Remember the last address",
    ]);
    expect(qp.items.find((i) => i.label.startsWith("33"))?.description).toBe("Defect · Open");
    // typed, even when no list has it
    qp.value = "45";
    (qp as unknown as { change: () => void }).change();
    expect(qp.items[0]).toMatchObject({ label: "45", description: "Link PR 57 to it" });
    qp.selectedItems = [qp.items[0]];
    qp.accept();
    await done;
    expect(menu.link.addLink).toHaveBeenCalledWith(
      expect.objectContaining({ id: 24 }),
      "vstfs:///Git/PullRequestId/proj-1%2frepo-1%2f57",
      "Pull Request",
    );
    expect(write.info).toHaveBeenCalledWith("45: PR 57 linked");
  });
});

describe("Link branch to a task… and to a work item… (017 FR-009)", () => {
  const BRANCH: MenuTarget = {
    kind: "branch",
    repoId: "repo-1",
    name: "feature/24-saved-card",
    workItem: 24,
  };
  const go = (menu: MenuDeps, action: string, target: MenuTarget = BRANCH) => {
    registerMenuCommands({ subscriptions: [] }, menu);
    const entry = ACTION_CATALOG.find((e) => e.action === action);
    return h.handlers.get(entry?.command ?? "")?.(arg(target));
  };

  it("lists the tasks, those of the branch's work item first, and links the picked one", async () => {
    const { menu, write } = deps({ read: vi.fn(async () => ({ ...item(5), id: 26 })) });
    h.pick.mockImplementationOnce(async (items: unknown[]) => items[0]);
    await go(menu, "linkBranchToTask");
    const [items, options] = h.pick.mock.calls[0] as [
      { label: string; detail?: string }[],
      { title: string },
    ];
    expect(options.title).toBe("Link feature/24-saved-card to a task");
    expect(items.map((i) => [i.label, i.detail])).toEqual([
      ["26 Call the payments API", "Task of 24"],
      ["29 Handle an expired card", "Task of 31"],
    ]);
    expect(menu.link.addLink).toHaveBeenCalledWith(
      expect.anything(),
      "vstfs:///Git/Ref/proj-1%2Frepo-1%2FGBfeature%2F24-saved-card",
      "Branch",
    );
    expect(write.info).toHaveBeenCalledWith("26: branch feature/24-saved-card linked");
  });

  describe("also to the parent (romeo-azdo.branches.alsoLinkToParent)", () => {
    const pickFirst = () => h.pick.mockImplementationOnce(async (items: unknown[]) => items[0]);
    const idsLinked = (menu: MenuDeps) =>
      vi.mocked(menu.link.addLink).mock.calls.map(([fresh]) => (fresh as { id: number }).id);

    it("off: only the task is linked", async () => {
      const { menu } = deps({ read: vi.fn(async (id: number) => ({ ...item(5), id })) });
      pickFirst();
      await go(menu, "linkBranchToTask");
      expect(idsLinked(menu)).toEqual([26]);
    });

    it("on: the task and its parent are linked", async () => {
      const { menu } = deps({ read: vi.fn(async (id: number) => ({ ...item(5), id })) });
      vi.mocked(menu.link.alsoLinkToParent).mockReturnValue(true);
      pickFirst();
      await go(menu, "linkBranchToTask");
      expect(idsLinked(menu)).toEqual([26, 24]);
    });

    it("on: a parent that has the branch is skipped without a word", async () => {
      const { menu, write } = deps({ read: vi.fn(async (id: number) => ({ ...item(5), id })) });
      vi.mocked(menu.link.alsoLinkToParent).mockReturnValue(true);
      const listed = menu.link.listed();
      vi.mocked(menu.link.listed).mockReturnValue(
        listed.map((i) => (i.id === 24 ? { ...i, branches: [BRANCH.name] } : i)),
      );
      pickFirst();
      await go(menu, "linkBranchToTask");
      expect(idsLinked(menu)).toEqual([26]);
      expect(write.info).toHaveBeenCalledTimes(1);
      expect(h.warn).not.toHaveBeenCalled();
    });

    it("on: a failure on the parent keeps the task's link and warns", async () => {
      const { menu } = deps({ read: vi.fn(async (id: number) => ({ ...item(5), id })) });
      vi.mocked(menu.link.alsoLinkToParent).mockReturnValue(true);
      vi.mocked(menu.link.addLink)
        .mockResolvedValueOnce({ linked: true })
        .mockRejectedValueOnce(new Error("Access denied"));
      pickFirst();
      await go(menu, "linkBranchToTask");
      expect(menu.link.addLink).toHaveBeenCalledTimes(2);
      expect(menu.link.changed).toHaveBeenCalledTimes(1);
      expect(h.warn).toHaveBeenCalledWith(
        "The branch feature/24-saved-card is linked to 26, but not to its parent 24: Access denied.",
      );
    });
  });

  it("lists the requirement level and bugs, then another one by its number", async () => {
    const { menu } = deps();
    h.pick.mockResolvedValueOnce(undefined);
    await go(menu, "linkBranchToWorkItem");
    const [items, options] = h.pick.mock.calls[0] as [
      { label: string; detail?: string }[],
      { title: string },
    ];
    expect(options.title).toBe("Link feature/24-saved-card to a work item");
    expect(items.map((i) => [i.label, i.detail])).toEqual([
      ["24 Pay with a saved card", "Mid"],
      ["33 Remember the last address", "Defect"],
      ["Another one, by its number…", undefined],
    ]);
  });

  it("asks a number for another work item", async () => {
    const { menu } = deps({ read: vi.fn(async () => ({ ...item(5), id: 45 })) });
    h.pick.mockImplementationOnce(async (items: { label: string }[]) => items.at(-1));
    h.input.mockResolvedValueOnce("45");
    await go(menu, "linkBranchToWorkItem");
    expect(menu.link.addLink).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining("GBfeature"),
      "Branch",
    );
  });

  it("says to push first when the branch is not in the remote, and writes nothing", async () => {
    const { menu } = deps();
    vi.mocked(menu.link.branchExists).mockResolvedValueOnce(false);
    h.pick.mockImplementationOnce(async (items: unknown[]) => items[0]);
    await go(menu, "linkBranchToTask");
    expect(h.warn).toHaveBeenCalledWith(
      "The branch feature/24-saved-card is not in the remote: push it first, then link it.",
    );
    expect(menu.link.addLink).not.toHaveBeenCalled();
  });

  it("uses a pull request's source branch and says when there is none", async () => {
    const { menu } = deps();
    h.pick.mockResolvedValueOnce(undefined);
    await go(menu, "linkBranchToTask", {
      kind: "pullRequest",
      key: "repo-1/57",
      id: 57,
      workItems: [24],
    });
    expect(menu.link.pullRequestBranch).toHaveBeenCalledWith("repo-1/57");
    vi.mocked(menu.link.pullRequestBranch).mockReturnValueOnce(undefined);
    await go(menu, "linkBranchToWorkItem", {
      kind: "pullRequest",
      key: "repo-1/57",
      id: 57,
      workItems: [],
    });
    expect(h.info).toHaveBeenCalledWith("There is no branch here to link.");
  });
});

describe("the branch entries (017 US4)", () => {
  const BRANCH: MenuTarget = { kind: "branch", repoId: "repo-1", name: "feature/a" };
  const go = (menu: MenuDeps, action: string, target: MenuTarget = BRANCH) => {
    registerMenuCommands({ subscriptions: [] }, menu);
    const entry = ACTION_CATALOG.find((e) => e.action === action);
    return h.handlers.get(entry?.command ?? "")?.(arg(target));
  };
  const REF = { repoId: "repo-1", name: "feature/a" };

  it("runs each flow with the branch of a branch target", async () => {
    const { menu } = deps();
    await go(menu, "checkout");
    await go(menu, "createPullRequest");
    await go(menu, "deleteBranch");
    await go(menu, "pullLatest");
    await go(menu, "rebase");
    await go(menu, "openWorktree");
    await go(menu, "removeWorktree");
    expect(menu.branch.openWorktree).toHaveBeenCalledWith(REF);
    expect(menu.branch.removeWorktree).toHaveBeenCalledWith(REF);
    expect(menu.branch.checkOut).toHaveBeenCalledWith(REF);
    expect(menu.branch.createPullRequest).toHaveBeenCalledWith(REF);
    expect(menu.branch.deleteBranch).toHaveBeenCalledWith(REF);
    expect(menu.branch.pull).toHaveBeenCalledWith("feature/a");
    expect(menu.branch.rebase).toHaveBeenCalledWith(REF);
  });

  it("uses the source branch of a pull request", async () => {
    const { menu } = deps();
    await go(menu, "checkout", { kind: "pullRequest", key: "repo-1/57", id: 57, workItems: [] });
    expect(menu.branch.checkOut).toHaveBeenCalledWith({
      repoId: "repo-1",
      name: "feature/24-saved-card",
    });
  });

  it("uses the only branch of a work item and picks among several", async () => {
    const { menu } = deps();
    vi.mocked(menu.link.branchesOf).mockReturnValueOnce([REF]);
    await go(menu, "pullLatest", WORK_ITEM);
    expect(menu.branch.pull).toHaveBeenCalledWith("feature/a");
    const other = { repoId: "repo-1", name: "feature/b" };
    vi.mocked(menu.link.branchesOf).mockReturnValueOnce([REF, other]);
    h.pick.mockImplementationOnce(async (items: { branch: unknown }[]) => items[1]);
    await go(menu, "deleteBranch", WORK_ITEM);
    expect(menu.branch.deleteBranch).toHaveBeenCalledWith(other);
  });

  it("says when the target has no branch here, and runs nothing", async () => {
    const { menu } = deps();
    await go(menu, "checkout", WORK_ITEM);
    expect(h.info).toHaveBeenCalledWith("There is no branch here.");
    expect(menu.branch.checkOut).not.toHaveBeenCalled();
  });
});
