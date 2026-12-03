import { cx } from "../cx.ts";
import s from "./RunTimeBar.module.css";

export type RunTimeTone = "amber" | "blue" | "green" | "red";

export interface RunTimeBarProps {
  /** Waited for an agent. */
  waitMs: number;
  /** Ran (so far, for a run going). */
  runMs: number;
  /** Usual time left of a run going: a dashed part. */
  restMs?: number;
  /** The time scale shared by the bars around it (`timeScale`). */
  scaleMs: number;
  /** Colour of the part that ran: the result of the run. */
  tone: RunTimeTone;
  /** A light runs along the part that ran (none with reduced motion). */
  going?: boolean;
  /** The real times, for the tooltip and screen readers. */
  label: string;
}

export interface BarParts {
  /** Widths in % of the bar. */
  wait: number;
  run: number;
  rest: number;
  /** The wait was cut to fit the scale: a break mark. */
  cut: boolean;
}

/** The wait is cut first when the run does not fit the scale: it is what gets long. */
const MIN_CUT_WAIT = 0.14;

/** The widths of the parts of a bar on its scale (pure, for the tests). */
export function barParts(waitMs: number, runMs: number, restMs: number, scaleMs: number): BarParts {
  const total = waitMs + runMs + restMs;
  const scale = scaleMs > 0 ? scaleMs : total || 1;
  const shownWait =
    total > scale && waitMs > 0
      ? Math.min(waitMs, Math.max(waitMs - (total - scale), scale * MIN_CUT_WAIT))
      : waitMs;
  const whole = Math.max(shownWait + runMs + restMs, scale);
  const width = (ms: number) => (ms / whole) * 100;
  return {
    wait: width(shownWait),
    run: width(runMs),
    rest: width(restMs),
    cut: shownWait < waitMs,
  };
}

const TONES: Readonly<Record<RunTimeTone, string>> = {
  amber: s.amber ?? "",
  blue: s.blue ?? "",
  green: s.green ?? "",
  red: s.red ?? "",
};

/**
 * How long a CI run waited for an agent (hatched) and ran (the colour of its result), on a scale
 * shared by the bars around it; a wait past the scale is cut with a break mark.
 */
export function RunTimeBar({
  waitMs,
  runMs,
  restMs = 0,
  scaleMs,
  tone,
  going = false,
  label,
}: RunTimeBarProps) {
  const parts = barParts(waitMs, runMs, restMs, scaleMs);
  const width = (percent: number) => ({ width: `${String(percent)}%` });
  return (
    <span className={cx(s.runTimeBar, TONES[tone])} role="img" aria-label={label} title={label}>
      {parts.wait > 0 && !parts.cut && <span className={s.wait} style={width(parts.wait)} />}
      {parts.cut && (
        <>
          <span className={s.wait} style={width(parts.wait * 0.35)} />
          <span className={s.cut} aria-hidden="true" />
          <span className={s.wait} style={width(parts.wait * 0.65)} />
        </>
      )}
      {parts.run > 0 && <span className={cx(s.run, going && s.going)} style={width(parts.run)} />}
      {parts.rest > 0 && <span className={s.rest} style={width(parts.rest)} />}
    </span>
  );
}
