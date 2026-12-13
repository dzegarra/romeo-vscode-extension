import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { MarkKind, TeamColumn, TreeRow } from "../../../core/structure/model.ts";
import { Badge } from "../Badge/Badge.tsx";
import { cx } from "../cx.ts";
import { HoverCardHost, type HoverTarget } from "../HoverCardHost/HoverCardHost.tsx";
import { Glyph } from "../icons.tsx";
import { useTeamPaints } from "../../teamPalette.tsx";
import { StructureMark } from "../StructureMark/StructureMark.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./StructureMatrix.module.css";
import {
  describeCell,
  formatRange,
  notSetUpText,
  ownerAbove,
  pathOf,
  type MatrixMode,
} from "./structureText.ts";

export interface StructureMatrixProps {
  /** The tree, in order, with each team's marks. */
  rows: readonly TreeRow[];
  /** One column each, in the order to draw (yours first, then by likely activity: `orderByActivity`). */
  teams: readonly TeamColumn[];
  /** The heading of the tree column ("Iteration", "Area"). */
  corner: string;
  /** What the rows are: the words of the tooltips. */
  mode: MatrixMode;
  /** The keys of the folded rows, when the page keeps them; without it the matrix keeps its own. */
  folded?: ReadonlySet<string>;
  /** Folded at first, when the matrix keeps its own. */
  defaultFolded?: ReadonlySet<string>;
  /** A row was folded or opened. */
  onToggle?: (key: string, folded: boolean) => void;
  /** The "…" button of a header (shows on hover and focus); the links are the page's (T016). */
  headerMenu?: (team: TeamColumn) => ReactNode;
  /** The matrix scrolls inside this height; none: it is as tall as its rows. */
  maxHeight?: number | string;
  /** Tooltips on hover and focus; Options > hover cards off turns them off. Default on. */
  tooltips?: boolean;
  /** The width of the tree column in px, when the page keeps it; without it the matrix keeps its own. */
  treeWidth?: number;
  /** The tree column was resized (on release of the drag, or per arrow key). */
  onTreeWidth?: (px: number) => void;
}

const EMPTY: readonly MarkKind[] = [];
const SEP = "\u001f";
const TREE_DEFAULT = 256;
const TREE_MIN = 160;
const TREE_MAX = 640;
const clampTree = (px: number) => Math.round(Math.min(TREE_MAX, Math.max(TREE_MIN, px)));

/**
 * The matrix of the project-structure panel (049): the tree on the left, one column per team, a
 * mark where the team follows or owns a node. The tree column and the header row stay put while
 * the rest scrolls; each row with children folds on its own (a folded row hides its children in
 * every column and keeps its own marks). `role="treegrid"`; the tooltips go through one
 * `HoverCardHost`.
 */
export function StructureMatrix({
  rows,
  teams,
  corner,
  mode,
  folded,
  defaultFolded,
  onToggle,
  headerMenu,
  maxHeight,
  tooltips = true,
  treeWidth,
  onTreeWidth,
}: StructureMatrixProps) {
  const area = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState<ReadonlySet<string>>(defaultFolded ?? new Set());
  const shut = folded ?? own;
  const toggle = useCallback(
    (key: string) => {
      const next = new Set(shut);
      const now = !next.delete(key);
      if (now) next.add(key);
      if (!folded) setOwn(next);
      onToggle?.(key, now);
    },
    [shut, folded, onToggle],
  );
  // Each badge in its team colour, distinct within the columns (the one palette of every view).
  const paints = useTeamPaints(teams.map((t) => t.name));
  // The tree column's width: the page's, else the matrix's own; a drag shows live and saves on release.
  const [ownWidth, setOwnWidth] = useState(TREE_DEFAULT);
  const [dragWidth, setDragWidth] = useState<number | undefined>();
  const width = dragWidth ?? treeWidth ?? ownWidth;
  const commitWidth = (px: number) => {
    const w = clampTree(px);
    if (treeWidth === undefined) setOwnWidth(w);
    onTreeWidth?.(w);
  };
  const startDrag = (e: PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const w0 = width;
    let last = w0;
    const move = (ev: globalThis.PointerEvent) => {
      last = clampTree(w0 + ev.clientX - x0);
      setDragWidth(last);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      setDragWidth(undefined);
      commitWidth(last);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  const keyResize = (e: KeyboardEvent<HTMLSpanElement>) => {
    const step = e.shiftKey ? 48 : 16;
    if (e.key === "ArrowLeft") commitWidth(width - step);
    else if (e.key === "ArrowRight") commitWidth(width + step);
    else if (e.key === "Home") commitWidth(TREE_MIN);
    else if (e.key === "End") commitWidth(TREE_MAX);
    else return;
    e.preventDefault();
  };

  // The rows that show: a folded row hides everything deeper until the next row at its depth.
  const visible = useMemo(() => {
    const out: number[] = [];
    let hideBelow = Infinity;
    rows.forEach((r, i) => {
      if (r.depth > hideBelow) return;
      hideBelow = shut.has(r.key) ? r.depth : Infinity;
      out.push(i);
    });
    return out;
  }, [rows, shut]);

  const scrolled = (e: { currentTarget: HTMLDivElement }) => {
    const el = e.currentTarget;
    el.toggleAttribute("data-x", el.scrollLeft > 0);
    el.toggleAttribute("data-y", el.scrollTop > 0);
  };

  const render = (t: HoverTarget) => {
    const [kind, a, b] = (t.key ?? "").split(SEP);
    if (kind === "h") {
      const team = teams.find((x) => x.id === a);
      return team ? headerCard(team) : undefined;
    }
    const index = rows.findIndex((r) => r.key === (kind === "r" ? a : b));
    const row = rows[index];
    if (!row) return undefined;
    if (kind === "r")
      return {
        label: row.name,
        content: (
          <div className={s.tip}>
            <p>
              <b>{pathOf(rows, index)}</b>
            </p>
          </div>
        ),
      };
    const team = teams.find((x) => x.id === a);
    if (!team) return undefined;
    const lines = describeCell(
      row.marks[team.id] ?? EMPTY,
      team.name,
      row,
      ownerAbove(rows, index, team.id),
      mode,
    );
    return {
      label: lines.join(", "),
      content: (
        <div className={s.tip}>
          {lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      ),
    };
  };

  return (
    <div
      ref={area}
      role="treegrid"
      aria-label={corner}
      aria-rowcount={visible.length + 1}
      aria-colcount={teams.length + 1}
      className={s.root}
      style={
        {
          gridTemplateColumns: `${width}px repeat(${teams.length}, var(--structure-col, 126px))`,
          ...(maxHeight === undefined ? {} : { maxHeight }),
        } as CSSProperties
      }
      onScroll={scrolled}
    >
      <div role="row" className={s.row}>
        <div role="columnheader" className={cx(s.cell, s.corner)}>
          {corner}
          <span
            role="separator"
            aria-orientation="vertical"
            aria-label={`Resize the ${corner} column`}
            aria-valuenow={width}
            aria-valuemin={TREE_MIN}
            aria-valuemax={TREE_MAX}
            tabIndex={0}
            className={cx(s.resize, dragWidth !== undefined && s.resizing)}
            onPointerDown={startDrag}
            onKeyDown={keyResize}
            onDoubleClick={() => commitWidth(TREE_DEFAULT)}
          />
        </div>
        {teams.map((team, i) => (
          <div
            key={team.id}
            role="columnheader"
            tabIndex={0}
            className={cx(s.cell, s.head)}
            data-tip="structure"
            data-key={`h${SEP}${team.id}`}
          >
            <span className={s.badgeLine}>
              <TeamBadge
                name={team.name}
                size="sm"
                hint={false}
                {...(paints[i] ? { colour: paints[i].colour } : {})}
                {...(paints[i]?.override ? { override: paints[i].override } : {})}
              />
              {team.yours && <span className={s.you}>Your team</span>}
              {team.status === "unreadable" && (
                <span className={s.warn}>
                  <Glyph name="alert-triangle" size={12} />
                </span>
              )}
            </span>
            <span className={s.teamName}>
              <span className={s.ellipsis}>{team.name}</span>
            </span>
            {team.status === "notSetUp" && (
              <span className={s.sub}>
                <span className={s.dotted}>Not set up</span>
              </span>
            )}
            {team.status === "unreadable" && <span className={s.sub}>Couldn’t read</span>}
            {headerMenu && <span className={s.more}>{headerMenu(team)}</span>}
          </div>
        ))}
      </div>
      {visible.map((index, position) => {
        const row = rows[index];
        if (!row) return null;
        const open = !shut.has(row.key);
        const dates = formatRange(row.start, row.finish);
        const next = visible[position + 1];
        return (
          <div
            key={row.key}
            role="row"
            aria-level={row.depth + 1}
            aria-expanded={row.hasChildren ? open : undefined}
            className={cx(s.row, s.body)}
          >
            <div
              role="rowheader"
              className={cx(s.cell, s.tree, row.hasChildren && s.parent, row.past && s.past)}
              style={{ "--depth": row.depth } as CSSProperties}
              data-tip="structure"
              data-key={`r${SEP}${row.key}`}
            >
              <span className={s.fold}>
                {row.hasChildren && (
                  <button
                    type="button"
                    className={s.foldButton}
                    aria-label={`${open ? "Fold" : "Unfold"} ${row.name}`}
                    aria-expanded={open}
                    onClick={() => toggle(row.key)}
                  >
                    <Glyph name={open ? "chevron-down" : "chevron-right"} size={12} />
                  </button>
                )}
              </span>
              <span className={s.ellipsis}>{row.name}</span>
              {dates && <span className={s.dates}>{dates}</span>}
              {row.hint?.kind === "noTeam" && <Badge tone="hint">No team</Badge>}
              {row.hint?.kind === "shared" && (
                <Badge tone="hint">Shared by {row.hint.teams} teams</Badge>
              )}
            </div>
            {teams.map((team) => {
              if (team.status === "unreadable")
                return <div key={team.id} role="gridcell" className={cx(s.cell, s.unread)} />;
              const kinds = row.marks[team.id] ?? EMPTY;
              const nextRow = next === undefined ? undefined : rows[next];
              const end = !nextRow?.marks[team.id]?.includes("inherited");
              const lines = describeCell(
                kinds,
                team.name,
                row,
                ownerAbove(rows, index, team.id),
                mode,
              );
              return (
                <div
                  key={team.id}
                  role="gridcell"
                  className={s.cell}
                  data-tip="structure"
                  data-key={`c${SEP}${team.id}${SEP}${row.key}`}
                >
                  {kinds.length > 0 && (
                    <StructureMark kinds={kinds} label={lines.join(", ")} end={end} />
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      <HoverCardHost area={area} enabled={tooltips} render={render} />
    </div>
  );
}

function headerCard(team: TeamColumn) {
  const k = (label: string, value: string | undefined) =>
    value ? (
      <p key={label}>
        <span className={s.key}>{label}</span> {value}
      </p>
    ) : null;
  return {
    label: team.name,
    content: (
      <div className={s.tip}>
        <p>
          <b>{team.name}</b>
          {team.yours && " · your team"}
        </p>
        {team.status === "unreadable" ? (
          <p>
            Couldn’t read this team’s settings
            {team.reason ? `: ${team.reason}` : ""}. Refresh to try again.
          </p>
        ) : (
          <>
            {team.status === "notSetUp" && <p>{notSetUpText(team)}</p>}
            {k("Backlog iteration", team.backlogIteration)}
            {k(
              "Default iteration",
              team.defaultIteration ??
                (team.defaultMacro
                  ? "the current sprint (new items go to the current sprint)"
                  : undefined),
            )}
            {k("Default area", team.defaultArea)}
          </>
        )}
      </div>
    ),
  };
}
