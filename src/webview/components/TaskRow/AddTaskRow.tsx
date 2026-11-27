import { useEffect, useRef, useState } from "react";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import type { TypeInfo } from "../types.ts";
import { Spinner } from "./DetailsTaskRow.tsx";
import s from "./DetailsTaskRow.module.css";

export interface AddTaskRowProps {
  /** The task type that will be created (its marker shows while typing). */
  taskType?: TypeInfo;
  /** The title being added: the row shows it, muted, with "adding…". */
  adding?: string;
  /** The last add was refused: the row offers Try again. */
  refused?: { title: string; message: string };
  /** A trimmed, non-empty title. */
  onAdd?: (title: string) => void;
  /** Starts in the typing state, with this text (stories). */
  typing?: string;
}

/** The last row of the details panel's tasks: "+ Add task", then an input (Enter adds, Esc cancels). */
export function AddTaskRow({ taskType, adding, refused, onAdd, typing }: AddTaskRowProps) {
  const [text, setText] = useState<string | undefined>(typing);
  const input = useRef<HTMLInputElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const editing = text !== undefined;

  useEffect(() => {
    if (editing && typing === undefined) input.current?.focus();
  }, [editing, typing]);

  if (adding !== undefined) {
    return (
      <li className={cx(s.row, s.addRow)} aria-busy="true">
        <Spinner size={14} />
        <span className={s.muted}>{adding}</span>
        <span className={s.meta}>adding…</span>
      </li>
    );
  }
  if (refused) {
    return (
      <li className={cx(s.row, s.addRow, s.tall)}>
        <span className={s.muted}>{refused.title}</span>
        <button type="button" className={s.retry} onClick={() => onAdd?.(refused.title)}>
          Try again
        </button>
        <span className={s.err} role="alert">
          Azure DevOps refused: “{refused.message}”
        </span>
      </li>
    );
  }
  if (text !== undefined) {
    const cancel = () => {
      setText(undefined);
      requestAnimationFrame(() => start.current?.focus());
    };
    return (
      <li className={cx(s.row, s.addRow)}>
        {taskType ? <TypeMarker type={taskType} size="sm" /> : null}
        <label className={s.field}>
          <span className={s.sr}>Title of the new task</span>
          <input
            ref={input}
            className={s.input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              if (text.trim() === "") setText(undefined);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                cancel();
              } else if (e.key === "Enter") {
                e.preventDefault();
                const title = text.trim();
                if (title !== "") {
                  setText(undefined);
                  onAdd?.(title);
                }
              }
            }}
          />
        </label>
        <span className={s.meta}>Enter</span>
      </li>
    );
  }
  return (
    <li className={cx(s.row, s.addRow)}>
      <button type="button" ref={start} className={s.add} onClick={() => setText("")}>
        <Glyph name="plus" size={14} />
        Add task
      </button>
    </li>
  );
}
