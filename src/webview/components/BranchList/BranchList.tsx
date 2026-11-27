import type { BranchRowModel } from "../../detailsProtocol.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { Spinner } from "../StateBar/StateBar.tsx";
import { cx } from "../cx.ts";
import { Hint } from "../Tooltip/Hint.tsx";
import s from "./BranchList.module.css";

export interface BranchListProps {
  branches: BranchRowModel[];
  /** A click on a pull request badge (013 story 4). */
  onOpenPullRequest?: (repoId: string, branch: string, prId: number) => void;
  /** A click on Create PR. */
  onCreatePullRequest?: (repoId: string, branch: string) => void;
}

/** "3 ahead, 0 behind": only when the branch is tracked (a count is known). */
export function aheadBehindText(b: Pick<BranchRowModel, "ahead" | "behind">): string | undefined {
  if (b.ahead === undefined && b.behind === undefined) return undefined;
  return `${b.ahead ?? 0} ahead, ${b.behind ?? 0} behind`;
}

/**
 * The branches linked to a work item (012 story 3), one row each: the name, its repository, whether
 * it is checked out here and how far it is from its remote. A branch that is not in the user's list
 * has the name only. None linked: nothing (the page hides the section).
 */
export function BranchList({ branches, onOpenPullRequest, onCreatePullRequest }: BranchListProps) {
  if (branches.length === 0) return null;
  return (
    <ul className={s.list} aria-label="Branches">
      {branches.map((b) => {
        const drift = aheadBehindText(b);
        const repoId = b.repoId ?? "";
        const meta = b.deleted
          ? [b.repository, "deleted"].filter(Boolean).join(" · ")
          : b.repository;
        return (
          <li key={`${b.repository ?? ""}/${b.name}`} className={s.row}>
            <code className={cx(s.name, b.deleted && s.gone)} title={b.name}>
              {b.name}
            </code>
            {meta ? <span className={s.meta}>{meta}</span> : null}
            <span className={s.fill} />
            {b.checkedOut ? (
              <Badge tone="accent" icon="check">
                checked out
              </Badge>
            ) : null}
            {drift ? <span className={s.drift}>{drift}</span> : null}
            {b.deleted
              ? null
              : b.pullRequests?.map((pr) => (
                  <Hint key={pr.id} text={`Open !${pr.id} in Azure DevOps: ${pr.status}`}>
                    <button
                      type="button"
                      className={s.prButton}
                      aria-label={`Open pull request !${pr.id}`}
                      onClick={() => onOpenPullRequest?.(repoId, b.name, pr.id)}
                    >
                      <Badge tone="neutral" icon="git-pr">
                        !{pr.id} {pr.status}
                      </Badge>
                    </button>
                  </Hint>
                ))}
            {b.deleted ? null : b.creating ? (
              <span className={s.running} role="status" aria-busy="true">
                <Spinner />
                Creating PR…
              </span>
            ) : b.canCreatePullRequest ? (
              <Button
                variant="mini"
                icon="git-pr"
                onClick={() => onCreatePullRequest?.(repoId, b.name)}
              >
                Create PR
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export interface BranchSectionProps {
  branches: BranchRowModel[];
  /** The item is in the user's list: the heading has New branch. */
  canNewBranch: boolean;
  /** New branch's flow is running: "Creating branch…" replaces the button. */
  creating?: boolean;
  onNewBranch?: () => void;
  onOpenPullRequest?: BranchListProps["onOpenPullRequest"];
  onCreatePullRequest?: BranchListProps["onCreatePullRequest"];
}

/** The Branches section: the heading with its count and New branch, then the list (013 story 2). */
export function BranchSection({
  branches,
  canNewBranch,
  creating,
  onNewBranch,
  onOpenPullRequest,
  onCreatePullRequest,
}: BranchSectionProps) {
  if (branches.length === 0 && !canNewBranch) return null;
  return (
    <section className={s.section} aria-labelledby="details-branches-heading">
      <div className={s.heading}>
        <h2 id="details-branches-heading" className={s.title}>
          Branches
          {branches.length > 0 ? <span className={s.count}>{branches.length}</span> : null}
        </h2>
        <span className={s.fill} />
        {creating ? (
          <span className={s.busy} role="status" aria-busy="true">
            <Spinner />
            Creating branch…
          </span>
        ) : canNewBranch ? (
          <Button variant="link" icon="plus" onClick={onNewBranch}>
            New branch
          </Button>
        ) : null}
      </div>
      {branches.length === 0 ? (
        <ul className={s.list} aria-label="Branches">
          <li className={cx(s.row, s.empty)}>No branch linked yet.</li>
        </ul>
      ) : (
        <BranchList
          branches={branches}
          {...(onOpenPullRequest ? { onOpenPullRequest } : {})}
          {...(onCreatePullRequest ? { onCreatePullRequest } : {})}
        />
      )}
    </section>
  );
}
