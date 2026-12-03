import type { TaskBranch } from "../../../core/cards/models.ts";
import { Glyph } from "../icons.tsx";
import s from "./WorkItemCard.module.css";

const STATE = {
  here: "Checked out here",
  worktree: "Checked out in another worktree",
  linked: "Linked branch",
} as const;

const CLASS = { here: s.here, worktree: s.worktree, linked: s.linked } as const;

/**
 * The branch icon of a task row (021 FR-014), as the old HereIcon: the blue branch with a pulse when a branch
 * is checked out here (none under reduced motion, in CSS), the worktree icon when another worktree has it,
 * the plain muted branch otherwise. Every branch name is the native tooltip.
 */
export function BranchIcon({ branch }: { branch: TaskBranch }) {
  const kind = branch.here ? "here" : branch.worktree ? "worktree" : "linked";
  const label = STATE[kind];
  const names = branch.names.join("\n");
  return (
    <span
      className={CLASS[kind]}
      data-branch={kind}
      role="img"
      aria-label={`${label}: ${branch.names.join(", ")}`}
      title={`${label}\n${names}`}
    >
      <Glyph name={kind === "worktree" ? "folder-git" : "git-branch"} size={12} />
    </span>
  );
}
