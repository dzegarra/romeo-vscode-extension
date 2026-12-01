import { type TaskCounts } from "./tasksTip.ts";
import s from "./WorkItemCard.module.css";

/** The tasks as a bar: done green, in progress blue, to do grey, each as wide as its count. */
export function TasksBar({ tasks, title }: { tasks: TaskCounts; title: string }) {
  return (
    <span className={s.barHit} role="img" aria-label={title} title={title}>
      <span className={s.bar}>
        {tasks.done > 0 && <span className={s.segDone} style={{ flex: `${tasks.done} 0 0` }} />}
        {tasks.doing > 0 && <span className={s.segDoing} style={{ flex: `${tasks.doing} 0 0` }} />}
        {tasks.todo > 0 && <span className={s.segTodo} style={{ flex: `${tasks.todo} 0 0` }} />}
      </span>
    </span>
  );
}
