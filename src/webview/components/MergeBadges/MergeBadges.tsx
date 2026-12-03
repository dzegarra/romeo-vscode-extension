import type { MergeRef } from "../../../core/branches/branchStatus.ts";
import { RefBadge } from "../RefBadge/RefBadge.tsx";

export interface MergeBadgesProps {
  merges: readonly MergeRef[];
  /** Other merges not shown: "+n". */
  more?: number;
  /** Makes each badge a right-click target of its pull request (`<repositoryId>/<id>`). */
  repositoryId?: string;
}

/** The merges of a run of a branch as RefBadges, the user's in amber, then "+n". */
export function MergeBadges({ merges, more = 0, repositoryId }: MergeBadgesProps) {
  return (
    <>
      {merges.map(({ id, mine }) => (
        <RefBadge
          key={id}
          kind="pr"
          state="merged"
          id={id}
          size="sm"
          title={mine ? "Your pull request" : undefined}
          {...(mine ? { needsYou: "Yours" } : {})}
          {...(repositoryId ? { menu: { key: `${repositoryId}/${String(id)}` } } : {})}
        />
      ))}
      {more > 0 && <span>+{more}</span>}
    </>
  );
}
