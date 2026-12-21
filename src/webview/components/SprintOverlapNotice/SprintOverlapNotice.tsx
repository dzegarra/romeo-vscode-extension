import { Fragment, type ReactNode } from "react";
import type { SprintOverlap } from "../../../core/planner/cadences.ts";
import { formatDayRange, isShortOverlap, overlapTitle } from "../../../core/planner/overlapText.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { Alert, AlertTitle } from "../ui/alert/alert.tsx";
import s from "./SprintOverlapNotice.module.css";

/** A date range that does not break across lines. */
const fmt = (from: number, to: number): string => formatDayRange(from, to).replace(/ /g, "\u00a0");

export interface SprintOverlapNoticeProps {
  overlaps: readonly SprintOverlap[];
  folded: boolean;
  onToggle: () => void;
}

/** A path that wraps after each backslash. */
function Path({ path }: { path: string }) {
  const segments = path.split("\\");
  return (
    <b className={s.path}>
      {segments.map((seg, i) => (
        <Fragment key={i}>
          {i > 0 ? "\\" : null}
          {i > 0 ? <wbr /> : null}
          {seg}
        </Fragment>
      ))}
    </b>
  );
}

function list(paths: readonly string[]): ReactNode {
  return paths.map((p, i) => (
    <Fragment key={p}>
      {i > 0 ? (i === paths.length - 1 ? " and " : ", ") : null}
      <Path path={p} />
    </Fragment>
  ));
}

function Sentence({ o }: { o: SprintOverlap }) {
  const shared = fmt(o.from, o.to);
  if (o.kind === "same")
    return (
      <p className={s.item}>
        {list([o.kept, ...o.others])} have the same dates ({shared}). Showing <Path path={o.kept} />
        .
      </p>
    );
  if (o.kind === "partial")
    return (
      <p className={s.item}>
        {list([o.kept, ...o.others])} share {shared}. Showing {list(o.others)} from{" "}
        {fmt(o.to + 1, o.to + 1)}.
      </p>
    );
  return (
    <p className={s.item}>
      {list(o.others)} {o.others.length > 1 ? "are" : "is"} inside <Path path={o.kept} /> (share{" "}
      {shared}). Showing <Path path={o.kept} />.
    </p>
  );
}

function Listed({ o }: { o: SprintOverlap }) {
  const shared = fmt(o.from, o.to);
  const kind = o.kind === "same" ? `Same dates, ${shared}` : `Share ${shared}`;
  const tag = o.kind === "partial" ? `From ${fmt(o.to + 1, o.to + 1)}` : "Hidden";
  return (
    <div className={s.item}>
      <span className={s.kind}>{kind}</span>
      <ul className={s.paths}>
        <li>
          <Badge tone="warning" size="sm" className="mr-1.5">
            Shown
          </Badge>
          <Path path={o.kept} />
        </li>
        {o.others.map((p) => (
          <li key={p}>
            <Badge tone="warning" size="sm" className="mr-1.5">
              {tag}
            </Badge>
            <Path path={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const Items = ({ overlaps }: { overlaps: readonly SprintOverlap[] }) =>
  overlaps.map((o, i) =>
    isShortOverlap(o) ? <Sentence key={i} o={o} /> : <Listed key={i} o={o} />,
  );

/** Planner warning: a team's iterations overlap, so some are trimmed or hidden (046). Information only. */
export function SprintOverlapNotice({ overlaps, folded, onToggle }: SprintOverlapNoticeProps) {
  const teams = [...new Set(overlaps.map((o) => o.team))];
  return (
    <Alert
      role="status"
      variant="warning"
      className="flex flex-col items-stretch gap-1 px-3 py-2 text-xs"
    >
      <div className={s.head}>
        <Glyph name="alert-triangle" size={16} className="shrink-0 text-warning" />
        <AlertTitle className="min-h-0 min-w-0 flex-1">{overlapTitle(overlaps)}</AlertTitle>
        <span className="-my-1 -mr-1 shrink-0">
          <Button
            variant="icon"
            compact
            icon={folded ? "chevron-down" : "chevron-up"}
            label={folded ? "Unfold" : "Fold"}
            onClick={onToggle}
          />
        </span>
      </div>
      {folded ? null : (
        <div className={s.body}>
          {teams.length > 1 ? (
            teams.map((team) => (
              <div key={team} className={s.team}>
                <div className={s.teamHead}>
                  <TeamBadge name={team} size="sm" />
                  {team}
                </div>
                <Items overlaps={overlaps.filter((o) => o.team === team)} />
              </div>
            ))
          ) : (
            <Items overlaps={overlaps} />
          )}
          <p className={s.hint}>Fix the dates in Azure Boards, then refresh.</p>
        </div>
      )}
    </Alert>
  );
}
