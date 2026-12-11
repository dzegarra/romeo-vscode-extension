// 022 FR-006: sprints with the same start and finish dates (several teams on synced sprints)
// draw one bracket. The label is the longest run of whole words every name shares; no process,
// type or team name is known here (constitution I).

export interface MergeSprint {
  id: string;
  name: string;
  /** Unique label (046) when leaf names collide; the tooltip names use it. */
  label?: string;
  /** `YYYY-MM-DD…`, the time part is ignored. */
  start: string;
  finish: string;
}

export interface MergedSprint<T extends MergeSprint = MergeSprint> {
  /** The first member's id. */
  id: string;
  label: string;
  /** Every member's full name, for the tooltip; only when two or more sprints merged. */
  names?: string[];
  members: T[];
}

const words = (name: string): string[] => name.split(/\s+/).filter(Boolean);

/** The longest run of whole words shared, in order, by every name; empty when none. */
function sharedRun(names: readonly string[]): string[] {
  const all = names.map(words);
  const [first, ...rest] = all;
  if (!first) return [];
  const has = (run: string[], list: string[]): boolean => {
    for (let i = 0; i + run.length <= list.length; i++) {
      if (run.every((w, k) => list[i + k] === w)) return true;
    }
    return false;
  };
  for (let len = first.length; len > 0; len--) {
    for (let i = 0; i + len <= first.length; i++) {
      const run = first.slice(i, i + len);
      if (rest.every((l) => has(run, l))) return run;
    }
  }
  return [];
}

/** "Sprint 3" for "Team 1 Sprint 3" + "Team 2 Sprint 3"; "N sprints" when nothing useful is shared. */
export function mergedLabel(names: readonly string[]): string {
  const unique = [...new Set(names)];
  if (unique.length === 1) return unique[0] ?? "";
  const run = sharedRun(unique);
  const text = run.join(" ");
  return /\p{L}/u.test(text) ? text : `${String(names.length)} sprints`;
}

/** Groups by equal start and finish dates (calendar days), in the order of first appearance. */
export function mergeSprints<T extends MergeSprint>(sprints: readonly T[]): MergedSprint<T>[] {
  const groups = new Map<string, T[]>();
  for (const s of sprints) {
    const key = `${s.start.slice(0, 10)}|${s.finish.slice(0, 10)}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups.values()].map((members) => {
    const [first] = members;
    if (members.length === 1 && first)
      return { id: first.id, label: first.label ?? first.name, members };
    const names = members.map((m) => m.name);
    return {
      id: first?.id ?? "",
      label: mergedLabel(names),
      names: members.map((m) => m.label ?? m.name),
      members,
    };
  });
}
