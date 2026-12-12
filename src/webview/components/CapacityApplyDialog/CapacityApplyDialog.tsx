import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { CapacityDiff } from "../../../core/planner/people/memberEdits.ts";
import type { ApplyPreview, ApplyResult } from "../../plannerProtocol.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { activityColor } from "../SharedCapacity/activityColor.ts";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { groupByPerson, rangeText, type PersonGroup } from "./applyGroups.ts";
import { Progress } from "../Progress/Progress.tsx";
import s from "./CapacityApplyDialog.module.css";

/** The names the dialog shows for the ids of the diffs (the host sends ids only). */
export interface CapacityApplyLabels {
  team: (teamId: string) => string;
  sprint: (teamId: string, sprintId: string) => string;
  /** "Dec 7 – 18": the dates of the sprint, when known. */
  dates?: (teamId: string, sprintId: string) => string | undefined;
  person: (personId: string) => string;
  /** The person's photo key, when known: their avatar shows the photo instead of the initials. */
  photo?: (personId: string) => string | undefined;
  /** The name of an activity ("" is "No activity"). */
  activity?: (key: string) => string;
  /** The activities in the planner's order, with their colour index (the groups of a person follow it). */
  activities?: readonly { key: string; label: string; colour?: number }[];
}

export type CapacityApplyState =
  | { kind: "reading"; done?: number; total?: number }
  | ({ kind: "preview" } & ApplyPreview)
  /** `lines`: the team sprints in write order, `done` the ones written so far. */
  | {
      kind: "writing";
      done: number;
      total: number;
      lines: { label: string; done: boolean; key?: string }[];
    }
  | ({ kind: "result" } & ApplyResult)
  /** A clean Apply: "All set", then the dialog closes by itself. */
  | { kind: "saved"; count: number }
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

const LEFT_OUT = {
  noDates: "no dates in Azure DevOps",
  projected: "this sprint doesn't exist in Azure DevOps yet",
  noSprint: "its capacity could not be read",
} as const;

const where = (l: CapacityApplyLabels, d: CapacityDiff) =>
  `${l.person(d.personId)} · ${l.team(d.teamId)} · ${l.sprint(d.teamId, d.sprintId)}`;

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

const hours = (n: number | undefined) =>
  n === undefined ? "not set" : String(Math.round(n * 100) / 100);

function PersonBlock({
  g,
  labels,
  open,
  onToggle,
}: {
  g: PersonGroup;
  labels: CapacityApplyLabels;
  open: boolean;
  onToggle: () => void;
}) {
  const bodyId = useId();
  return (
    <section className={s.person}>
      {/* The whole row folds the person; the chevron is its keyboard way. */}
      <div
        className={s.personHead}
        onClick={(e) => {
          if (!(e.target as Element).closest("button")) onToggle();
        }}
      >
        <Avatar
          name={g.name}
          {...(labels.photo?.(g.personId) ? { person: labels.photo(g.personId) } : {})}
          size="sm"
          card={false}
        />
        <b className={s.personName}>{g.name}</b>
        <span className={s.spacer} />
        {g.notes.length > 0 && (
          <span className={s.info} title={g.notes.join("\n")}>
            <Glyph name="info" size={14} />
          </span>
        )}
        <span className={s.muted}>
          {g.changes} {g.changes === 1 ? "change" : "changes"}
        </span>
        <Button
          variant="icon"
          icon={open ? "chevron-up" : "chevron-down"}
          label={`${open ? "Fold" : "Unfold"} ${g.name}`}
          folds={open ? "open" : "closed"}
          controls={bodyId}
          onClick={onToggle}
        />
      </div>
      {open && (
        <div id={bodyId} className={s.personBody}>
          {g.daysOff.length > 0 && (
            <div className={s.section}>
              <div className={s.sectionHead}>
                <span className={s.emoji} role="img" aria-label="Days off">
                  🏖️
                </span>
                <b>Days off</b>
              </div>
              {g.daysOff.map((l) => (
                <div key={`${l.sign}${l.text}`} className={s.offRow}>
                  <span className={l.sign === "+" ? s.plus : s.minus}>
                    {l.sign} {l.text}
                  </span>
                  <span className={`${s.muted} ${s.scope}`} title={l.scope}>
                    {l.scope}
                  </span>
                </div>
              ))}
            </div>
          )}
          {g.activities.map((a) => (
            <div key={a.key} className={s.section}>
              <div className={s.sectionHead}>
                <span
                  className={s.key}
                  style={{ background: a.key === "" ? "var(--fg-muted)" : activityColor(a.colour) }}
                />
                <b className={a.key === "" ? s.muted : ""}>{a.name}</b>
              </div>
              {a.teams.map((t) => {
                const team = labels.team(t.teamId);
                return (
                  <div key={t.teamId} className={s.team}>
                    <div className={s.teamRow}>
                      <TeamBadge name={team} size="sm" />
                      <span className={s.ellipsis} title={team}>
                        {team}
                      </span>
                    </div>
                    {t.sprints.map((sp) => {
                      const name = labels.sprint(sp.teamId, sp.sprintId);
                      const dates = labels.dates?.(sp.teamId, sp.sprintId);
                      return (
                        <div key={sp.sprintId} className={s.sprintRow}>
                          <span className={s.ellipsis} title={dates ? `${name} · ${dates}` : name}>
                            {name}
                          </span>
                          <span className={s.oldCell}>{hours(sp.old)}</span>
                          <span className={s.arrow}>→</span>
                          <span className={sp.now === undefined ? s.removed : s.newCell}>
                            {sp.now === undefined ? "removed" : hours(sp.now)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
          {g.notes.map((n) => (
            <span key={n} className={s.muted}>
              Heads-up: {n}
            </span>
          ))}
        </div>
      )}
    </section>
  );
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
  const people = groupByPerson(p.diffs, labels, targetNotes);
  // Only the first person starts open.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  return (
    <div className={s.scroll}>
      {people.map((g, i) => {
        const open = toggled[g.personId] ?? i === 0;
        return (
          <PersonBlock
            key={g.personId}
            g={g}
            labels={labels}
            open={open}
            onToggle={() => setToggled((cur) => ({ ...cur, [g.personId]: !open }))}
          />
        );
      })}
      {hasLeftOut && (
        <div className={s.leftOut}>
          <b>⚠ Left out, not saved</b>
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
              {labels.person(b.personId)}'s days off {rangeText(b.range)}: after{" "}
              {labels.team(b.teamId)}
              's last sprint
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** A clean Apply: the check, how many were saved, and Close counting down to closing by itself. */
function AllSet({ count, onClose }: { count: number; onClose: (() => void) | undefined }) {
  const [left, setLeft] = useState(3);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (left === 0) {
      close.current?.();
      return;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <div className={s.allSet} role="status">
      <span className={s.check}>
        <Glyph name="check" size={20} />
      </span>
      <span className={s.muted}>
        {count} {count === 1 ? "change" : "changes"} saved to Azure DevOps
      </span>
      <span className={s.allSetClose} data-confirm>
        <Button variant="primary" onClick={onClose}>
          Close ({Math.max(left, 1)})
        </Button>
      </span>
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
  let title = "Save members capacity?";
  let body: ReactNode = null;
  let actions: ReactNode = null;

  if (state.kind === "reading") {
    const { done, total } = state;
    title = "Save members capacity?";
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
          Save
        </Button>
      </>
    );
  } else if (state.kind === "preview") {
    const n = state.diffs.length;
    if (n === 0) {
      const hasLeftOut = state.leftOut.length > 0 || (state.daysOffBeyond?.length ?? 0) > 0;
      title = "Nothing to save";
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
            Checked against Azure DevOps just now. Hours per day; Azure DevOps subtracts the days
            off itself.
          </span>
          <Preview p={state} labels={labels} targetNotes={targetNotes ?? []} />
        </>
      );
      actions = (
        <>
          <span className={s.total}>
            <b>
              {n} {n === 1 ? "change" : "changes"}
            </b>
            <span className={s.muted}>Each checked against Azure DevOps just before saving</span>
          </span>
          <span className={s.spacer} />
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <span data-confirm>
            <Button variant="primary" onClick={onConfirm}>
              Save {n}
            </Button>
          </span>
        </>
      );
    }
  } else if (state.kind === "writing") {
    title = "Saving…";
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
  } else if (state.kind === "saved") {
    title = "All set";
    body = <AllSet count={state.count} onClose={onCancel} />;
    actions = null;
  } else if (state.kind === "result") {
    const total =
      state.written.length + state.conflicts.length + state.failed.length + state.forbidden.length;
    const left = state.conflicts.length + state.failed.length + state.forbidden.length;
    const sprints = groupBy(state.written).map(
      (g) => `${labels.team(g.teamId)} · ${labels.sprint(g.teamId, g.sprintId)}`,
    );
    title = `Saved ${state.written.length} of ${total}`;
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
            One group in Changes, marked partly applied; Undo there puts the old values back. Save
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
        <h2 id={titleId} className={`${s.title} ${state.kind === "saved" ? s.titleSaved : ""}`}>
          {title}
        </h2>
        {body}
        {actions && <div className={s.actions}>{actions}</div>}
      </div>
    </div>
  );
}
