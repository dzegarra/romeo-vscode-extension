import { memo, useMemo, type CSSProperties } from "react";
import { type Day } from "../../../core/planner/dates.ts";
import { RenderCount } from "../../pageStore.ts";
import { useCapacityUi } from "../../planner/capacityUiStore.ts";
import { BoardGrid } from "../BoardGrid/BoardGrid.tsx";
import { cx } from "../cx.ts";
import { type ActivityInfo, type DayBar, type PersonRow } from "./model.ts";
import s from "./SharedCapacity.module.css";
import { hText, infoOf, round1, type LaneGrid } from "./shared.ts";

/** The board's grid down a person's header, as down their team lanes: the sprints of their first team. */
export function HeaderGrid({ grid, team }: { grid: LaneGrid; team: string | undefined }) {
  return (
    <BoardGrid
      scale={grid.scale}
      currentSprint
      rowsBands={[{ top: 0, sprints: grid.sprintsOf(team ?? "") }]}
    />
  );
}

/** A day of the header: the stack of activities, the amber gap under the target, the red top above it, the cut. */
const DayColumn = memo(function DayColumn({
  bar,
  personId,
  target,
  activities,
  x,
  on,
  after,
}: {
  bar: DayBar;
  personId: string;
  target: number;
  activities: readonly ActivityInfo[];
  x: (d: Day) => number;
  on: boolean;
  /** The bar of the working day before: a cut total is written once over a run of equal days. */
  after: DayBar | undefined;
}) {
  const cap = target * 1.5;
  const shown = Math.min(bar.total, cap);
  const cut = bar.total > cap;
  // Past the ceiling the activities shrink to fill it, each keeping its share (the cut and the total say the rest).
  const k = cut ? cap / bar.total : 1;
  let offset = 0;
  return (
    <RenderCount id="Cap.Cell">
      <i
        className={s.col}
        style={{ left: x(bar.day) + 1.5, width: Math.max(1, x(bar.day + 1) - x(bar.day) - 3) }}
        data-day={bar.day}
        data-person={personId}
      >
        <span className={cx(s.stack, on && s.stackOn)} style={{ ["--t" as string]: shown }}>
          {bar.segments.map((g) => {
            const at = offset;
            offset += g.hours * k;
            return (
              <b
                key={g.key}
                className={s.seg}
                data-activity={g.key}
                style={
                  {
                    ["--o" as string]: at,
                    ["--g" as string]: g.hours * k,
                    ["--c" as string]: infoOf(activities, g.key).colour,
                  } as CSSProperties
                }
              />
            );
          })}
        </span>
        {bar.total > 0 && bar.total < target && (
          <span
            className={s.gap}
            style={{ ["--t" as string]: bar.total, ["--g" as string]: target - bar.total }}
          />
        )}
        {bar.total > target && !cut && (
          <span className={s.excess} style={{ ["--t" as string]: shown }} />
        )}
        {cut && (
          <>
            <span className={s.cut} />
            {(after?.total !== bar.total || after.day !== bar.day - 1) && (
              <em className={s.tot}>{hText(bar.total)}</em>
            )}
          </>
        )}
      </i>
    </RenderCount>
  );
});

/**
 * The person's day bars as the hours of a gesture draw them (056/D3, FR-005): the written days plus, on the days of
 * each sprint with typed hours, the difference between those and the bar's written ones. A day the sprint does not
 * cover, or that is off for the person or the team, keeps its object.
 */
function withPendingDays(
  person: PersonRow,
  typed: Readonly<Record<string, Readonly<Record<string, number>>>>,
  activities: readonly ActivityInfo[],
): DayBar[] {
  const order = (key: string): number => {
    const i = key === "" ? activities.length : activities.findIndex((a) => a.key === key);
    return i < 0 ? 1e9 : i;
  };
  let days = person.days;
  for (const [key, hours] of Object.entries(typed)) {
    const [teamId, sprintId] = key.split("/");
    const lane = person.lanes.find((l) =>
      l.bars.some((b) => b.teamId === teamId && b.sprintId === sprintId),
    );
    const bar = lane?.bars.find((b) => b.teamId === teamId && b.sprintId === sprintId);
    if (!lane || !bar) continue;
    const was = Object.fromEntries(bar.segments.map((g) => [g.key, g.hours]));
    const delta: Record<string, number> = {};
    for (const k of new Set([...Object.keys(was), ...Object.keys(hours)]))
      if ((hours[k] ?? 0) !== (was[k] ?? 0)) delta[k] = (hours[k] ?? 0) - (was[k] ?? 0);
    if (Object.keys(delta).length === 0) continue;
    days = days.map((d) => {
      if (d.day < bar.start || d.day >= bar.end || d.off) return d;
      if (d.card.teams.some((t) => t.team === lane.team && t.teamOff)) return d;
      const sum: Record<string, number> = Object.fromEntries(
        d.segments.map((g) => [g.key, g.hours]),
      );
      for (const [k, v] of Object.entries(delta)) sum[k] = Math.max(0, (sum[k] ?? 0) + v);
      const segments = Object.entries(sum)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => ({ key: k, hours: round1(v) }))
        .sort((a, b) => order(a.key) - order(b.key));
      return { ...d, segments, total: round1(segments.reduce((n, g) => n + g.hours, 0)) };
    });
  }
  return days;
}

/** The day columns of a person's header: they alone read the hours typed on this person's bars (056/D3). */
export const PersonDays = memo(function PersonDays({
  person,
  target,
  activities,
  x,
  hoverDay,
}: {
  person: PersonRow;
  target: number;
  activities: readonly ActivityInfo[];
  x: (d: Day) => number;
  hoverDay: Day | undefined;
}) {
  // The person's own entry of the store: the same object until one of their bars is stepped.
  const typed = useCapacityUi((st) => st.pending[person.id]);
  const days = useMemo(
    () => (typed ? withPendingDays(person, typed, activities) : person.days),
    [person, typed, activities],
  );
  return (
    <>
      {days
        .filter((b) => b.total > 0)
        .map((b, i, drawn) => (
          <DayColumn
            key={b.day}
            bar={b}
            personId={person.id}
            target={target}
            activities={activities}
            x={x}
            on={hoverDay === b.day}
            after={drawn[i - 1]}
          />
        ))}
    </>
  );
});
