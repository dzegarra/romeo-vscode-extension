import { useMemo, useState } from "react";
import { dayOfDate, weekdayOf, workingDaysBetween, type Day } from "../../../core/planner/dates.ts";
import {
  checkSprints,
  dialogTitle,
  listed,
  sprintHeading,
  sprintSummary,
  weekdayName,
  type SprintCheck,
  type SprintDraft,
} from "../../../core/planner/sprintDrafts.ts";
import { samePath } from "../../../core/sprints/paths.ts";
import type { SprintDialogData, SprintEntry } from "../../plannerProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { Modal } from "../Modal/Modal.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { DateField } from "../TextField/DateField.tsx";
import { TextField } from "../TextField/TextField.tsx";
import s from "./SprintDialog.module.css";

export interface SprintDialogProps {
  data: SprintDialogData;
  /** The release iteration; a new iteration under another parent says where it goes. */
  releasePath?: string;
  /** With `data.forMove`: what the move is about, "Export orders: CSV". */
  moving?: string;
  /** What the host refused; the dialog stays open. */
  error?: string | undefined;
  /** The drafts shown, as typed. The dialog stays open: the host closes it. */
  onCreate: (drafts: SprintEntry[]) => void;
  onCancel: () => void;
}

/** What is typed for a sprint; a date is absent while its field is empty. */
interface Entry {
  start?: Day;
  end?: Day;
  names: string[];
}

const EMPTY_NAME = "Type a name.";

const toDate = (day: Day): Date => {
  const utc = new Date(day * 86_400_000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
};

/** "Release 1\Team A": the path without the project. */
const shownPath = (path: string): string => path.slice(path.indexOf("\\") + 1);

const lastSegment = (path: string): string => path.slice(path.lastIndexOf("\\") + 1);

/** The dialog of the sprints to create (040/FR-001 to FR-009): dates and a name per iteration, one Create. */
export function SprintDialog({
  data,
  releasePath,
  moving,
  error,
  onCreate,
  onCancel,
}: SprintDialogProps) {
  const { context } = data;
  const [count, setCount] = useState(data.count);
  const [entries, setEntries] = useState<Entry[]>(() =>
    data.drafts.map((d) => ({
      ...(d.start === undefined ? {} : { start: d.start }),
      ...(d.end === undefined ? {} : { end: d.end }),
      names: d.iterations.map((i) => i.name),
    })),
  );
  /** Names whose field was left, by "sprint|iteration". */
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const shown: SprintDraft[] = useMemo(
    () =>
      data.drafts.slice(0, count).map((draft, index) => {
        const { start, end, names } = entries[index] as Entry;
        return {
          ...(start === undefined ? {} : { start }),
          ...(end === undefined ? {} : { end }),
          iterations: draft.iterations.map((i, k) => ({ ...i, name: names[k] ?? "" })),
        };
      }),
    [data.drafts, count, entries],
  );
  const checks = useMemo(() => checkSprints(shown, context), [shown, context]);

  const setDate = (index: number, field: "start" | "end", date: Date | null): void =>
    setEntries((all) =>
      all.map((entry, i) => {
        if (i !== index) return entry;
        const next = { ...entry };
        if (date) next[field] = dayOfDate(date);
        else delete next[field];
        return next;
      }),
    );
  const setName = (index: number, at: number, name: string): void =>
    setEntries((all) =>
      all.map((entry, i) =>
        i === index ? { ...entry, names: entry.names.map((n, k) => (k === at ? name : n)) } : entry,
      ),
    );

  const blocks = checks.flatMap((c, index) => c.blocks.map((block) => ({ ...block, index })));
  // Nothing but names still to be typed: the footer asks for them instead of counting mistakes.
  const waiting =
    blocks.length > 0 &&
    blocks.every((b) => b.text === EMPTY_NAME && !left.has(`${b.index}|${String(b.iteration)}`));
  const footer = waiting
    ? blocks.length === 1
      ? "Type a name to create it"
      : "Type the names to create them"
    : sprintSummary(shown, context);

  const [initialFocus] = useState(() =>
    data.drafts.slice(0, data.count).some((d) => d.iterations.some((i) => !i.name))
      ? "[data-empty]"
      : "[data-testid=create-sprints]",
  );

  const teams = [...new Set(shown.flatMap((d) => d.iterations.flatMap((i) => i.teams)))];
  const who = teams.length > 3 ? `${String(teams.length)} teams` : listed(teams);
  const needed = context.labels.slice(0, data.min);
  const neededText = needed.every(Boolean)
    ? listed(needed)
    : `${needed.length === 1 ? "a sprint" : `${String(needed.length)} sprints`} not created yet`;
  const description = data.forMove
    ? `${moving ? `“${moving}”` : "The move"} needs ${neededText}. The move goes on after you create ${
        needed.length === 1 ? "it" : "them"
      }.`
    : `For ${who}${teams.length > 1 ? ", with the same dates" : ""}.`;

  return (
    <Modal
      title={dialogTitle(context.labels.slice(0, count))}
      description={description}
      onClose={onCancel}
      initialFocus={initialFocus}
      footer={
        <>
          <p
            className={cx(s.summary, (error || (blocks.length > 0 && !waiting)) && s.bad)}
            role={error ? "alert" : "status"}
          >
            {error ?? footer}
          </p>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            testId="create-sprints"
            disabled={blocks.length > 0}
            onClick={() => onCreate(shown)}
          >
            Create
          </Button>
        </>
      }
    >
      <div className={s.list}>
        {shown.map((draft, index) => (
          <Sprint
            key={index}
            draft={draft}
            check={checks[index] as SprintCheck}
            heading={sprintHeading(context, index, count)}
            context={context}
            initial={data.drafts[index] as SprintDraft}
            {...(releasePath === undefined ? {} : { releasePath })}
            wasLeft={(at) => left.has(`${index}|${String(at)}`)}
            onLeave={(at) => setLeft((set) => new Set([...set, `${index}|${String(at)}`]))}
            onDate={(field, date) => setDate(index, field, date)}
            onName={(at, name) => setName(index, at, name)}
            {...(index === count - 1 && count > data.min
              ? { onLeaveOut: () => setCount(count - 1) }
              : {})}
          />
        ))}
        {count < data.drafts.length && (
          <div>
            <Button variant="ghost" compact icon="plus" onClick={() => setCount(count + 1)}>
              Next sprint
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

interface SprintProps {
  draft: SprintDraft;
  /** The draft as the host sent it: what the empty name's hint tells apart. */
  initial: SprintDraft;
  check: SprintCheck;
  heading: string;
  context: SprintDialogData["context"];
  releasePath?: string;
  wasLeft: (iteration: number) => boolean;
  onLeave: (iteration: number) => void;
  onDate: (field: "start" | "end", date: Date | null) => void;
  onName: (iteration: number, name: string) => void;
  onLeaveOut?: () => void;
}

/** One sprint: its heading and working days, its two dates, its warnings, and its iterations. */
function Sprint({
  draft,
  initial,
  check,
  heading,
  context,
  releasePath,
  wasLeft,
  onLeave,
  onDate,
  onName,
  onLeaveOut,
}: SprintProps) {
  const { start, end } = draft;
  const days =
    start === undefined || end === undefined
      ? undefined
      : workingDaysBetween(start, end, context.workingDays);
  const date = (field: "start" | "end") => {
    const day = draft[field];
    const usual = context.usual[field];
    const block = check.blocks.find((b) => b.field === field);
    return (
      <div
        className={cx(
          day !== undefined && usual !== undefined && weekdayOf(day) !== usual && s.warn,
        )}
      >
        <DateField
          label={field === "start" ? "Start" : "End"}
          value={day === undefined ? null : toDate(day)}
          onValueChange={(value) => onDate(field, value)}
          {...(day === undefined ? {} : { hint: weekdayName(day) })}
          {...(block ? { error: block.text } : {})}
        />
      </div>
    );
  };
  return (
    <div className={s.sprint} role="group" aria-label={heading}>
      <div className={s.who}>
        <div className={s.head}>
          <b className={s.name}>{heading}</b>
          {onLeaveOut && (
            <Button
              variant="icon"
              compact
              icon="x"
              label={`Leave out ${heading}`}
              onClick={onLeaveOut}
            />
          )}
        </div>
        <span className={s.days}>
          {days === undefined
            ? ""
            : days === 0
              ? "No working days"
              : `${String(days)} working ${days === 1 ? "day" : "days"}`}
        </span>
      </div>
      {date("start")}
      {date("end")}
      {check.warnings.length > 0 && (
        <>
          <span />
          <ul className={cx(s.warnings, s.wide)}>
            {check.warnings.map((w) => (
              <li key={w.text}>
                <Glyph name="alert-triangle" size={12} />
                <span>{w.text}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {draft.iterations.map((iteration, at) => {
        const block = check.blocks.find((b) => b.field === "name" && b.iteration === at);
        const unfinished = block?.text === EMPTY_NAME && !wasLeft(at);
        const suggested = initial.iterations[at]?.name;
        const notes = [
          ...(releasePath !== undefined && samePath(iteration.parent, releasePath)
            ? []
            : [`In ${shownPath(iteration.parent)}`]),
          ...(check.exists[at]
            ? ["Already in the project with these dates. It is only added to the teams."]
            : []),
        ];
        const hint = unfinished
          ? suggested
            ? EMPTY_NAME
            : `Type a name: “${lastSegment(iteration.after)}” has no number to raise.`
          : notes.join(". ");
        return (
          <div key={at} className={s.iteration}>
            <div className={s.teams}>
              {iteration.teams.map((team) => (
                <TeamBadge key={team} name={team} />
              ))}
            </div>
            <div className={s.wide}>
              <TextField
                label={`Name of the iteration for ${iteration.teams.join(", ")}`}
                hideLabel
                keepField
                value={iteration.name}
                onChange={(event) => onName(at, event.target.value)}
                onBlur={() => onLeave(at)}
                {...(iteration.name.trim() ? {} : { "data-empty": true })}
                {...(hint ? { hint } : {})}
                {...(block && !unfinished ? { error: block.text } : {})}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
