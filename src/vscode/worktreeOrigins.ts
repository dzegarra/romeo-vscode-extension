import type { WorktreeOrigin } from "../core/worktrees/hygiene";

// Where a worktree the extension creates reports what it is for (026 US3, WORKTREE-ORIGIN-1). The creators (the
// review flow, Open in worktree) call `recordWorktreeOrigin`; the tracker, once built, is the sink. A creation
// before the tracker exists is dropped: the classifier then falls back on what the branch is linked to.

export type NewWorktreeOrigin = Omit<WorktreeOrigin, "createdAt">;

let sink: ((origin: NewWorktreeOrigin) => void) | undefined;

export function setWorktreeOriginSink(
  next: ((origin: NewWorktreeOrigin) => void) | undefined,
): void {
  sink = next;
}

export function recordWorktreeOrigin(origin: NewWorktreeOrigin): void {
  sink?.(origin);
}
