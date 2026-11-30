import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  handlers: new Map<string, (arg?: unknown) => Promise<void> | void>(),
  execute: vi.fn(),
  writeText: vi.fn(),
  status: vi.fn(),
  info: vi.fn(),
  pick: vi.fn(),
}));

vi.mock("vscode", () => ({
  commands: {
    registerCommand: (id: string, fn: (arg?: unknown) => Promise<void> | void) => {
      h.handlers.set(id, fn);
      return { dispose: () => undefined };
    },
    executeCommand: h.execute,
  },
  env: { clipboard: { writeText: h.writeText } },
  QuickPickItemKind: { Separator: -1 },
  window: { setStatusBarMessage: h.status, showInformationMessage: h.info, showQuickPick: h.pick },
}));

import type * as vscode from "vscode";
import type { BatchItem } from "../azdo/batch";
import { ACTION_CATALOG } from "../core/menu/catalog";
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
      "romeo-azdo.publishPullRequest",
      "romeo-azdo.reviewPullRequest",
      "romeo-azdo.showCiFailure",
      "romeo-azdo.votePullRequest",
    ]);
  });

  it("the commands of other modules are really registered there", async () => {
    const { readFileSync } = await import("node:fs");
    const sources = ["branches", "pullRequests", "reviews"]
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
    }
    await h.handlers.get("romeo-azdo.copyId")!(
      arg({ kind: "pullRequest", key: "r/1", id: 1, workItems: [] }),
    );
    expect(h.writeText).not.toHaveBeenCalled();
    expect(h.info).not.toHaveBeenCalled();
  });

  it("an entry of a later story says it is not available yet", async () => {
    const { menu } = deps();
    registerMenuCommands({ subscriptions: [] } as unknown as vscode.ExtensionContext, menu);
    await h.handlers.get("romeo-azdo.menu.changeState")!(arg(WORK_ITEM));
    expect(h.info).toHaveBeenCalledWith("This action is not available yet.");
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
      "Copy ID and title",
      "Copy ID",
      "Copy link",
    ]);
    expect(labels.slice(-4)).toEqual(["-", "Link to a PR…", "-", "Reload"]);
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
      "Copy ID and title",
      "Copy ID",
      "Copy link",
      "Reload",
    ]);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
