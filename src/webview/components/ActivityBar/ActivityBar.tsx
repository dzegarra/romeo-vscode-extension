import { LoadMeter, amountText, type LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";

/** What an activity (an Activity) needs in one sprint against the hours the team has in it (035/FR-013). */
export interface ActivityBarModel {
  /** The activity's name: first in the hover. */
  activity: string;
  /** Remaining Work (or estimates) by category. */
  done: number;
  inProgress: number;
  notStarted: number;
  /** The hours (or converted units) of the members in the activity: 0 when nobody has any. */
  hours: number;
  /** "h" in Task hours, "" in estimates. */
  unit?: string;
  /** No capacity data in Azure DevOps: the number is italic. */
  estimated?: boolean;
  /** Narrow piece: the bar alone. */
  hideNumbers?: boolean;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** The load meter of an activity: thick, split by category; red past the hours, and against 0h. */
export const activityMeterOf = (m: ActivityBarModel): LoadMeterModel => {
  const unit = m.unit ?? "h";
  const planned = round1(m.inProgress + m.notStarted);
  const short = planned - m.hours;
  return {
    planned,
    done: m.done,
    inProgress: m.inProgress,
    capacity: m.hours,
    unit,
    noRoom: m.hours <= 0,
    ...(m.estimated ? { estimated: true } : {}),
    ...(m.hideNumbers ? { hideNumbers: true } : {}),
    tip: `${m.activity}: ${amountText(m.done, m.inProgress, m.notStarted, m.hours, unit)}${
      short > 0 ? `: ${round1(short)}${unit} short` : ""
    }`,
  };
};

/** The per-sprint bar of an activity group's header. */
export function ActivityBar({ model }: { model: ActivityBarModel }) {
  return <LoadMeter model={activityMeterOf(model)} size="thick" />;
}
