import { useId } from "react";
import { cx } from "../cx.ts";
import s from "./RunTimesChart.module.css";

export type RunColumnTone = "amber" | "blue" | "green" | "red";

export interface RunColumn {
  id: number;
  waitMs: number;
  runMs: number;
  /** The result of the run; blue: going. */
  tone: RunColumnTone;
  /** Its real times, in the tooltip of the column. */
  label: string;
}

export interface RunTimesChartProps {
  /** Oldest first. */
  runs: readonly RunColumn[];
  /** The time scale (`timeScale`): a longer column is cut, its wait first. */
  scaleMs: number;
  /** Height in px. */
  height?: number;
  /** What the chart shows, for screen readers. */
  label: string;
}

const COLUMN = 6;
const GAP = 2;
/** Between the part that ran and the wait on top of it. */
const SPLIT = 1;

const TONES: Readonly<Record<RunColumnTone, string>> = {
  amber: s.amber ?? "",
  blue: s.blue ?? "",
  green: s.green ?? "",
  red: s.red ?? "",
};

/**
 * The last runs as tiny columns, oldest on the left: the part that ran at the bottom in the colour
 * of its result, the wait for an agent hatched on top. A wait past the scale is cut (dotted top);
 * the tooltip has the real times.
 */
export function RunTimesChart({ runs, scaleMs, height = 22, label }: RunTimesChartProps) {
  // Safe in url(#…): the ids of React have colons or guillemets.
  const hatch = `hatch-${useId().replace(/[^\w-]/g, "")}`;
  const width = Math.max(0, runs.length * (COLUMN + GAP) - GAP);
  const y = (ms: number) => Math.min(height, Math.max(0, (ms / Math.max(1, scaleMs)) * height));
  return (
    <svg className={s.runTimesChart} width={width} height={height} role="img" aria-label={label}>
      <defs>
        <pattern
          id={hatch}
          width={4}
          height={4}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect className={s.hatchBack} width={4} height={4} />
          <rect className={s.hatchLine} width={1.5} height={4} />
        </pattern>
      </defs>
      {runs.map((run, index) => {
        const left = index * (COLUMN + GAP);
        const ran = Math.max(2, y(run.runMs));
        const room = Math.max(0, height - ran - SPLIT);
        const waited = Math.min(y(run.waitMs), room);
        const cut = run.waitMs > 0 && y(run.waitMs) > room;
        const top = height - ran - SPLIT - waited;
        return (
          <g key={run.id} className={cx(TONES[run.tone])}>
            <title>{run.label}</title>
            {/* The hover target is the whole column, taller than its marks. */}
            <rect className={s.hit} x={left - GAP / 2} y={0} width={COLUMN + GAP} height={height} />
            <rect className={s.run} x={left} y={height - ran} width={COLUMN} height={ran} rx={1} />
            {waited >= 1 && (
              <rect
                fill={`url(#${hatch})`}
                x={left}
                y={top}
                width={COLUMN}
                height={waited}
                rx={1}
              />
            )}
            {cut && (
              <line className={s.cut} x1={left} x2={left + COLUMN} y1={top + 0.5} y2={top + 0.5} />
            )}
          </g>
        );
      })}
    </svg>
  );
}
