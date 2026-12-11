import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { CapacityDiff } from "../../../core/planner/people/memberEdits.ts";
import type { ApplyPreview, ApplyResult } from "../../plannerProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { Progress } from "../Progress/Progress.tsx";
import s from "./CapacityApplyDialog.module.css";

/** The names the dialog shows for the ids of the diffs (the host sends ids only). */
export interface CapacityApplyLabels {
  team: (teamId: string) => string;
  sprint: (teamId: string, sprintId: string) => string;
  /** "Dec 7 – 18": the dates of the sprint, when known. */
  dates?: (teamId: string, sprintId: string) => string | undefined;
  person: (personId: string) => string;
  /** The name of an activity ("" is "No activity"). */
  activity?: (key: string) => string;
}

export type CapacityApplyState =
  | { kind: "reading"; done?: number; total?: number }
  | ({ kind: "preview" } & ApplyPreview)
  /** `lines`: the team sprints in write order, `done` the ones written so far. */
  | { kind: "writing"; done: number; total: number; lines: { label: string; done: boolean }[] }
  | ({ kind: "result" } & ApplyResult)
  | { kind: "error"; message: string };

export interface CapacityApplyDialogProps {
  state: CapacityApplyState;
  labels: CapacityApplyLabels;
  /**
   * Non-blocking: days of a person in a team sprint over or under the daily target once the edits are applied
   * (FR-013). Listed as a note; Apply stays enabled.
   */
  targetNotes?: readonly TargetNote[];
  onConfirm?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  onOpenChanges?: () => void;
  /** A conflict of the result: Take (theirs) leaves Azure DevOps' values, Keep (mine) writes the typed ones on the next Apply. */
  onResolveConflict?: (diff: CapacityDiff, choice: ConflictChoice) => void;
}

export interface TargetNote {
  personId: string;
  teamId: string;
  sprintId: string;
  days: number;
  kind: "over" | "under";
}
export type ConflictChoice = "take" | "keep";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: string) =>
  `${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ""} ${Number(iso.slice(8, 10))}`;
const range = (r: { start: string; end: string }) =>
  r.start === r.end ? day(r.start) : `${day(r.start)} – ${day(r.end)}`;
const hours = (n: number | undefined) =>
  n === undefined ? "none" : String(Math.round(n * 100) / 100);

const LEFT_OUT = {
  noDates: "no dates in Azure DevOps",
  projected: "projected, not created in Azure DevOps yet",
  noSprint: "its capacity could not be read",
} as const;

interface Line {
  key: string;
  node: ReactNode;
}

const where = (l: CapacityApplyLabels, d: CapacityDiff) =>
  `${l.person(d.personId)} · ${l.team(d.teamId)} · ${l.sprint(d.teamId, d.sprintId)}`;

/** "Juan · Team A · Sprint 1: Development 3 → 3.5", one per changed activity; days off added (+) and removed (−). */
function diffLines(d: CapacityDiff, labels: CapacityApplyLabels): Line[] {
  const out: Line[] = [];
  const head = where(labels, d);
  const keys = [...new Set([...Object.keys(d.old.activities), ...Object.keys(d.new.activities)])];
  for (const k of keys) {
    const was = d.old.activities[k];
    const now = d.new.activities[k];
    if (was === now) continue;
    out.push({
      key: `a:${k}`,
      node: (
        <>
          <span className={s.head}>{head}:</span>
          <span>{k === "" ? "No activity" : (labels.activity?.(k) ?? k)}</span>
          <span className={s.oldCell}>{hours(was)}</span>
          <span className={s.newCell}>
            → {hours(now)}
            {was === undefined && <span className={s.hint}> (proposed)</span>}
          </span>
        </>
      ),
    });
  }
  const text = (r: { start: string; end: string }) => `${r.start}/${r.end}`;
  const before = new Set(d.old.daysOff.map(text));
  const after = new Set(d.new.daysOff.map(text));
  const added = d.new.daysOff.filter((r) => !before.has(text(r)));
  const removed = d.old.daysOff.filter((r) => !after.has(text(r)));
  for (const [sign, label, list] of [
    ["+", "day off added", added],
    ["−", "day off removed", removed],
  ] as const) {
    if (list.length === 0) continue;
    out.push({
      key: `d:${sign}`,
      node: (
        <>
          <span className={s.head}>{head}:</span>
          <span className={s.span}>
            {label} {list.map(range).join(", ")}
          </span>
        </>
      ),
    });
  }
  return out;
}

/** The diffs by team sprint, in the order given. */
function groupBy(diffs: readonly CapacityDiff[]) {
  const groups = new Map<string, { teamId: string; sprintId: string; diffs: CapacityDiff[] }>();
  for (const d of diffs) {
    const id = `${d.teamId}\u0000${d.sprintId}`;
    const g = groups.get(id) ?? { teamId: d.teamId, sprintId: d.sprintId, diffs: [] };
    g.diffs.push(d);
    groups.set(id, g);
  }
  return [...groups.values()];
}

function Preview({
  p,
  labels,
  targetNotes = [],
}: {
  p: ApplyPreview;
  labels: CapacityApplyLabels;
  targetNotes?: readonly TargetNote[];
}) {
  const forbidden = [
    ...new Set(p.leftOut.filter((d) => d.leftOut === "forbidden").map((d) => d.teamId)),
  ];
  const others = groupBy(p.leftOut.filter((d) => d.leftOut !== "forbidden"));
  const beyond = p.daysOffBeyond ?? [];
  const hasLeftOut = forbidden.length + others.length + beyond.length > 0;
  return (
    <div className={s.scroll}>
      <div className={s.edits}>
        {p.diffs.flatMap((d) =>
          diffLines(d, labels).map((l) => (
            <span key={`${where(labels, d)}/${l.key}`} className={s.line}>
              {l.node}
            </span>
          )),
        )}
      </div>
      {targetNotes.length > 0 && (
        <div className={s.targetNote} role="note">
          <b>Not blocking: days off target</b>
          {targetNotes.map((n) => (
            <span key={`${n.teamId}/${n.sprintId}/${n.personId}/${n.kind}`}>
              {labels.person(n.personId)} · {labels.team(n.teamId)} ·{" "}
              {labels.sprint(n.teamId, n.sprintId)}: {n.days} {n.days === 1 ? "day" : "days"}{" "}
              {n.kind} target
            </span>
          ))}
        </div>
      )}
      {hasLeftOut && (
        <div className={s.leftOut}>
          <b>⚠ Left out, not written</b>
          {others.map((g) => (
            <span key={`${g.teamId}/${g.sprintId}`}>
              {labels.team(g.teamId)} · {labels.sprint(g.teamId, g.sprintId)}:{" "}
              {LEFT_OUT[g.diffs[0]?.leftOut as keyof typeof LEFT_OUT] ?? "left out"}
            </span>
          ))}
          {forbidden.map((t) => (
            <span key={t}>{labels.team(t)}: you can't change its capacity (no permission)</span>
          ))}
          {beyond.map((b, i) => (
            <span key={i}>
              {labels.person(b.personId)}'s days off {range(b.range)}: after {labels.team(b.teamId)}
              's last sprint
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The confirmation of Apply members capacity (045 FR-011): what changes per team sprint and person, what is
 * left out and why, then the progress and the result. Nothing is written before Apply. Props in, callbacks out.
 */
export function CapacityApplyDialog({
  state,
  labels,
  targetNotes,
  onConfirm,
  onCancel,
  onRetry,
  onOpenChanges,
  onResolveConflict,
}: CapacityApplyDialogProps) {
  const [chosen, setChosen] = useState<Record<string, ConflictChoice>>({});
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const kind = state.kind;
  useEffect(() => {
    // Apply has the focus once the preview is there; else the dialog itself takes it (Escape works).
    const target = ref.current?.querySelector<HTMLElement>("[data-confirm] button");
    (target ?? ref.current)?.focus();
  }, [kind]);

  const close = (variant: "primary" | "secondary" = "secondary") => (
    <Button variant={variant} onClick={onCancel}>
      Close
    </Button>
  );
  let title = "Apply members capacity?";
  let body: ReactNode = null;
  let actions: ReactNode = null;

  if (state.kind === "reading") {
    const { done, total } = state;
    title = "Apply members capacity?";
    body = (
      <>
        <span className={s.muted}>
          {total === undefined
            ? "Reading the team sprint capacities from Azure DevOps…"
            : `Reading ${total} team sprint capacities from Azure DevOps…${done === undefined ? "" : ` ${done} of ${total}`}`}
        </span>
        {total !== undefined && done !== undefined && (
          <Progress done={done} inProgress={0} total={total} label={`Read ${done} of ${total}`} />
        )}
        <div className={s.scroll}>
          {[67, 85, 70, 40].map((w) => (
            <div key={w} className={s.skeleton} style={{ width: `${w}%` }} />
          ))}
        </div>
      </>
    );
    actions = (
      <>
        <span className={s.spacer} />
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled>
          Apply
        </Button>
      </>
    );
  } else if (state.kind === "preview") {
    const n = state.diffs.length;
    if (n === 0) {
      const hasLeftOut = state.leftOut.length > 0 || (state.daysOffBeyond?.length ?? 0) > 0;
      title = "Nothing to apply";
      body = (
        <>
          <span className={s.muted}>
            {state.upToDate > 0
              ? `Azure DevOps already has these values (${state.upToDate} ${state.upToDate === 1 ? "capacity" : "capacities"}).`
              : "There is nothing to change."}
          </span>
          {hasLeftOut && <Preview p={state} labels={labels} />}
        </>
      );
      actions = (
        <>
          <span className={s.spacer} />
          {close("primary")}
        </>
      );
    } else {
      body = (
        <>
          <span className={s.muted}>
            Read just now. Hours per day; Azure DevOps takes days off out itself.
          </span>
          <Preview p={state} labels={labels} targetNotes={targetNotes ?? []} />
        </>
      );
      actions = (
        <>
          <b>
            Writes {n} {n === 1 ? "capacity" : "capacities"}
          </b>
          <span className={s.muted}>each read again just before</span>
          <span className={s.spacer} />
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <span data-confirm>
            <Button variant="primary" onClick={onConfirm}>
              Apply {n}
            </Button>
          </span>
        </>
      );
    }
  } else if (state.kind === "writing") {
    title = "Applying…";
    body = (
      <>
        <span className={s.muted}>
          Writing {Math.min(state.done + 1, state.total)} of {state.total}
        </span>
        <Progress
          done={state.done}
          inProgress={0}
          total={state.total}
          label={`Written ${state.done} of ${state.total}`}
        />
        <div className={`${s.scroll} ${s.tight}`}>
          {state.lines.map((l) => (
            <span key={l.label} className={`${s.row} ${l.done ? "" : s.wait}`}>
              <span className={`${s.mark} ${l.done ? s.ok : ""}`}>{l.done ? "✓" : "…"}</span>
              {l.label}
            </span>
          ))}
        </div>
      </>
    );
    actions = (
      <>
        <span className={s.muted}>The writes go on if you close this; Changes shows them.</span>
        <span className={s.spacer} />
        {close()}
      </>
    );
  } else if (state.kind === "result") {
    const total =
      state.written.length + state.conflicts.length + state.failed.length + state.forbidden.length;
    const left = state.conflicts.length + state.failed.length + state.forbidden.length;
    const sprints = groupBy(state.written).map(
      (g) => `${labels.team(g.teamId)} · ${labels.sprint(g.teamId, g.sprintId)}`,
    );
    title = `Applied ${state.written.length} of ${total}`;
    body = (
      <>
        <div className={`${s.scroll} ${s.tight}`}>
          {state.written.length > 0 && (
            <span className={s.row}>
              <span className={`${s.mark} ${s.ok}`}>✓</span>
              {state.written.length} written: {sprints.join("; ")}
            </span>
          )}
          {state.conflicts.map((d) => {
            const key = where(labels, d);
            const pick = chosen[key];
            const choose = (choice: ConflictChoice) => {
              setChosen((cur) => ({ ...cur, [key]: choice }));
              onResolveConflict?.(d, choice);
            };
            return (
              <span key={`c:${key}`} className={`${s.row} ${s.warn}`}>
                <span className={s.mark}>!</span>
                <span className={s.conflict}>
                  <span>{key}: skipped, changed in Azure DevOps since the preview</span>
                  <span className={s.choices}>
                    <Button
                      variant={pick === "take" ? "primary" : "secondary"}
                      onClick={() => choose("take")}
                    >
                      Take (theirs)
                    </Button>
                    <Button
                      variant={pick === "keep" ? "primary" : "secondary"}
                      onClick={() => choose("keep")}
                    >
                      Keep (mine)
                    </Button>
                  </span>
                </span>
              </span>
            );
          })}
          {state.forbidden.map((d) => (
            <span key={`p:${where(labels, d)}`} className={`${s.row} ${s.error}`} role="alert">
              <span className={s.mark}>×</span>
              <span>
                {where(labels, d)}: not written, no permission to edit {labels.team(d.teamId)}'s
                capacity
              </span>
            </span>
          ))}
          {state.failed.map((f) => (
            <span key={`f:${where(labels, f.diff)}`} className={`${s.row} ${s.error}`} role="alert">
              <span className={s.mark}>×</span>
              <span>
                {where(labels, f.diff)}: not written, {f.message}
              </span>
            </span>
          ))}
        </div>
        {left > 0 && (
          <span className={s.muted}>
            One group in Changes, marked partly applied; Undo there puts the old values back. Apply
            again to retry the {left} left; a conflict uses what you chose.
          </span>
        )}
      </>
    );
    actions = (
      <>
        <span className={s.spacer} />
        <Button variant="secondary" onClick={onOpenChanges}>
          Open Changes
        </Button>
        {close("primary")}
      </>
    );
  } else {
    title = "Couldn't read the capacities";
    body = (
      <span className={s.error} role="alert">
        {state.message}
      </span>
    );
    actions = (
      <>
        <span className={s.spacer} />
        {close()}
        <Button variant="primary" icon="refresh" onClick={onRetry}>
          Retry
        </Button>
      </>
    );
  }

  return (
    <div className={s.overlay} onClick={onCancel}>
      <div
        ref={ref}
        className={s.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel?.();
        }}
      >
        <h2 id={titleId} className={s.title}>
          {title}
        </h2>
        {body}
        <div className={s.actions}>{actions}</div>
      </div>
    </div>
  );
}
