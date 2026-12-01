import s from "./Progress.module.css";

export interface ProgressProps {
  done: number;
  inProgress: number;
  total: number;
  label?: string;
  /**
   * A wider scope on the same scale (019 FR-014): its done and in-progress counts as a faint layer
   * behind. `done`, `inProgress` are then the front share, drawn solid at the start of each
   * segment, and `total` is the scope's total.
   */
  scope?: { done: number; inProgress: number };
}

export function Progress({ done, inProgress, total, label, scope }: ProgressProps) {
  const pct = (n: number) => (total > 0 ? `${((100 * n) / total).toFixed(1)}%` : "0%");
  const aria = {
    role: "progressbar",
    "aria-valuemin": 0,
    "aria-valuemax": total,
    "aria-valuenow": scope ? scope.done : done,
    "aria-label": label ?? `${scope ? scope.done : done} of ${total} done`,
  } as const;
  if (scope)
    return (
      <div className={s.root} {...aria}>
        <span
          className={s.layer}
          data-layer="scope-done"
          style={{ left: 0, width: pct(scope.done) }}
        />
        <span
          className={s.layer}
          data-layer="scope-doing"
          style={{ left: pct(scope.done), width: pct(scope.inProgress) }}
        />
        <span className={s.layer} data-layer="done" style={{ left: 0, width: pct(done) }} />
        <span
          className={s.layer}
          data-layer="doing"
          style={{ left: pct(scope.done), width: pct(inProgress) }}
        />
      </div>
    );
  return (
    <div className={s.root} {...aria}>
      <span className={s.done} style={{ width: pct(done) }} />
      <span className={s.doing} style={{ width: pct(inProgress) }} />
    </div>
  );
}
