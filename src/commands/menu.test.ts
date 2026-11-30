import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  handlers: new Map<string, (arg?: unknown) => Promise<void> | void>(),
  execute: vi.fn(),
  writeText: vi.fn(),
  status: vi.fn(),
  info: vi.fn(),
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
  window: { setStatusBarMessage: h.status, showInformationMessage: h.info },
}));

import type * as vscode from "vscode";
import type { BatchItem } from "../azdo/batch";
import { ACTION_CATALOG } from "../core/menu/catalog";
import { menuContext, type MenuTarget } from "../core/menu/target";
import {
  MENU_COMMANDS,
  registerMenuCommands,
  runEntry,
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
  const menu: MenuDeps = { page: vi.fn(async () => undefined), openDetails: vi.fn(), write };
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
