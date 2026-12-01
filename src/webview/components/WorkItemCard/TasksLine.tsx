import type { WorkItemCardModel } from "../../../core/cards/models.ts";
import { cx } from "../cx.ts";
import { TasksBar } from "./TasksBar.tsx";
import { taskTotal, tasksSummary, tasksTip } from "./tasksTip.ts";
import s from "./WorkItemCard.module.css";

/**
 * The tasks line of the normal card: the bar, "1 of 4 tasks done · 2 in progress", the effort at the
 * right; "no tasks yet" without tasks. The fold of the task rows is the next story: no button yet.
 */
export function TasksLine({ card }: { card: WorkItemCardModel }) {
  const { tasks } = card;
  const total = tasks ? taskTotal(tasks) : 0;
  return (
    <div className={cx(s.line, s.soft, s.tasksLine)} data-tasks="">
      {tasks && total > 0 ? (
        <>
          <TasksBar tasks={tasks} title={tasksTip(tasks)} />
          <span className={cx(s.clip, tasks.done === total && s.done)}>{tasksSummary(tasks)}</span>
        </>
      ) : (
        <span className={s.muted}>no tasks yet</span>
      )}
      {card.effort ? <span className={cx(s.mono, s.effort)}>{card.effort} pts</span> : null}
    </div>
  );
}
