import { useEffect, useRef, useState } from "react";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { TextField } from "../TextField/TextField.tsx";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import type { TypeInfo } from "../types.ts";
import { Spinner } from "../Spinner/Spinner.tsx";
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
  const row = useRef<HTMLLIElement>(null);
  const editing = text !== undefined;

  useEffect(() => {
    if (editing && typing === undefined) row.current?.querySelector("input")?.focus();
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
        <Button compact onClick={() => onAdd?.(refused.title)}>
          Try again
        </Button>
        <span className={s.err} role="alert">
          Azure DevOps refused: “{refused.message}”
        </span>
      </li>
    );
  }
  if (text !== undefined) {
    const cancel = () => {
      setText(undefined);
      requestAnimationFrame(() => row.current?.querySelector("button")?.focus());
    };
    return (
      <li ref={row} className={cx(s.row, s.addRow)}>
        {taskType ? <TypeMarker type={taskType} size="sm" /> : null}
        <span className={s.field}>
          <TextField
            label="Title of the new task"
            hideLabel
            compact
            className="min-w-0 flex-1"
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
        </span>
        <span className={s.meta}>Enter</span>
      </li>
    );
  }
  return (
    <li ref={row} className={cx(s.row, s.addRow)}>
      <Button variant="ghost" compact icon="plus" onClick={() => setText("")}>
        Add task
      </Button>
    </li>
  );
}
