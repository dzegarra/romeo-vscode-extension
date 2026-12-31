import { useEffect, useRef, useState } from "react";
import type { CalendarDifference } from "../../../core/calendar/compare.ts";
import { monthDay } from "../../../core/board/dateText.ts";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { Button } from "../Button/Button.tsx";
import { Hint } from "../Hint/Hint.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import { LOCKED_TEXT } from "../SharedCapacity/shared.ts";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { countText, daysText, isoSpanText } from "./dates.ts";
import { toAdd, type CalendarDaysOffData, type CalendarSprint } from "./types.ts";
import s from "./CalendarDaysOff.module.css";

const dayOf = (iso: string): Day => parseDay(iso) as Day;

export interface CalendarDaysOffProps {
  data: CalendarDaysOffData;
  sprints: readonly CalendarSprint[];
  /** The list is open; the button, a mark or the footer note opens it. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The plan is locked: Add… is disabled; Ignore and Restore write nothing and stay (051/FR-013). */
  locked?: boolean;
}

/** The calendar button of the user's own row, with the number of days to add, and the list it opens. */
export function CalendarDaysOff({
  data,
  sprints,
  open,
  onOpenChange,
  locked = false,
}: CalendarDaysOffProps) {
  const button = useRef<HTMLButtonElement>(null);
  const themed = useRef<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState(data.initialConfirm);
  const ranges = toAdd(data);
  const count = ranges.reduce((n, d) => n + d.days.length, 0);
  const label =
    count === 0
      ? "Possible days off in your calendar"
      : `${String(count)} possible ${count === 1 ? "day" : "days"} off in your calendar`;

  // Opened from outside, the row may be out of view.
  useEffect(() => {
    if (!open) return;
    themed.current = button.current?.closest<HTMLElement>('[class*="bu-theme-"]') ?? document.body;
    button.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open]);

  const onlyThere = data.differences.filter((d) => d.kind === "onlyInAzureDevOps");
  const ignored = [...data.ignored];
  const hasFooter = onlyThere.length > 0 || data.notRead !== undefined || ignored.length > 0;

  return (
    <>
      <Button
        ref={button}
        variant="ghost"
        compact
        icon="calendar"
        label={label}
        expanded={open}
        haspopup="dialog"
        onClick={() => {
          setConfirm(undefined);
          onOpenChange(!open);
        }}
      >
        {count > 0 ? count : null}
      </Button>
      <PopoverPanel
        open={open}
        onOpenChange={(next) => {
          if (!next) setConfirm(undefined);
          onOpenChange(next);
        }}
        anchor={button}
        container={themed}
        label="Possible days off"
        // Not on the first Ignore: a second Enter would hide that range.
        initialFocus={(panel) => panel}
        className={s.panel}
        header={
          <div className={s.head}>
            <div className={s.title}>Possible days off</div>
            {ranges.length > 0 && (
              <div className={s.sub}>In your calendar, not in Azure DevOps</div>
            )}
          </div>
        }
        footer={
          hasFooter && (
            <div className={s.foot}>
              {onlyThere.length > 0 && (
                <div className={s.quiet}>
                  <span>{`Only in Azure DevOps: ${onlyThere.map((d) => isoSpanText(d.start, d.end)).join(", ")}`}</span>
                </div>
              )}
              {data.notRead && (
                <div className={s.quiet}>
                  <span>{`Calendar not read since ${monthDay(dayOf(data.notRead.since))}`}</span>
                  <span className={s.fill} />
                  <Button variant="link" compact onClick={data.onRetry}>
                    Retry
                  </Button>
                  <Button variant="link" compact onClick={data.onConnectAgain}>
                    Connect again…
                  </Button>
                </div>
              )}
              {ignored.length > 0 && (
                <div className={s.quiet}>
                  <span>{`${String(ignored.length)} ignored: ${daysText(ignored.map(dayOf), true)}`}</span>
                  <span className={s.fill} />
                  <Button variant="link" compact onClick={() => data.onRestore(ignored)}>
                    Restore
                  </Button>
                </div>
              )}
            </div>
          )
        }
      >
        {ranges.length === 0 ? (
          <div className={s.rows}>
            {data.notRead?.tooOld
              ? "The last read is too old to compare."
              : "Azure DevOps has every day off in your calendar."}
          </div>
        ) : (
          <div className={s.rows}>
            {ranges.map((d) =>
              confirm === d.start ? (
                <Confirm
                  key={d.start}
                  difference={d}
                  sprints={sprints}
                  locked={locked}
                  onCancel={() => setConfirm(undefined)}
                  onConfirm={() => {
                    setConfirm(undefined);
                    data.onAdd(d);
                  }}
                />
              ) : (
                <div key={d.start} className={s.row}>
                  <b>{isoSpanText(d.start, d.end)}</b>
                  <span className={s.count}>{countText(d.days.length)}</span>
                  <span className={s.fill} />
                  <Button variant="ghost" compact onClick={() => data.onIgnore(d.days)}>
                    Ignore
                  </Button>
                  <AddButton locked={locked} onClick={() => setConfirm(d.start)} />
                </div>
              ),
            )}
          </div>
        )}
        {data.conflict && (
          <div className={s.conflict} role="alert">
            Your days off changed in Azure DevOps meanwhile. Nothing was written: check them and add
            again.
          </div>
        )}
      </PopoverPanel>
    </>
  );
}

/** Add…; locked, it is disabled and says why, as the other days-off edits do. */
function AddButton({ locked, onClick }: { locked: boolean; onClick: () => void }) {
  const button = (
    <Button variant="secondary" compact disabled={locked} onClick={onClick}>
      Add…
    </Button>
  );
  if (!locked) return button;
  // A disabled button takes no pointer: the tooltip is on a box around it.
  return (
    <Hint text={LOCKED_TEXT}>
      <span className={s.locked} tabIndex={0}>
        {button}
      </span>
    </Hint>
  );
}

/** In place of the range's row: each team sprint it writes to, with the days it gets. */
function Confirm({
  difference,
  sprints,
  locked,
  onCancel,
  onConfirm,
}: {
  difference: CalendarDifference;
  sprints: readonly CalendarSprint[];
  locked: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  // The button that opened it is gone: keep the focus inside the list.
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const range = isoSpanText(difference.start, difference.end);
  const days = difference.days.map(dayOf);
  return (
    <div ref={box} className={s.confirm} role="group" tabIndex={-1} aria-label={`Add ${range}`}>
      <span className={s.question}>{`Add ${range} as days off?`}</span>
      <div className={s.writes}>
        {difference.sprints.map(({ teamId, sprintId }) => {
          const sprint = sprints.find((x) => x.teamId === teamId && x.sprintId === sprintId);
          if (!sprint) return null;
          return (
            <div key={`${teamId}/${sprintId}`} className={s.write}>
              <TeamBadge name={sprint.team} size="sm" />
              <span>{sprint.name}</span>
              <span className={s.days}>
                {daysText(days.filter((d) => d >= sprint.start && d < sprint.end))}
              </span>
            </div>
          );
        })}
      </div>
      <div className={s.actions}>
        <Button variant="ghost" compact onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" compact disabled={locked} onClick={onConfirm}>
          {`Add ${countText(days.length)} off`}
        </Button>
      </div>
    </div>
  );
}
