// The change log of the planner: what was written, per release, and for how long it is kept (FR-014).
// Pure. `ChangeGroup` is the protocol's type; this adds the key of a release and the pruning.
import type { ChangeGroup, ChangeLine } from "../../webview/plannerProtocol";

/** The log is kept this long (days). */
export const LOG_DAYS = 30;
/** Groups kept per release. */
export const MAX_GROUPS = 200;
const DAY_MS = 86_400_000;

/** Groups by release key. */
export type ChangeLog = Record<string, ChangeGroup[]>;

/** The key of a release: its node path, or `range:<start>..<end>` for a date range (days, `YYYY-MM-DD`). */
export function releaseKey(release: { path: string } | { start: string; end: string }): string {
  return "path" in release ? release.path : `range:${release.start}..${release.end}`;
}

export function newGroup(id: string, at: number, title: string): ChangeGroup {
  return { id, at, title, lines: [], state: "applied" };
}

/** One more work item written: recorded as soon as its PATCH is answered, with the revision of the answer. */
export function withLine(group: ChangeGroup, line: ChangeLine): ChangeGroup {
  return { ...group, lines: [...group.lines, line] };
}

/** A write failed halfway: what was written stays (and can be undone); with nothing written it is not partly. */
export function failGroup(group: ChangeGroup, error: string): ChangeGroup {
  return { ...group, state: group.lines.length > 0 ? "partly" : group.state, error };
}

/** Newest first, nothing older than 30 days, nothing without lines, at most 200. */
export function pruneGroups(groups: readonly ChangeGroup[], now: number): ChangeGroup[] {
  const oldest = now - LOG_DAYS * DAY_MS;
  return groups
    .filter((g) => g.at >= oldest && g.lines.length > 0)
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_GROUPS);
}

/** The group replaced by its newer self (same id) or added, for one release; the rest of the log is untouched. */
export function recordGroup(
  log: Readonly<ChangeLog>,
  key: string,
  group: ChangeGroup,
  now: number,
): ChangeLog {
  const groups = log[key] ?? [];
  const next = groups.some((g) => g.id === group.id)
    ? groups.map((g) => (g.id === group.id ? group : g))
    : [group, ...groups];
  return { ...log, [key]: pruneGroups(next, now) };
}

/** The log with every release pruned; releases left empty are dropped. */
export function pruneLog(log: Readonly<ChangeLog>, now: number): ChangeLog {
  const out: ChangeLog = {};
  for (const [key, groups] of Object.entries(log)) {
    const kept = pruneGroups(groups, now);
    if (kept.length > 0) out[key] = kept;
  }
  return out;
}

/** The groups to show for a release, newest first. */
export function groupsFor(log: Readonly<ChangeLog>, key: string, now: number): ChangeGroup[] {
  return pruneGroups(log[key] ?? [], now);
}
