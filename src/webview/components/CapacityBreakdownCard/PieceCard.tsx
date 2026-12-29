import type { PiecePart } from "../../../core/planner/people/layout.ts";
import { PersonAvatar } from "../Avatar/PersonAvatar.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./CapacityBreakdownCard.module.css";
import type { CapacityBreakdownCardProps } from "./CapacityBreakdownCard.tsx";
import { DEFAULT_UNITS, MeterBlock, Row, Section, round1 } from "./parts.tsx";

/** The card of a By person piece: what each team sprint adds (its share by working days), then the piece's total. */
export function PieceCard({
  piece,
  meter,
  mode,
  when,
  units: labels = DEFAULT_UNITS,
}: CapacityBreakdownCardProps & {
  piece: { person: string; personId?: string; parts: readonly PiecePart[] };
}) {
  const unit = ` ${mode === "taskHours" ? labels.time.short : labels.estimate.short}`;
  const hasCapacity = !meter.past && piece.parts.some((p) => p.capacity !== undefined);
  const work = meter.planned + (meter.done ?? 0);
  const over = meter.planned - meter.capacity;
  const missing = piece.parts.filter((p) => p.capacity === undefined);
  return (
    <div className={s.card} role="status" data-testid="capacity-breakdown-card">
      <div className={s.header}>
        <PersonAvatar person={piece.personId ?? piece.person} name={piece.person} />
        <b className={s.name}>{piece.person}</b>
      </div>
      {when !== undefined && <div className={s.sub}>{when}</div>}
      <MeterBlock meter={meter} noCapacity={!hasCapacity && !meter.past} />
      <Section title="Team sprints in this piece">
        {piece.parts.map((p) => (
          <div key={`${p.team}|${p.sprint}`} className={s.part}>
            <div className={s.partName}>
              <TeamBadge name={p.team} size="sm" />
              <span className={s.name}>
                {p.team} · {p.sprint}
              </span>
            </div>
            <div className={s.lines}>
              <Row
                value={`${String(p.days)} of ${String(p.sprintDays)} d · ${String(Math.round(p.share * 100))} %`}
              >
                Days in this piece
              </Row>
              <Row
                op="+"
                value={
                  p.capacity === undefined ? (
                    <span className={s.muted}>not entered</span>
                  ) : (
                    `${round1(p.capacity)}${unit}`
                  )
                }
              >
                Capacity
              </Row>
              <Row op="+" value={`${round1(p.done + p.inProgress + p.notStarted)}${unit}`}>
                Work planned
              </Row>
            </div>
          </div>
        ))}
      </Section>
      <Section
        title="This piece"
        {...(hasCapacity && (over > 0 || missing.length > 0)
          ? {
              note: (
                <span className={over > 0 ? s.dangerText : undefined}>
                  {[
                    over > 0 ? `${round1(over)}${unit} over.` : "",
                    ...missing.map((p) => `${p.team} · ${p.sprint} has no capacity entered.`),
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </span>
              ),
            }
          : {})}
      >
        {hasCapacity && <Row value={`${round1(meter.capacity)}${unit}`}>Capacity</Row>}
        <Row
          result
          value={
            hasCapacity
              ? `${round1(work)} of ${round1(meter.capacity)}${unit}`
              : `${round1(work)}${unit}`
          }
        >
          Work planned
        </Row>
      </Section>
    </div>
  );
}
