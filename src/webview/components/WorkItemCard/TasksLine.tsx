import { AnimatePresence, motion, useReducedMotion } from "motion/react-sync";
import { useState } from "react";
import { chipClickMessage, idClickMessage } from "../../../core/cards/actions.ts";
import type { FoldRow, TaskBranch, WorkItemCardModel } from "../../../core/cards/models.ts";
import type { MenuLevel } from "../../../core/menu/target.ts";
import { prKey } from "../../../core/pullRequests/facts.ts";
import { CARD_FOLD, CARD_FOLD_REDUCED, FOLD_ROW, TREE_DRAW } from "../../motion.tsx";
import { Button } from "../Button/Button.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { BranchIcon } from "./BranchIcon.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import type { TypeInfo } from "../types.ts";
import { TasksBar } from "./TasksBar.tsx";
import { taskTotal, tasksSummary, tasksTip } from "./tasksTip.ts";
import s from "./WorkItemCard.module.css";

/** What the card page knows of a task beyond the model: its process marker and its menu level. */
export interface TaskMarker {
  id: number;
  type: TypeInfo;
  menuLevel?: MenuLevel;
  /** The branches the task links, and where they are checked out. */
  branch?: TaskBranch;
}

export interface TasksLineProps {
  card: WorkItemCardModel;
  /** The process marker of the tasks (the model carries only the names). */
  tasks?: readonly TaskMarker[];
  onOpenDetails?: (id: number) => void;
  onOpenPullRequest?: (key: string) => void;
  /** Open at first (stories, canvas). */
  defaultOpen?: boolean;
  /** Controlled: the list is open or not as the page says; `onToggle` asks it to change. */
  open?: boolean;
  onToggle?: () => void;
}

const NEUTRAL_TYPE = (name: string): TypeInfo => ({ name, color: "var(--fg-muted)", icon: "" });

/** "3 PRs open, 1 merged": from the chips of the fold. */
function prsTip(fold: readonly FoldRow[]): { count: number; tip: string } {
  const prs = fold.flatMap((r) => r.prs);
  const merged = prs.filter((p) => p.chip === "completed").length;
  const open = prs.length - merged;
  const part = (n: number, word: string) => `${n} ${word}`;
  const tip = [
    open > 0 ? part(open, open === 1 ? "PR open" : "PRs open") : "",
    merged > 0 ? part(merged, "merged") : "",
  ]
    .filter(Boolean)
    .join(", ");
  return { count: prs.length, tip };
}

function Chip({
  pr,
  workItem,
  onOpenPullRequest,
}: {
  pr: FoldRow["prs"][number];
  workItem?: number;
  onOpenPullRequest: TasksLineProps["onOpenPullRequest"];
}) {
  const key = prKey(pr.repoId, pr.id);
  return (
    <RefBadge
      kind="prChip"
      id={pr.id}
      chip={pr.chip}
      size="sm"
      menu={{
        key,
        open: pr.open,
        draft: pr.draft,
        workItems: pr.workItems.length ? pr.workItems : workItem !== undefined ? [workItem] : [],
      }}
      {...(onOpenPullRequest
        ? { onClick: () => onOpenPullRequest(chipClickMessage(pr).key), tabIndex: -1 as const }
        : {})}
    />
  );
}

function Person({ row }: { row: FoldRow }) {
  return (
    <Avatar
      size="xs"
      {...(row.person ? { name: row.person.name } : {})}
      {...(row.person?.person ? { person: row.person.person } : {})}
    />
  );
}

function Row({
  row,
  index,
  reduce,
  marker,
  p,
}: {
  row: FoldRow;
  index: number;
  reduce: boolean;
  marker: TaskMarker | undefined;
  p: TasksLineProps;
}) {
  const motionProps = {
    variants: FOLD_ROW,
    initial: "enter",
    animate: "open",
    exit: "exit",
    custom: { index, reduce },
  } as const;
  if (row.kind === "pullRequest") {
    const pr = row.prs[0];
    return (
      <motion.div
        className={cx(s.line, s.foldRow, s.lonePr)}
        data-fold-row="pullRequest"
        {...motionProps}
      >
        {pr ? (
          <Chip pr={pr} workItem={p.card.workItem} onOpenPullRequest={p.onOpenPullRequest} />
        ) : null}
        <span className={cx(s.grow, s.clip)} title={row.title}>
          {row.title}
        </span>
        <Person row={row} />
      </motion.div>
    );
  }
  const type = marker?.type ?? NEUTRAL_TYPE("Work item");
  return (
    <motion.div
      className={cx(s.line, s.foldRow)}
      data-fold-row="task"
      data-id={row.id}
      data-level={marker?.menuLevel ?? "task"}
      data-type-name={type.name}
      {...motionProps}
    >
      <RefBadge
        kind="item"
        id={row.id}
        type={type}
        {...(row.category ? { category: row.category } : {})}
        title={row.title}
        size="sm"
        {...(p.onOpenDetails
          ? { onClick: () => p.onOpenDetails?.(idClickMessage(row.id).id), tabIndex: -1 as const }
          : {})}
      />
      {row.prs.map((pr) => (
        <Chip key={pr.id} pr={pr} onOpenPullRequest={p.onOpenPullRequest} />
      ))}
      <span
        className={cx(
          s.grow,
          s.clip,
          row.category === "Completed" && s.muted,
          row.category === "InProgress" && s.strong,
        )}
        title={row.title}
      >
        {row.title}
      </span>
      {marker?.branch ? <BranchIcon branch={marker.branch} /> : null}
      <Person row={row} />
    </motion.div>
  );
}

/**
 * The tasks line of the normal card: the bar, "1 of 4 tasks done · 2 in progress", the PR count, the
 * effort at the right. With a fold (tasks or pull requests) the left part is a button that opens
 * it: a row per task with its PR chips, then the pull requests linked to no task. Nothing to
 * fold: the line says "no tasks yet" and has no chevron.
 */
export function TasksLine(p: TasksLineProps) {
  const { card } = p;
  const { tasks, fold } = card;
  const total = tasks ? taskTotal(tasks) : 0;
  const [inner, setInner] = useState(p.defaultOpen ?? false);
  const open = p.open ?? inner;
  const toggle = () => {
    if (p.onToggle) p.onToggle();
    if (p.open === undefined) setInner((o) => !o);
  };
  const reduce = useReducedMotion() ?? false;
  const hasFold = fold.length > 0;
  const prs = prsTip(fold);
  const label =
    tasks && total > 0 ? (
      <>
        <TasksBar tasks={tasks} title={tasksTip(tasks)} />
        <span className={cx(s.clip, tasks.done === total && s.done)}>{tasksSummary(tasks)}</span>
      </>
    ) : (
      <span className={s.muted}>no tasks yet</span>
    );
  const count =
    prs.count > 0 ? (
      <span className={s.prCount} title={prs.tip}>
        <Glyph name="git-pr" size={10} />
        {prs.count}
      </span>
    ) : null;
  const markers = new Map((p.tasks ?? []).map((t) => [t.id, t]));
  const motionFold = reduce ? CARD_FOLD_REDUCED : CARD_FOLD;
  return (
    <>
      <div className={cx(s.line, s.soft, s.tasksLine)} data-tasks="">
        {hasFold ? (
          <Button
            variant="raw"
            folds={open ? "open" : "closed"}
            ariaLabel={`${tasks && total > 0 ? tasksTip(tasks) : "Pull requests"} · ${open ? "hide" : "show"} the tasks`}
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              toggle();
            }}
          >
            <span className={s.tasksButton}>
              {label}
              {count}
              <motion.span
                className={s.chevron}
                initial={false}
                animate={{ rotate: open ? 180 : 0 }}
                transition={reduce ? { duration: 0 } : TREE_DRAW}
              >
                <Glyph name="chevron-down" size={8} />
              </motion.span>
            </span>
          </Button>
        ) : (
          label
        )}
        {card.effort ? <span className={cx(s.mono, s.effort)}>{card.effort} pts</span> : null}
      </div>
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {hasFold && open ? (
          <motion.div key="fold" className={s.fold} data-fold="" {...motionFold}>
            <div className={s.foldRows}>
              {fold.map((row, i) => (
                <Row
                  key={`${row.kind}:${row.id}`}
                  row={row}
                  index={i}
                  reduce={reduce}
                  marker={markers.get(row.id)}
                  p={p}
                />
              ))}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
