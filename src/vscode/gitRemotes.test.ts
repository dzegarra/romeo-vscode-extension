import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  trusted: false,
  grant: undefined as undefined | (() => void),
  getExtension: vi.fn(() => undefined),
}));

vi.mock("vscode", () => ({
  workspace: {
    get isTrusted() {
      return h.trusted;
    },
    onDidGrantWorkspaceTrust: (fn: () => void) => {
      h.grant = fn;
      return { dispose: () => undefined };
    },
  },
  extensions: { getExtension: h.getExtension },
  EventEmitter: class {
    private listeners: (() => void)[] = [];
    event = (fn: () => void) => {
      this.listeners.push(fn);
      return { dispose: () => undefined };
    };
    fire() {
      this.listeners.forEach((l) => l());
    }
    dispose() {}
  },
  Disposable: { from: () => ({ dispose: () => undefined }) },
}));

import { GitRemotes } from "./gitRemotes";

describe("remotes in an untrusted workspace", () => {
  beforeEach(() => {
    h.trusted = false;
    h.getExtension.mockClear();
  });

  it("reads no remote and does not touch git", async () => {
    const git = new GitRemotes();
    expect(await git.remotes()).toEqual([]);
    expect(await git.workspaceRepos()).toBeUndefined();
    expect(h.getExtension).not.toHaveBeenCalled();
  });

  it("tells its listeners when trust is granted", () => {
    const git = new GitRemotes();
    const changed = vi.fn();
    git.onDidChange(changed);
    h.grant?.();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("trusted: asks git", async () => {
    h.trusted = true;
    await new GitRemotes().remotes();
    expect(h.getExtension).toHaveBeenCalledWith("vscode.git");
  });
});
