import { Fragment, type ReactNode } from "react";
import type { SprintOverlap } from "../../../core/planner/cadences.ts";
import {
  formatDayRange,
  isShortNested,
  isShortOverlap,
  nestedTitle,
  overlapTitle,
} from "../../../core/planner/overlapText.ts";
import type { NestedSelection } from "../../../core/planner/release.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./SprintOverlapNotice.module.css";

/** A date range that does not break across lines. */
const fmt = (from: number, to: number): string => formatDayRange(from, to).replace(/ /g, "\u00a0");

export interface SprintOverlapNoticeProps {
  overlaps?: readonly SprintOverlap[];
  folded?: boolean;
  onToggle?: () => void;
  /** Teams with a nested selection (050): an error notice above the overlap one. */
  nested?: readonly NestedSelection[];
  nestedFolded?: boolean;
  onNestedToggle?: () => void;
}

const NO_OVERLAPS: readonly SprintOverlap[] = [];
const NO_NESTED: readonly NestedSelection[] = [];
const noop = () => {};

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
          <span className={s.tag}>Shown</span>
          <Path path={o.kept} />
        </li>
        {o.others.map((p) => (
          <li key={p}>
            <span className={s.tag}>{tag}</span>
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

function NestedItem({ n, team }: { n: NestedSelection; team: boolean }) {
  if (!isShortNested(n))
    return (
      <div className={s.item}>
        <span className={s.kind}>Both selected, one inside the other</span>
        <ul className={s.tree}>
          <li>
            <Path path={n.outer} />
          </li>
          <li className={s.inner}>
            <Path path={n.inner} />
          </li>
        </ul>
      </div>
    );
  return (
    <p className={s.item}>
      {team ? (
        <>
          Both <Path path={n.outer} /> and <Path path={n.inner} /> are selected.
        </>
      ) : (
        <>
          {n.team} has both <Path path={n.outer} /> and <Path path={n.inner} /> selected.
        </>
      )}
    </p>
  );
}

function Head({
  icon,
  title,
  folded,
  onToggle,
}: {
  icon: "alert-triangle" | "circle-x";
  title: string;
  folded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={s.head}>
      <span className={s.icon}>
        <Glyph name={icon} size={14} />
      </span>
      <span className={s.title}>{title}</span>
      <Button
        variant="icon"
        icon={folded ? "chevron-down" : "chevron-up"}
        label={folded ? "Unfold" : "Fold"}
        onClick={onToggle}
      />
    </div>
  );
}

/** The error: a team's selected iterations nest, so it has no sprints (050). */
function NestedError({
  nested,
  folded,
  onToggle,
}: {
  nested: readonly NestedSelection[];
  folded: boolean;
  onToggle: () => void;
}) {
  const teams = [...new Set(nested.map((n) => n.team))];
  const many = teams.length > 1;
  return (
    <div className={cx(s.ov, s.err, folded && s.folded)} role="alert">
      <Head icon="circle-x" title={nestedTitle(nested)} folded={folded} onToggle={onToggle} />
      {folded ? null : (
        <div className={s.body}>
          {many
            ? teams.map((team) => (
                <div key={team} className={s.team}>
                  <div className={s.teamHead}>
                    <TeamBadge name={team} size="sm" />
                    {team}
                  </div>
                  {nested
                    .filter((n) => n.team === team)
                    .map((n) => (
                      <NestedItem key={n.outer} n={n} team />
                    ))}
                </div>
              ))
            : nested.map((n) => <NestedItem key={n.outer} n={n} team={false} />)}
          <p className={s.item}>
            {many
              ? "Their sprints and capacity are hidden, and their changes are blocked."
              : "Its sprints and capacity are hidden, and its changes are blocked."}
          </p>
          <p className={s.fix}>
            Keep one level in{" "}
            <span className={s.nav}>Project settings → Team configuration → Iterations</span>, then
            refresh.
          </p>
        </div>
      )}
    </div>
  );
}

/** Planner notices: an error when a team's iterations nest (050), a warning when they overlap (046). Only fold. */
export function SprintOverlapNotice({
  overlaps = NO_OVERLAPS,
  folded = false,
  onToggle = noop,
  nested = NO_NESTED,
  nestedFolded = false,
  onNestedToggle = noop,
}: SprintOverlapNoticeProps) {
  return (
    <div className={s.stack}>
      {nested.length > 0 ? (
        <NestedError nested={nested} folded={nestedFolded} onToggle={onNestedToggle} />
      ) : null}
      {overlaps.length > 0 ? (
        <Overlaps overlaps={overlaps} folded={folded} onToggle={onToggle} />
      ) : null}
    </div>
  );
}

function Overlaps({
  overlaps,
  folded,
  onToggle,
}: {
  overlaps: readonly SprintOverlap[];
  folded: boolean;
  onToggle: () => void;
}) {
  const teams = [...new Set(overlaps.map((o) => o.team))];
  return (
    <div className={cx(s.ov, folded && s.folded)} role="status">
      <Head
        icon="alert-triangle"
        title={overlapTitle(overlaps)}
        folded={folded}
        onToggle={onToggle}
      />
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
    </div>
  );
}
