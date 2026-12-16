// Required changes (025 story 4; the old build notes rule PR-WARN-9 made generic): a published
// active PR must change a file matching `paths` or carry the `skipLabel`. Pure: the store gives
// what it read; an unread input (changed paths, labels, the repository check) is silent (II).
// No name in code: everything comes from the settings entry.

import type { PrWarning } from "./prWarnings";
import type { RequiredChange } from "./settings";

const REGEX_SPECIAL = /[\\^$.*+?()[\]{}|]/g;

/** `*` stays inside a folder, `**` crosses folders (`**` + `/` also matches no folder). No leading slash. */
export function globToRegExp(glob: string): RegExp {
  const g = stripSlash(glob);
  let out = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i]!;
    if (c === "*") {
      if (g[i + 1] === "*") {
        if (g[i + 2] === "/") {
          out += "(?:.*/)?";
          i += 2;
        } else {
          out += ".*";
          i += 1;
        }
      } else out += "[^/]*";
    } else if (c === "?") out += "[^/]";
    else out += c.replace(REGEX_SPECIAL, "\\$&");
  }
  return new RegExp(`^${out}$`, "i");
}

const stripSlash = (p: string): string => p.replace(/^\/+/, "");

/** Whether one path (leading slash allowed) matches the glob. */
export function globMatches(glob: string, path: string): boolean {
  return globToRegExp(glob).test(stripSlash(path));
}

/** The folder before the first wildcard segment, "/" at the root: the scope of the repository check (API-PR-22). */
export function globScope(glob: string): string {
  const parts = stripSlash(glob).split("/");
  const fixed: string[] = [];
  for (const p of parts.slice(0, -1)) {
    if (/[*?]/.test(p)) break;
    fixed.push(p);
  }
  return `/${fixed.join("/")}`;
}

/** The paths changed by a PR (`item.path ?? originalPath`), for the matcher. */
export function changedPath(e: { item?: { path?: string | null }; originalPath?: string | null }) {
  return stripSlash(e.item?.path ?? e.originalPath ?? "");
}

/**
 * The warning of one entry, or undefined. `changed` / `labels` / `repoHasMatch` undefined: not read,
 * silent. Not checked when the repository has no file matching `paths`.
 */
export function requiredChangeWarning(
  rc: RequiredChange,
  changed: readonly string[] | undefined,
  labels: readonly string[] | undefined,
  repoHasMatch: boolean | undefined,
): PrWarning | undefined {
  if (changed === undefined || labels === undefined || repoHasMatch !== true) return undefined;
  const re = globToRegExp(rc.paths);
  if (changed.some((p) => re.test(stripSlash(p)))) return undefined;
  const skip = rc.skipLabel.toLowerCase();
  if (skip && labels.some((l) => l.toLowerCase() === skip)) return undefined;
  return {
    rule: "requiredChanges",
    subject: rc.name,
    text: `No ${rc.name} change (${rc.paths}) nor the label "${rc.skipLabel}"`,
    severity: "warning",
    concern: "pr",
    action: { addLabel: rc.skipLabel },
  };
}

/** The warnings of every configured entry; `repoHasMatch` answers per entry. */
export function requiredChangeWarnings(
  list: readonly RequiredChange[],
  changed: readonly string[] | undefined,
  labels: readonly string[] | undefined,
  repoHasMatch: (rc: RequiredChange) => boolean | undefined,
): PrWarning[] {
  return list.flatMap((rc) => {
    const w = requiredChangeWarning(rc, changed, labels, repoHasMatch(rc));
    return w ? [w] : [];
  });
}
