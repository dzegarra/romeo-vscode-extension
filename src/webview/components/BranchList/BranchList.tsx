import type { BranchRowModel } from "../../detailsProtocol.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Glyph } from "../icons.tsx";
import s from "./BranchList.module.css";

export interface BranchListProps {
  branches: BranchRowModel[];
}

/** "3 ahead, 0 behind": only when the branch is tracked (a count is known). */
export function aheadBehindText(b: Pick<BranchRowModel, "ahead" | "behind">): string | undefined {
  if (b.ahead === undefined && b.behind === undefined) return undefined;
  return `${b.ahead ?? 0} ahead, ${b.behind ?? 0} behind`;
}

/**
 * The branches linked to a work item (012 story 3), one row each: the name, its repository, whether
 * it is checked out here and how far it is from its remote. A branch that is not in the user's list
 * has the name only. None linked: one muted row (the page hides the section).
 */
export function BranchList({ branches }: BranchListProps) {
  if (branches.length === 0)
    return (
      <div className={s.list}>
        <div className={s.row}>
          <Glyph name="git-branch" size={14} className={s.icon} />
          <span className={s.muted}>No branch linked</span>
        </div>
      </div>
    );
  return (
    <ul className={s.list} aria-label="Branches">
      {branches.map((b) => {
        const drift = aheadBehindText(b);
        return (
          <li key={`${b.repository ?? ""}/${b.name}`} className={s.row}>
            <Glyph name="git-branch" size={14} className={s.icon} />
            <code className={s.name} title={b.name}>
              {b.name}
            </code>
            {b.repository ? <span className={s.meta}>{b.repository}</span> : null}
            <span className={s.fill} />
            {b.checkedOut ? (
              <Badge tone="accent" icon="check">
                checked out
              </Badge>
            ) : null}
            {drift ? <span className={s.meta}>{drift}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}
