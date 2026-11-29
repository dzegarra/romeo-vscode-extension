import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  handler: undefined as undefined | (() => Promise<void>),
  execute: vi.fn(),
  pick: vi.fn(),
  openExternal: vi.fn(),
}));

vi.mock("vscode", () => ({
  commands: {
    registerCommand: (_id: string, fn: () => Promise<void>) => {
      h.handler = fn;
      return { dispose: () => undefined };
    },
    executeCommand: h.execute,
  },
  window: { showQuickPick: h.pick },
  env: { openExternal: h.openExternal },
  Uri: { parse: (s: string) => s },
}));

import type * as vscode from "vscode";
import type { StatusBarEntry } from "../core/statusBar/inputs";
import { registerStatusBarCommand } from "./statusBarItem";

const item = (id: number, listed: boolean) => ({
  id,
  title: `T${id}`,
  state: "Active",
  icon: "x",
  listed,
  assignee: undefined,
  distance: { kind: "none" },
});

function register(items: unknown[]): () => Promise<void> {
  const entry = { branch: "b", items } as unknown as StatusBarEntry;
  registerStatusBarCommand({ subscriptions: [] } as unknown as vscode.ExtensionContext, {
    entry: () => entry,
  });
  return h.handler!;
}

describe("romeo-azdo.statusBar.open (012 T022)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.handler = undefined;
  });

  it("opens the details of the only item, listed or not", async () => {
    await register([item(7, false)])();
    expect(h.execute).toHaveBeenCalledWith("romeo-azdo.details.open", 7);
    expect(h.openExternal).not.toHaveBeenCalled();
    expect(h.pick).not.toHaveBeenCalled();
  });

  it("opens the details of the picked item", async () => {
    const items = [item(1, true), item(2, true)];
    h.pick.mockResolvedValue({ item: items[1] });
    await register(items)();
    expect(h.execute).toHaveBeenCalledTimes(1);
    expect(h.execute).toHaveBeenCalledWith("romeo-azdo.details.open", 2);
  });

  it("does nothing when the pick list is dismissed or the entry is empty", async () => {
    h.pick.mockResolvedValue(undefined);
    await register([item(1, true), item(2, true)])();
    await register([])();
    expect(h.execute).not.toHaveBeenCalled();
  });
});
