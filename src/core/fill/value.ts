// The value proposed by a source and its note (029 FR-003, FR-004). Pure; ported from OLD
// src/ci/integrationBuild.ts. The `SourceResult` carries a value or a reason for none.

export interface PackageVersion {
  version: string;
  publishDate?: string;
  isLatest?: boolean;
  isDeleted?: boolean;
}

export type SourceResult = { value: string; note: string } | { value?: undefined; note: string };

/** Version of the last published package. Deleted versions are skipped. */
export function lastPublishedVersion(versions: PackageVersion[]): string | undefined {
  const available = versions.filter((version) => !version.isDeleted);
  const byDate = available
    .filter((version) => version.publishDate)
    .sort((a, b) => (b.publishDate ?? "").localeCompare(a.publishDate ?? ""));
  return (byDate.at(0) ?? available.find((version) => version.isLatest) ?? available.at(0))
    ?.version;
}

/** "2026.10.3" → "2026.10.3+": the suffix is not doubled. */
export function fillValue(version: string, suffix: string): string {
  const trimmed = version.trim();
  return suffix && trimmed.endsWith(suffix) ? trimmed : `${trimmed}${suffix}`;
}

export const UNTRUSTED_NOTE = "Runs only in a trusted workspace";

const found = (version: string, suffix: string, note: string): SourceResult => ({
  value: fillValue(version, suffix),
  note,
});

/** `versions` undefined: the feed could not be read (no permission, no feed). */
export function packageResult(
  source: { feed: string; name: string },
  versions: PackageVersion[] | undefined,
  suffix: string,
): SourceResult {
  if (!versions) {
    return { note: `Could not read the feed "${source.feed}" (no access or no such feed)` };
  }
  const version = lastPublishedVersion(versions);
  if (!version) {
    return { note: `No published version of "${source.name}" in the feed "${source.feed}"` };
  }
  return found(
    version,
    suffix,
    `Last published version of "${source.name}" in the feed "${source.feed}" is ${version.trim()}`,
  );
}

/** `buildNumber` undefined: no completed succeeded run on that branch; `unreadable`: the pipeline could not be read. */
export function pipelineResult(
  source: { pipeline: string | number; branch: string | undefined },
  outcome: { buildNumber?: string; unreadable?: boolean },
  suffix: string,
): SourceResult {
  const name = `"${source.pipeline}"`;
  if (outcome.unreadable)
    return { note: `Could not read the pipeline ${name} (no access or not found)` };
  const branch = source.branch ? ` on ${source.branch.replace(/^refs\/heads\//, "")}` : "";
  const number = outcome.buildNumber?.trim();
  if (!number) return { note: `No successful run of the pipeline ${name}${branch}` };
  return found(number, suffix, `Build number of the last successful run of ${name}${branch}`);
}

export type CommandOutcome =
  | { kind: "ok"; stdout: string }
  | { kind: "failed"; stderr: string }
  | { kind: "timeout" }
  | { kind: "untrusted" };

const firstLine = (s: string): string =>
  s
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean) ?? "";

/** The note always names what ran (FR-013). */
export function commandResult(
  command: string,
  outcome: CommandOutcome,
  suffix: string,
): SourceResult {
  switch (outcome.kind) {
    case "untrusted":
      return { note: UNTRUSTED_NOTE };
    case "timeout":
      return { note: `\`${command}\` timed out` };
    case "failed": {
      const reason = firstLine(outcome.stderr);
      return { note: reason ? `\`${command}\` failed: ${reason}` : `\`${command}\` failed` };
    }
    case "ok": {
      const line = firstLine(outcome.stdout);
      if (!line) return { note: `\`${command}\` printed nothing` };
      return found(line, suffix, `From \`${command}\``);
    }
  }
}

export type VscodeCommandOutcome =
  | { kind: "ok"; result: unknown }
  | { kind: "notRegistered" }
  | { kind: "threw"; message: string }
  | { kind: "untrusted" };

/** A string or a number is a value (a number turned into text); anything else is none. */
export function vscodeCommandResult(
  id: string,
  outcome: VscodeCommandOutcome,
  suffix: string,
): SourceResult {
  switch (outcome.kind) {
    case "untrusted":
      return { note: UNTRUSTED_NOTE };
    case "notRegistered":
      return { note: `The command \`${id}\` is not registered` };
    case "threw": {
      const reason = firstLine(outcome.message);
      return { note: reason ? `\`${id}\` failed: ${reason}` : `\`${id}\` failed` };
    }
    case "ok": {
      const r = outcome.result;
      const text =
        typeof r === "string"
          ? r.trim()
          : typeof r === "number" && Number.isFinite(r)
            ? String(r)
            : "";
      if (!text) return { note: `\`${id}\` returned no text` };
      return found(text, suffix, `From the command \`${id}\``);
    }
  }
}
