import type {
  CapacityBreakdown,
  ActivityBreakdown,
} from "../../../core/planner/people/breakdown.ts";
import type { PiecePart } from "../../../core/planner/people/layout.ts";
import type { CapacityUnits } from "../../../core/planner/people/units.ts";
import { PersonAvatar } from "../Avatar/PersonAvatar.tsx";
import type { LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import { activityColor } from "../SharedCapacity/activityColor.ts";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./CapacityBreakdownCard.module.css";
import { PieceCard } from "./PieceCard.tsx";
import { ActivityCard } from "./ActivityCard.tsx";
import {
  DEFAULT_UNITS,
  HATCH,
  MeterBlock,
  Row,
  Section,
  UnitsSection,
  WorkSection,
  hours,
  round1,
} from "./parts.tsx";

export interface CapacityBreakdownCardProps {
  /** A person's meter. The three variants take one of `breakdown`, `activity` or `piece`. */
  breakdown?: CapacityBreakdown;
  /** An activity bar: the people with hours in it. */
  activity?: ActivityBreakdown;
  /** A By person piece: what each team sprint adds. */
  piece?: { person: string; parts: readonly PiecePart[] };
  /** The model the planner draws for this meter: the card shows the same bar and numbers. */
  meter: LoadMeterModel;
  /** What the meter counts: hours of Tasks or the estimates of Product Backlog Items. */
  mode: "taskHours" | "pbiEstimates";
  /** The sprint's name ("Sprint 12"). */
  sprintName: string;
  /** What the sub line says after the sprint: "6 of 10 days left", "starts Jan 25", "ended Jan 8". */
  when?: string;
  /** The process's Activity list: the n-th takes `--activity-n` (as Members capacity). */
  activities?: readonly string[];
  /** The sprints behind the team velocity ("last 3 sprints"). */
  velocitySprints?: number;
  /** The time and estimate units of the project (048); hours and "units" by default. */
  units?: CapacityUnits;
}

/**
 * The card of a load meter (047): the sum behind the meter, top to bottom. Person: working days, hours per
 * activity, the units when the mode is estimates, then the work against it. Activity bar: the people with hours in the
 * activity and the hours the bar is against. By person piece: what each team sprint adds. Zero lines are left out. It
 * draws no surface of its own: `HoverCardHost` (`PopoverCard`) does.
 */
export function CapacityBreakdownCard(props: CapacityBreakdownCardProps) {
  if (props.activity) return <ActivityCard {...props} activity={props.activity} />;
  if (props.piece) return <PieceCard {...props} piece={props.piece} />;
  if (props.breakdown) return <PersonCard {...props} breakdown={props.breakdown} />;
  return null;
}

function PersonCard({
  breakdown: b,
  meter,
  mode,
  sprintName,
  when,
  activities = [],
  velocitySprints,
  units: labels = DEFAULT_UNITS,
}: CapacityBreakdownCardProps & { breakdown: CapacityBreakdown }) {
  const taskHours = mode === "taskHours";
  const u = b.units;
  const hasCapacity =
    !b.past && b.total !== undefined && (taskHours || (u !== undefined && u.kind !== "none"));
  const noCapacity = !b.past && !hasCapacity;
  const label = (activity: string): string => activity || "Unassigned";
  const colourOf = (activity: string): string =>
    activity === "" ? "var(--fg-muted)" : activityColor(activities.indexOf(activity));
  const days = b.days;
  const ownOffHours =
    taskHours && b.full !== undefined && b.total !== undefined ? b.full - b.total : 0;

  return (
    <div className={s.card} role="status" data-testid="capacity-breakdown-card">
      <div className={s.header}>
        <PersonAvatar person={b.personId ?? b.person} name={b.person} />
        <b className={s.name}>{b.person}</b>
        <span className={s.team}>
          <TeamBadge name={b.team} size="sm" />
          <span className={s.name}>{b.team}</span>
        </span>
      </div>
      <div className={s.sub}>{[sprintName, when].filter(Boolean).join(" · ")}</div>
      <MeterBlock meter={meter} noCapacity={noCapacity} />
      {noCapacity && b.total === undefined && (
        <p className={s.message}>
          No capacity entered for {b.team} · {sprintName}.
        </p>
      )}
      {b.past && <p className={s.message}>Capacity is not read for past sprints.</p>}

      {days && (
        <Section title={days.fromToday === undefined ? "Working days" : "Working days, from today"}>
          <Row value={days.sprint}>
            {days.fromToday === undefined ? "Sprint days" : "Sprint days left"}
          </Row>
          {days.teamOff > 0 && (
            <Row op="−" value={days.teamOff}>
              Team days off
            </Row>
          )}
          {days.ownOff > 0 && (
            <Row op="−" swatch={HATCH} value={days.ownOff}>
              Your days off
            </Row>
          )}
          <Row op="=" result value={`${String(days.worked)} d`}>
            Days to work
          </Row>
        </Section>
      )}

      {b.total !== undefined && !b.past && (
        <Section
          title={labels.time.long === "hours" ? "Hours" : "Days"}
          note={
            <>
              {b.rule === "perActivity"
                ? `Each activity's ${labels.time.long} are its limit.`
                : `The total is the limit; activity ${labels.time.long} are a guide.`}
              {b.overIn.length > 0 && (
                <span className={s.dangerText}> Over in {b.overIn.map(label).join(", ")}.</span>
              )}
              {days && days.ownOff > 0 && ownOffHours > 0
                ? ` Your day off${days.ownOff > 1 ? "s take" : " takes"} ${hours(ownOffHours, labels)}: hatched on the meter.`
                : ""}
            </>
          }
        >
          {b.activities.map((a) => (
            <Row
              key={a.activity}
              swatch={colourOf(a.activity)}
              {...(days
                ? { note: `${round1(a.perDay)} ${labels.time.short} × ${String(days.worked)} d` }
                : {})}
              {...(b.overIn.includes(a.activity) ? { tag: "over" } : {})}
              value={hours(a.hours, labels)}
            >
              {label(a.activity)}
            </Row>
          ))}
          <Row result value={hours(b.total, labels)}>
            Total
          </Row>
        </Section>
      )}

      {u && (
        <UnitsSection
          units={u}
          hours={b.total ?? 0}
          who="Your"
          labels={labels}
          team={b.team}
          {...(velocitySprints === undefined ? {} : { velocitySprints })}
        />
      )}

      <WorkSection
        work={b.work}
        meter={meter}
        taskHours={taskHours}
        hasCapacity={hasCapacity}
        showLeft
        labels={labels}
        overIn={b.overIn}
        {...(b.past ? { past: true } : {})}
      />
    </div>
  );
}
