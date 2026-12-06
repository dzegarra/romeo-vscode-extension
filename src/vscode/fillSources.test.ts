import * as path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  trusted: true,
  execFile: vi.fn(),
  getCommands: vi.fn(),
  executeCommand: vi.fn(),
  latest: vi.fn(),
  definition: vi.fn(),
  watched: vi.fn(),
}));

vi.mock("node:child_process", () => ({ execFile: h.execFile }));
vi.mock("vscode", () => ({
  workspace: {
    get isTrusted() {
      return h.trusted;
    },
    workspaceFolders: [{ uri: { fsPath: "/repo" } }],
  },
  commands: { getCommands: h.getCommands, executeCommand: h.executeCommand },
}));
vi.mock("../azdo/endpoints/builds", () => ({
  latestSucceededRun: h.latest,
  pipelineDefinition: h.definition,
}));
vi.mock("./watchedRepos", () => ({ watchedRepos: h.watched }));

import type { FillEntry } from "../core/fill/settings";
import { readSource, type FillSourceContext } from "./fillSources";

const ctx = (extra: Partial<FillSourceContext> = {}): FillSourceContext => ({
  gateway: {} as never,
  org: "o",
  project: "p",
  item: { id: 7, type: "Bug", state: "Done", referenceName: "Custom.F" },
  pipelines: new Map(),
  ...extra,
});
const entry = (source: FillEntry["source"], suffix = ""): FillEntry => ({
  referenceName: "Custom.F",
  types: [],
  states: [],
  source,
  suffix,
  clearWhenReopened: false,
});

beforeEach(() => {
  vi.resetAllMocks();
  h.trusted = true;
});

describe("command source", () => {
  it("runs the shell with the quoted placeholders and takes the first line", async () => {
    h.execFile.mockImplementation((_s, _a, _o, cb) => cb(null, "\n1.2.3\nmore\n", ""));
    const r = await readSource(entry({ kind: "command", command: "echo {id}" }, "+"), ctx());
    expect(r).toEqual({ value: "1.2.3+", note: "From `echo {id}`" });
    const [shell, args, opts] = h.execFile.mock.calls[0]!;
    // The shell and its quoting follow the OS the tests run on.
    const windows = process.platform === "win32";
    expect(shell).toBe(windows ? "cmd.exe" : "/bin/sh");
    expect(args).toEqual(windows ? ["/d", "/s", "/c", 'echo "7"'] : ["-c", "echo '7'"]);
    expect(opts).toMatchObject({ cwd: "/repo", timeout: 10_000, windowsHide: true });
  });
  it("resolves a relative cwd against the item's folder", async () => {
    h.execFile.mockImplementation((_s, _a, _o, cb) => cb(null, "x", ""));
    await readSource(
      entry({ kind: "command", command: "c", cwd: "tools" }),
      ctx({ folderPath: "/w/a" }),
    );
    expect(h.execFile.mock.calls[0]![2].cwd).toBe(path.resolve("/w/a/tools"));
  });
  it("gives stderr's first line on failure and 'timed out' on timeout", async () => {
    h.execFile.mockImplementationOnce((_s, _a, _o, cb) =>
      cb(Object.assign(new Error("x"), { code: 1 }), "", "boom\nmore"),
    );
    expect((await readSource(entry({ kind: "command", command: "c" }), ctx())).note).toContain(
      "boom",
    );
    h.execFile.mockImplementationOnce((_s, _a, _o, cb) =>
      cb(Object.assign(new Error("x"), { killed: true }), "", ""),
    );
    expect((await readSource(entry({ kind: "command", command: "c" }), ctx())).note).toContain(
      "timed out",
    );
  });
  it("does not run in an untrusted workspace", async () => {
    h.trusted = false;
    const r = await readSource(entry({ kind: "command", command: "c" }), ctx());
    expect(r).toEqual({ note: "Runs only in a trusted workspace" });
    expect(h.execFile).not.toHaveBeenCalled();
  });
});

describe("VS Code command source", () => {
  it("runs a registered command with substituted args; a number becomes text", async () => {
    h.getCommands.mockResolvedValue(["my.cmd"]);
    h.executeCommand.mockResolvedValue(42);
    const r = await readSource(
      entry({ kind: "vscodeCommand", id: "my.cmd", args: ["{id}"] }),
      ctx(),
    );
    expect(r.value).toBe("42");
    expect(h.executeCommand).toHaveBeenCalledWith("my.cmd", "7");
  });
  it("refuses Romeo's own commands, unregistered ones and thrown errors", async () => {
    h.getCommands.mockResolvedValue(["my.cmd"]);
    expect(
      (await readSource(entry({ kind: "vscodeCommand", id: "romeo-azdo.x" }), ctx())).value,
    ).toBeUndefined();
    expect(h.executeCommand).not.toHaveBeenCalled();
    expect((await readSource(entry({ kind: "vscodeCommand", id: "nope" }), ctx())).note).toContain(
      "not registered",
    );
    h.executeCommand.mockRejectedValue(new Error("bad"));
    expect(
      (await readSource(entry({ kind: "vscodeCommand", id: "my.cmd" }), ctx())).note,
    ).toContain("bad");
  });
  it("gives no value for an object result, and does not run untrusted", async () => {
    h.getCommands.mockResolvedValue(["my.cmd"]);
    h.executeCommand.mockResolvedValue({});
    expect(
      (await readSource(entry({ kind: "vscodeCommand", id: "my.cmd" }), ctx())).value,
    ).toBeUndefined();
    h.trusted = false;
    expect((await readSource(entry({ kind: "vscodeCommand", id: "my.cmd" }), ctx())).note).toBe(
      "Runs only in a trusted workspace",
    );
  });
});

describe("pipeline source", () => {
  const def = {
    id: 5,
    name: "P",
    repository: { id: "r1", name: "R", type: "TfsGit" },
    defaultBranch: "refs/heads/main",
  };
  it("uses the entry's branch, else 024's base branch, else the default branch; caches the definition", async () => {
    h.definition.mockResolvedValue(def);
    h.latest.mockResolvedValue("20260101.1");
    const c = ctx({ repositories: [] });
    h.watched.mockResolvedValue([
      { repository: { id: "R1" }, branches: [{ branch: "dev", isBase: true }] },
    ]);
    let r = await readSource(entry({ kind: "pipeline", pipeline: "P" }), c);
    expect(r.value).toBe("20260101.1");
    expect(h.latest).toHaveBeenLastCalledWith(c.gateway, "o", "p", 5, "refs/heads/dev");
    r = await readSource(entry({ kind: "pipeline", pipeline: "P", branch: "rel" }), c);
    expect(h.latest).toHaveBeenLastCalledWith(c.gateway, "o", "p", 5, "refs/heads/rel");
    h.watched.mockResolvedValue([]);
    await readSource(entry({ kind: "pipeline", pipeline: "P" }), c);
    expect(h.latest).toHaveBeenLastCalledWith(c.gateway, "o", "p", 5, "refs/heads/main");
    expect(h.definition).toHaveBeenCalledTimes(1);
  });
  it("says so when the pipeline cannot be read", async () => {
    h.definition.mockResolvedValue(undefined);
    expect((await readSource(entry({ kind: "pipeline", pipeline: 9 }), ctx())).note).toContain(
      "Could not read",
    );
  });
});
