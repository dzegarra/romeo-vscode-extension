import type { HereKind } from "../../../core/cards/models.ts";
import { Glyph } from "../icons.tsx";
import s from "./WorkItemCard.module.css";

const TIPS: Readonly<Record<HereKind, string>> = {
  current: "Checked out here: the branch you are on",
  worktree: "Checked out in another worktree",
};

/** The branch mark of a card head: the blue branch with a pulse here, the still worktree icon elsewhere. */
export function HereMark({ kind }: { kind: HereKind }) {
  return (
    <span
      className={kind === "worktree" ? s.worktree : s.here}
      data-here={kind}
      role="img"
      aria-label={TIPS[kind]}
      title={TIPS[kind]}
    >
      <Glyph name={kind === "worktree" ? "folder-git" : "git-branch"} size={12} />
    </span>
  );
}
