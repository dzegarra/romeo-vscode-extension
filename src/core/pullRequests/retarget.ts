// The Retarget note (020 FR-003, port of `retargetWarnings` of the old project): an active PR whose
// target is not the repository's base branch, and whose own base is gone: a completed PR of the
// same repository had that target as its source (its changes went into the base), or the target
// branch no longer exists (API-PR-11). The base unknown: no note (constitution II). Pure.

export interface RetargetNote {
  /** `merged`: a completed PR had the target as its source; `gone`: the target branch is not on the server. */
  kind: "merged" | "gone";
  /** The target branch, short name. */
  target: string;
  /** The completed PR that merged the target (`merged`), when its id is known. */
  byPr?: number;
  /** The repository's default branch: where Retarget moves the PR. */
  base: string;
}

/** The note in words, as the confirmation says it ("feature/a was merged by PR 41"). */
export const retargetReason = (n: RetargetNote): string =>
  n.kind === "gone"
    ? `${n.target} no longer exists`
    : `${n.target} was merged${n.byPr === undefined ? "" : ` by PR ${n.byPr}`}`;

export interface RetargetInput {
  repoId: string;
  status: string;
  /** The target branch, short name; unknown: no note. */
  targetBranch?: string;
}

export interface CompletedSource {
  id?: number;
  repoId: string;
  sourceBranch: string;
  status: string;
}

/**
 * `targetExists`: whether the target branch is on the server, when known; only `false` counts,
 * undefined (not known) never makes a note.
 */
export function retargetNote(
  pr: RetargetInput,
  base: string | undefined,
  completed: readonly CompletedSource[],
  targetExists?: boolean,
): RetargetNote | undefined {
  const target = pr.targetBranch;
  if (pr.status !== "active" || target === undefined || base === undefined || target === base)
    return undefined;
  const repo = pr.repoId.toLowerCase();
  const by = completed.find(
    (c) => c.status === "completed" && c.repoId.toLowerCase() === repo && c.sourceBranch === target,
  );
  if (by)
    return {
      kind: "merged",
      target,
      base,
      ...(by.id === undefined ? {} : { byPr: by.id }),
    };
  if (targetExists === false) return { kind: "gone", target, base };
  return undefined;
}
