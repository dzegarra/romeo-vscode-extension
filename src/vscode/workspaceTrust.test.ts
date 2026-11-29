import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  trusted: false,
  grant: [] as (() => void)[],
  execFile: vi.fn(),
  repositories: vi.fn(() => []),
}));

vi.mock("node:child_process", () => ({ execFile: h.execFile }));

vi.mock("vscode", () => {
  const event = () => ({ dispose: () => undefined });
  return {
    workspace: {
      get isTrusted() {
        return h.trusted;
      },
      workspaceFolders: [{ uri: { fsPath: "/repo" } }],
      onDidGrantWorkspaceTrust: (fn: () => void) => {
        h.grant.push(fn);
        return event();
      },
      onDidChangeWorkspaceFolders: event,
    },
    window: { onDidChangeActiveTextEditor: event, activeTextEditor: undefined },
    extensions: {
      getExtension: () => ({
        isActive: true,
        exports: {
          getAPI: () => ({
            state: "initialized",
            get repositories() {
              return h.repositories();
            },
            getRepository: () => h.repositories()[0] ?? null,
            onDidOpenRepository: event,
            onDidCloseRepository: event,
            onDidChangeState: event,
          }),
        },
      }),
    },
    EventEmitter: class {
      event = event;
      fire() {}
      dispose() {}
    },
  };
});

import { findClone } from "./branchUi";
import { GitState } from "./gitState";

const target = { org: "o", project: "p", repo: "r" };

describe("an untrusted workspace", () => {
  beforeEach(() => {
    h.trusted = false;
    h.grant.length = 0;
    h.repositories.mockClear();
    h.execFile.mockClear();
  });

  it("findClone finds nothing and does not look at the repositories", async () => {
    expect(await findClone(target)).toBeUndefined();
    expect(h.repositories).not.toHaveBeenCalled();
  });

  it("findClone looks at the repositories once trusted", async () => {
    h.trusted = true;
    await findClone(target);
    expect(h.repositories).toHaveBeenCalled();
  });

  it("GitState reads no repository and runs no git, until trust is granted", async () => {
    const state = new GitState();
    await state.start(); // lists the repositories once, only to follow their events
    h.repositories.mockClear();
    expect(await state.read()).toEqual({ kind: "none" });
    expect(h.repositories).not.toHaveBeenCalled();
    expect(h.execFile).not.toHaveBeenCalled();

    h.trusted = true;
    h.grant.forEach((fn) => fn());
    await vi.waitFor(() => expect(h.repositories).toHaveBeenCalled());
  });
});
