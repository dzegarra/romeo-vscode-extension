// The "N commits behind" note of my active PR (020 FR-002, port of `behindCount` of the old
// project): the commits of its target the source branch lacks. A PR in conflict says more already,
// and an unknown or zero count says nothing (constitution II). Restart merge never clears it: only
// a push to the source changes the count (API-PR-18). Pure.

export interface BehindNote {
  count: number;
  /** The target branch, short name. */
  target: string;
}

export function behindNote(
  pr: { status: string; conflicts: boolean },
  held: BehindNote | undefined,
): BehindNote | undefined {
  if (pr.status !== "active" || pr.conflicts || !held || !(held.count > 0)) return undefined;
  return { count: held.count, target: held.target };
}
