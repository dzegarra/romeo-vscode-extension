// Fill entries (029 FR-001): pure read + validate of `romeo-azdo.fill.fields`. No vscode import.
// A bad entry is ignored and reported in `problems`; the caller logs them once. Never throws.

export type FillSource =
  | { kind: "package"; feed: string; name: string; protocol?: string }
  | { kind: "pipeline"; pipeline: string | number; branch?: string }
  | { kind: "command"; command: string; cwd?: string }
  | { kind: "vscodeCommand"; id: string; args?: unknown[] };

export interface FillEntry {
  /** The field's reference name (the Glossary's Reference name column). */
  referenceName: string;
  types: string[];
  states: string[];
  source: FillSource;
  suffix: string;
  clearWhenReopened: boolean;
}

export interface FillSettings {
  entries: FillEntry[];
  /** One text per ignored entry, for the caller to log once. */
  problems: string[];
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const text = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;

function names(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim())
    .filter(Boolean);
}

export function parseSource(raw: unknown): FillSource | undefined {
  if (!isRecord(raw)) return undefined;
  const pkg = raw.package;
  if (isRecord(pkg)) {
    const feed = text(pkg.feed);
    const name = text(pkg.name);
    if (!feed || !name) return undefined;
    const protocol = text(pkg.protocol);
    return { kind: "package", feed, name, ...(protocol ? { protocol } : {}) };
  }
  const pipeline = raw.pipeline;
  if (pipeline !== undefined) {
    const id =
      typeof pipeline === "number" && Number.isFinite(pipeline) ? pipeline : text(pipeline);
    if (id === undefined) return undefined;
    const branch = text(raw.branch);
    return { kind: "pipeline", pipeline: id, ...(branch ? { branch } : {}) };
  }
  const command = text(raw.command);
  if (command) {
    const cwd = text(raw.cwd);
    return { kind: "command", command, ...(cwd ? { cwd } : {}) };
  }
  const id = text(raw.vscodeCommand);
  if (id) {
    return {
      kind: "vscodeCommand",
      id,
      ...(Array.isArray(raw.args) ? { args: raw.args } : {}),
    };
  }
  return undefined;
}

export function parseFillEntries(raw: unknown): FillSettings {
  const entries: FillEntry[] = [];
  const problems: string[] = [];
  if (raw === undefined || raw === null) return { entries, problems };
  if (!Array.isArray(raw)) {
    return { entries, problems: ["fill.fields is not a list: ignored"] };
  }
  raw.forEach((item: unknown, index) => {
    const label = `fill.fields[${index}]`;
    if (!isRecord(item)) {
      problems.push(`${label} is not an object: ignored`);
      return;
    }
    const referenceName = text(item.referenceName);
    if (!referenceName) {
      problems.push(
        item.field !== undefined
          ? `${label} uses "field", which is now "referenceName": ignored`
          : `${label} has no referenceName: ignored`,
      );
      return;
    }
    const source = parseSource(item.source);
    if (!source) {
      problems.push(`${label} ("${referenceName}") has no valid source: ignored`);
      return;
    }
    entries.push({
      referenceName,
      types: names(item.types),
      states: names(item.states),
      source,
      suffix: typeof item.suffix === "string" ? item.suffix : "",
      clearWhenReopened: item.clearWhenReopened === true,
    });
  });
  return { entries, problems };
}
