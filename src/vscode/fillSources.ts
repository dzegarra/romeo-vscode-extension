import { execFile } from "node:child_process";
import * as path from "node:path";
import * as vscode from "vscode";
import { packageVersions, type FeedScopes } from "../azdo/endpoints/packages";
import {
  latestSucceededRun,
  pipelineDefinition,
  type PipelineDefinition,
} from "../azdo/endpoints/builds";
import type { GitRepository } from "../core/answers";
import type { Gateway } from "../azdo/gateway";
import {
  commandLine,
  substituteArgs,
  type PlaceholderValues,
  type ShellFlavor,
} from "../core/fill/placeholders";
import type { FillEntry } from "../core/fill/settings";
import {
  commandResult,
  packageResult,
  pipelineResult,
  vscodeCommandResult,
  type CommandOutcome,
  type SourceResult,
} from "../core/fill/value";
import { watchedRepos } from "./watchedRepos";

// The four sources of a fill entry (029 FR-003, FR-012, FR-013): thin readers; the decisions and
// the note texts are in src/core/fill/.

/** Pipelines by name or id with their repository: metadata, kept for the session (006 freshness). */
export type PipelineMetadata = Map<string, PipelineDefinition>;

export interface FillSourceContext {
  gateway: Gateway;
  org: string;
  project: string;
  /** The item the box is for: the placeholders of the command sources. */
  item: PlaceholderValues;
  /** The item's folder: the base of a command's relative `cwd`; the first workspace folder when absent. */
  folderPath?: string;
  /** The project's repositories, to find 024's base branch of the pipeline's repository. */
  repositories?: readonly GitRepository[];
  scopes?: FeedScopes;
  pipelines?: PipelineMetadata;
}

const defaultPipelines: PipelineMetadata = new Map();

export const COMMAND_TIMEOUT_MS = 10_000;
const MAX_BUFFER = 64 * 1024;

/** Reads the value an entry proposes. Never throws for a source failure: the note says why. */
export async function readSource(entry: FillEntry, ctx: FillSourceContext): Promise<SourceResult> {
  const source = entry.source;
  switch (source.kind) {
    case "package":
      return readPackage(source, entry.suffix, ctx);
    case "pipeline":
      return readPipeline(source, entry.suffix, ctx);
    case "command":
      return readCommand(source, entry.suffix, ctx);
    case "vscodeCommand":
      return readVscodeCommand(source, entry.suffix, ctx);
  }
}

async function readPackage(
  source: Extract<FillEntry["source"], { kind: "package" }>,
  suffix: string,
  ctx: FillSourceContext,
): Promise<SourceResult> {
  const r = await packageVersions(
    ctx.gateway,
    ctx.org,
    ctx.project,
    source.feed,
    source.name,
    source.protocol,
    ctx.scopes,
  );
  return packageResult(source, r.ok ? r.versions : undefined, suffix);
}

/** 024's base branch of the repository (`ci.baseBranch` of the folder that holds it), if any. */
async function baseBranchOfRepository(
  repoId: string,
  ctx: FillSourceContext,
): Promise<string | undefined> {
  if (!ctx.repositories) return undefined;
  const repos = await watchedRepos({
    org: ctx.org,
    project: ctx.project,
    repositories: ctx.repositories,
  });
  const repo = repos.find((r) => r.repository.id.toLowerCase() === repoId.toLowerCase());
  return repo?.branches.find((b) => b.isBase)?.branch;
}

async function readPipeline(
  source: Extract<FillEntry["source"], { kind: "pipeline" }>,
  suffix: string,
  ctx: FillSourceContext,
): Promise<SourceResult> {
  const cache = ctx.pipelines ?? defaultPipelines;
  const key = `${ctx.org}/${ctx.project}/${String(source.pipeline).toLowerCase()}`.toLowerCase();
  let definition = cache.get(key);
  if (!definition) {
    definition = await pipelineDefinition(ctx.gateway, ctx.org, ctx.project, source.pipeline);
    if (definition) cache.set(key, definition);
  }
  if (!definition)
    return pipelineResult({ ...source, branch: source.branch }, { unreadable: true }, suffix);
  const ref =
    source.branch ??
    (definition.repository
      ? await baseBranchOfRepository(definition.repository.id, ctx)
      : undefined) ??
    definition.defaultBranch;
  const branch = ref?.trim().replace(/^refs\/heads\//, "");
  if (!branch) {
    return {
      note: `No branch to read for the pipeline "${source.pipeline}": name one in the entry or set ci.baseBranch`,
    };
  }
  const buildNumber = await latestSucceededRun(
    ctx.gateway,
    ctx.org,
    ctx.project,
    definition.id,
    `refs/heads/${branch}`,
  );
  return pipelineResult({ pipeline: source.pipeline, branch }, { buildNumber }, suffix);
}

const trusted = (): boolean => vscode.workspace.isTrusted;

function resolveCwd(cwd: string | undefined, ctx: FillSourceContext): string | undefined {
  const base = ctx.folderPath ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!cwd) return base;
  if (!base) return cwd;
  // Relative to the item's folder; an absolute path stays as it is.
  return path.resolve(base, cwd);
}

function run(
  shell: string,
  flag: string[],
  line: string,
  cwd: string | undefined,
): Promise<CommandOutcome> {
  return new Promise((resolve) => {
    execFile(
      shell,
      [...flag, line],
      { cwd, timeout: COMMAND_TIMEOUT_MS, maxBuffer: MAX_BUFFER, windowsHide: true },
      (err, stdout, stderr) => {
        if (!err) return resolve({ kind: "ok", stdout: String(stdout) });
        const e = err as NodeJS.ErrnoException & { killed?: boolean; signal?: string };
        if (e.killed || e.signal === "SIGTERM") return resolve({ kind: "timeout" });
        const text = String(stderr ?? "");
        resolve({ kind: "failed", stderr: text });
      },
    );
  });
}

async function readCommand(
  source: Extract<FillEntry["source"], { kind: "command" }>,
  suffix: string,
  ctx: FillSourceContext,
): Promise<SourceResult> {
  if (!trusted()) return commandResult(source.command, { kind: "untrusted" }, suffix);
  const windows = process.platform === "win32";
  const flavor: ShellFlavor = windows ? "windows" : "posix";
  const line = commandLine(source.command, ctx.item, flavor);
  const outcome = await run(
    windows ? "cmd.exe" : "/bin/sh",
    windows ? ["/d", "/s", "/c"] : ["-c"],
    line,
    resolveCwd(source.cwd, ctx),
  );
  return commandResult(source.command, outcome, suffix);
}

async function readVscodeCommand(
  source: Extract<FillEntry["source"], { kind: "vscodeCommand" }>,
  suffix: string,
  ctx: FillSourceContext,
): Promise<SourceResult> {
  if (!trusted()) return vscodeCommandResult(source.id, { kind: "untrusted" }, suffix);
  if (source.id.startsWith("romeo-azdo.")) {
    return { note: `The command \`${source.id}\` is refused: Romeo's own commands cannot be used` };
  }
  const known = await vscode.commands.getCommands(true);
  if (!known.includes(source.id)) {
    return vscodeCommandResult(source.id, { kind: "notRegistered" }, suffix);
  }
  try {
    const args = substituteArgs(source.args ?? [], ctx.item);
    const result = await vscode.commands.executeCommand<unknown>(source.id, ...args);
    return vscodeCommandResult(source.id, { kind: "ok", result }, suffix);
  } catch (e) {
    return vscodeCommandResult(
      source.id,
      { kind: "threw", message: e instanceof Error ? e.message : String(e) },
      suffix,
    );
  }
}
