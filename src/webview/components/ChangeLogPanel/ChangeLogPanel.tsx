import type { RefObject } from "react";
import type { ChangeGroup, ChangeLine } from "../../plannerProtocol.ts";
import { keptLine } from "../../../core/planner/undo.ts";
import { cx } from "../cx.ts";
import { Button } from "../Button/Button.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import s from "./ChangeLogPanel.module.css";

/** The group being written: its lines are ticked as each item is confirmed. */
export interface WritingGroup {
  title: string;
  lines: readonly { id: number; text: string }[];
  /** Items written so far. */
  done: number;
}

export interface ChangeLogPanelProps {
  /** The popover is open. */
  open: boolean;
  /** The Changes button it hangs from. */
  anchor: RefObject<HTMLElement | null>;
  /** "MVP R3 · 4 changes". */
  subtitle: string;
  /** Newest first. */
  groups: readonly ChangeGroup[];
  /** The plan is locked: Undo writes, so it waits for "Edit plan". */
  locked?: boolean;
  /** A write is running. */
  busy?: boolean;
  /** At the top of the list while a write runs. */
  writing?: WritingGroup;
  /** The page sends it as `undo` with the group id. */
  onUndo?: (group: string) => void;
  /** The link of a copy Undo left: the page sends it as `openItem`. */
  onOpen?: (id: number) => void;
  /** Close button, Escape, or a press outside. */
  onClose?: () => void;
}

const FOOTER =
  "Kept on this computer for 30 days. Undo writes the old values back, item by item, and skips what someone changed since: it never deletes work items. Undoing a sprint creation deletes unused sprints; used ones stay.";

/** "10:52" in the local time of the person. */
export function timeText(at: number): string {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/**
 * The parts of a line: a muted label and what follows it. A sprint write (040) is its own sentence, with no
 * label; a copy (041) is what was created, its title and its original, set to Removed once its group is undone;
 * any other is a field's old and new value.
 */
function lineParts(line: ChangeLine, undone: boolean): { label?: string; value: string } {
  if (line.sprint) return { value: line.new };
  if (line.created)
    return {
      label: `${line.field} ${line.created.type}`,
      value: `${line.new}, split from #${String(line.created.from)}${undone ? " · set to Removed" : ""}`,
    };
  return { label: line.field, value: `${line.old} → ${line.new}` };
}

/** "stays: it has children": the words of Undo's own line, without the id. */
function keptText(line: ChangeLine): string | undefined {
  const kept = line.created?.kept;
  return kept && keptLine(line.id, kept).slice(`#${String(line.id)} `.length);
}

/** The group's error lines, without those a kept copy's own line already says. */
function errorLines(group: ChangeGroup): string[] {
  const said = new Set(
    group.lines.flatMap((l) => (l.created?.kept ? [keptLine(l.id, l.created.kept)] : [])),
  );
  return (group.error?.split("\n") ?? []).filter((text) => text.trim() !== "" && !said.has(text));
}

function lineLabel(line: ChangeLine, undone: boolean) {
  const { label, value } = lineParts(line, undone);
  return (
    <>
      {label !== undefined && <span className={s.field}>{label}: </span>}
      {value}
    </>
  );
}

function undoLabel(group: ChangeGroup): string {
  return group.lines.some((line) => line.sprint)
    ? `Undo ${group.title}: unused sprints are deleted, used ones stay`
    : `Undo ${group.title}: write the old values back, checking that each item was not changed since`;
}

/** The popover under the Changes button: one group per action, newest first, with the time, the lines, Undo and what failed. */
export function ChangeLogPanel({
  open,
  anchor,
  subtitle,
  groups,
  locked,
  busy,
  writing,
  onUndo,
  onOpen,
  onClose,
}: ChangeLogPanelProps) {
  return (
    <PopoverPanel
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
      anchor={anchor}
      label="Changes written by the planner"
      align="end"
      className={s.panel}
      header={
        <div className={s.head}>
          <span className={s.title}>Changes</span>
          <span className={s.subtitle}>{subtitle}</span>
          <span className={s.close}>
            <Button variant="icon" compact icon="x" label="Close" onClick={onClose} />
          </span>
        </div>
      }
      footer={<div className={s.footer}>{FOOTER}</div>}
    >
      <div className={s.list}>
        {writing && (
          <section className={s.group} aria-label="Being written">
            <div className={s.row}>
              <span className={s.time}>now</span>
              <b className={s.name}>{writing.title}</b>
              <span className={s.tag}>
                {writing.done} of {writing.lines.length}
              </span>
            </div>
            {writing.lines.map((line, index) => (
              <div key={`${line.id}|${index}`} className={s.line}>
                <span
                  className={s.check}
                  role="img"
                  aria-label={index < writing.done ? "written" : "waiting"}
                >
                  {index < writing.done ? "✓" : "…"}
                </span>
                <span className={s.id}>#{line.id}</span>
                <span className={index < writing.done ? undefined : s.waiting}>{line.text}</span>
              </div>
            ))}
          </section>
        )}
        {groups.length === 0 && !writing && <p className={s.empty}>Nothing written yet.</p>}
        {groups.map((group) => (
          <section
            key={group.id}
            className={cx(s.group, group.state === "undone" && s.undone)}
            aria-label={group.title}
          >
            <div className={s.row}>
              <span className={s.time}>{timeText(group.at)}</span>
              <b className={s.name}>{group.title}</b>
              {group.state !== "undone" && (
                <span className={s.undo}>
                  <Button
                    variant="secondary"
                    compact
                    label={
                      locked ? `Undo ${group.title}: click "Edit plan" first` : undoLabel(group)
                    }
                    disabled={locked || busy}
                    onClick={() => onUndo?.(group.id)}
                  >
                    Undo
                  </Button>
                </span>
              )}
              {group.state === "undone" && <span className={s.tag}>undone</span>}
            </div>
            {group.state === "partly" && <span className={s.partial}>partly applied</span>}
            {group.lines.map((line, index) => (
              // Capacity and sprint lines all have id 0.
              <div key={`${line.id}|${index}`} className={s.line}>
                {line.id > 0 && <span className={s.id}>#{line.id}</span>}
                <span>
                  {lineLabel(line, group.state === "undone")}
                  {line.created?.kept && (
                    <span className={s.kept}>
                      {keptText(line)}{" "}
                      <Button variant="link" inline onClick={() => onOpen?.(line.id)}>
                        Open #{line.id}
                      </Button>
                    </span>
                  )}
                </span>
              </div>
            ))}
            {errorLines(group).map((text, index) => (
              <div key={`${index}|${text}`} className={s.error} role="alert">
                {text}
              </div>
            ))}
          </section>
        ))}
      </div>
    </PopoverPanel>
  );
}
