import type { ActivityBreakdown } from "../../../core/planner/people/breakdown.ts";
import { PersonAvatar } from "../Avatar/PersonAvatar.tsx";
import { activityColor } from "../SharedCapacity/activityColor.ts";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./CapacityBreakdownCard.module.css";
import type { CapacityBreakdownCardProps } from "./CapacityBreakdownCard.tsx";
import {
  DEFAULT_UNITS,
  MeterBlock,
  Section,
  UnitsSection,
  WorkSection,
  cxBright,
  hours,
} from "./parts.tsx";

/** The card of an activity bar: the people with hours in the activity, both columns, the one the bar counts bright. */
export function ActivityCard({
  activity: k,
  meter,
  mode,
  sprintName,
  activities = [],
  velocitySprints,
  units: labels = DEFAULT_UNITS,
}: CapacityBreakdownCardProps & { activity: ActivityBreakdown }) {
  const long = labels.time.long;
  const taskHours = mode === "taskHours";
  const perActivity = k.rule === "perActivity";
  const counted = perActivity ? "activity" : "all";
  const hasCapacity = !meter.past && meter.capacity > 0;
  return (
    <div className={s.card} role="status" data-testid="capacity-breakdown-card">
      <div className={s.header}>
        <span
          className={s.swatch}
          style={{ background: activityColor(activities.indexOf(k.activity)) }}
        />
        <b className={s.name}>{k.activity}</b>
        <span className={s.team}>
          <TeamBadge name={k.team} size="sm" />
          <span className={s.name}>{k.team}</span>
        </span>
      </div>
      <div className={s.sub}>{sprintName}</div>
      <MeterBlock meter={meter} noCapacity={false} />
      <Section
        title={`People with ${k.activity} ${long}`}
        wide
        note={
          perActivity
            ? `Each activity's ${long} are its limit. The bar counts ${k.activity} ${long}.`
            : `The total is the limit; activity ${long} are a guide. The bar counts their total ${long}.`
        }
      >
        {k.people.map((p) => (
          <p key={p.personId ?? p.person} className={s.row}>
            <i />
            <span>
              <PersonAvatar person={p.personId ?? p.person} name={p.person} />
              {p.person}
            </span>
            <b className={cxBright(counted === "activity")}>{hours(p.activityHours, labels)}</b>
            <b className={cxBright(counted === "all")}>{hours(p.totalHours, labels)}</b>
          </p>
        ))}
        <p className={`${s.row} ${s.result}`}>
          <i />
          <span>Bar is against</span>
          <b className={cxBright(counted === "activity")}>{hours(k.activityHours, labels)}</b>
          <b className={cxBright(counted === "all")}>{hours(k.peopleHours, labels)}</b>
        </p>
      </Section>
      {k.unitSteps && (
        <UnitsSection
          units={k.unitSteps}
          hours={k.hours}
          who="Their"
          labels={labels}
          team={k.team}
          {...(velocitySprints === undefined ? {} : { velocitySprints })}
        />
      )}
      <WorkSection
        work={k.work}
        meter={meter}
        taskHours={taskHours}
        hasCapacity={hasCapacity}
        labels={labels}
      />
    </div>
  );
}
