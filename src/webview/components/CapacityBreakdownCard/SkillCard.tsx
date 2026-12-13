import type { SkillBreakdown } from "../../../core/planner/people/breakdown.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { activityColor } from "../SharedCapacity/activityColor.ts";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./CapacityBreakdownCard.module.css";
import type { CapacityBreakdownCardProps } from "./CapacityBreakdownCard.tsx";
import { MeterBlock, Section, UnitsSection, WorkSection, cxBright, hours } from "./parts.tsx";

/** The card of a skill bar: the people with hours in the skill, both columns, the one the bar counts bright. */
export function SkillCard({
  skill: k,
  meter,
  mode,
  sprintName,
  activities = [],
  velocitySprints,
}: CapacityBreakdownCardProps & { skill: SkillBreakdown }) {
  const taskHours = mode === "taskHours";
  const perActivity = k.rule === "perActivity";
  const counted = perActivity ? "skill" : "all";
  const hasCapacity = !meter.past && meter.capacity > 0;
  return (
    <div className={s.card} role="status" data-testid="capacity-breakdown-card">
      <div className={s.header}>
        <span
          className={s.swatch}
          style={{ background: activityColor(activities.indexOf(k.skill)) }}
        />
        <b className={s.name}>{k.skill}</b>
        <span className={s.team}>
          <TeamBadge name={k.team} size="sm" />
          <span className={s.name}>{k.team}</span>
        </span>
      </div>
      <div className={s.sub}>{sprintName}</div>
      <MeterBlock meter={meter} noCapacity={false} />
      <Section
        title={`People with ${k.skill} hours`}
        wide
        note={
          perActivity
            ? `Each activity's hours are its limit. The bar counts ${k.skill} hours.`
            : "The total is the limit; activity hours are a guide. The bar counts their total hours."
        }
      >
        {k.people.map((p) => (
          <p key={p.person} className={s.row}>
            <i />
            <span>
              <Avatar name={p.person} size="sm" card={false} />
              {p.person}
            </span>
            <b className={cxBright(counted === "skill")}>{hours(p.skillHours)}</b>
            <b className={cxBright(counted === "all")}>{hours(p.totalHours)}</b>
          </p>
        ))}
        <p className={`${s.row} ${s.result}`}>
          <i />
          <span>Bar is against</span>
          <b className={cxBright(counted === "skill")}>{hours(k.skillHours)}</b>
          <b className={cxBright(counted === "all")}>{hours(k.peopleHours)}</b>
        </p>
      </Section>
      {k.unitSteps && (
        <UnitsSection
          units={k.unitSteps}
          hours={k.hours}
          who="Their"
          team={k.team}
          {...(velocitySprints === undefined ? {} : { velocitySprints })}
        />
      )}
      <WorkSection work={k.work} meter={meter} taskHours={taskHours} hasCapacity={hasCapacity} />
    </div>
  );
}
