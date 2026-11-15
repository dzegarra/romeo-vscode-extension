import s from "./Progress.module.css";

export interface ProgressProps {
  done: number;
  inProgress: number;
  total: number;
  label?: string;
}

export function Progress({ done, inProgress, total, label }: ProgressProps) {
  const pct = (n: number) => (total > 0 ? `${((100 * n) / total).toFixed(1)}%` : "0%");
  return (
    <div
      className={s.root}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-label={label ?? `${done} of ${total} done`}
    >
      <span className={s.done} style={{ width: pct(done) }} />
      <span className={s.doing} style={{ width: pct(inProgress) }} />
    </div>
  );
}
