import type { PersonKey } from "../avatars/descriptor";
import { daysOffOf, type DaysOff, type DaysOffPerson } from "../team/daysOff";
import type { AxisDay, DayOffSpan, OffPerson } from "./types";

// The days off on the axis (015 US4; TIMELINE-60..62): which drawn days a person is off, as the
// stripes' spans and the avatars above the days. Dates are 014's day keys (`AxisDay.date`).

export interface OffSubject {
  /** The section's id, the key of the spans. */
  id: string;
  name: string;
  you: boolean;
  /** The photo key of the person (016); the user's is the page's. */
  personKey?: PersonKey;
  person: DaysOffPerson;
}

/** The days of the axis the dates fall on; a day off column (weekend) is kept, flagged. */
function drawn(days: readonly AxisDay[], dates: readonly string[]): number[] {
  const set = new Set(dates);
  return days.flatMap((d, i) => (set.has(d.date) ? [i] : []));
}

/** Runs of neighbouring drawn days a person is off; a run with no working day is dropped. */
export function offSpans(
  days: readonly AxisDay[],
  dates: readonly string[],
  name: string,
): DayOffSpan[] {
  const out: DayOffSpan[] = [];
  let run: number[] = [];
  const close = (): void => {
    const first = run[0];
    const last = run.at(-1);
    if (first !== undefined && last !== undefined) {
      const count = run.filter((i) => days[i]?.dayOff !== true).length;
      const a = days[first]?.label ?? "";
      const b = days[last]?.label ?? "";
      if (count > 0)
        out.push({
          from: first,
          to: last + 1,
          days: count,
          title: `${name} · off ${first === last ? a : `${a} – ${b}`}`,
        });
    }
    run = [];
  };
  for (const i of drawn(days, dates)) {
    if (run.length > 0 && run.at(-1) !== i - 1) close();
    run.push(i);
  }
  close();
  return out;
}

export interface OffResult {
  byPerson: Record<string, DayOffSpan[]>;
  /** The axis' days with `off` filled (working days only), the user first. */
  days: AxisDay[];
}

/** The spans of each subject and the axis' who-is-off, from the days off read. */
export function offModel(
  days: readonly AxisDay[],
  daysOff: DaysOff | undefined,
  subjects: readonly OffSubject[],
): OffResult {
  const byPerson: Record<string, DayOffSpan[]> = {};
  const who = new Map<string, OffPerson[]>();
  if (daysOff) {
    const ordered = [...subjects].sort((a, b) => Number(b.you) - Number(a.you));
    for (const s of ordered) {
      const dates = daysOffOf(daysOff, s.person);
      if (dates.length === 0) continue;
      const spans = offSpans(days, dates, s.name);
      if (spans.length === 0) continue;
      byPerson[s.id] = spans;
      for (const sp of spans)
        for (let i = sp.from; i < sp.to; i++) {
          const day = days[i];
          if (!day || day.dayOff || !dates.includes(day.date)) continue;
          who.set(day.date, [
            ...(who.get(day.date) ?? []),
            { name: s.name, you: s.you, ...(s.personKey ? { personKey: s.personKey } : {}) },
          ]);
        }
    }
  }
  return {
    byPerson,
    days: days.map((d) => {
      const off = who.get(d.date);
      return off ? { ...d, off } : d;
    }),
  };
}
