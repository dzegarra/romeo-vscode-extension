import {
  sprintShort,
  sprintLine,
  type SprintChipStatus,
} from "../../../core/timeline/sprintShort.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./SprintChip.module.css";

export interface SprintChipProps {
  /** The iteration's name or path: "Sprint 12", "Project\\Team\\Sprint 12". */
  name: string;
  /** `YYYY-MM-DD`. */
  start?: string;
  finish?: string;
  status: SprintChipStatus;
}

/** The tooltip (two lines) and the accessible name (one line) of a sprint chip. */
export function sprintChipText(p: SprintChipProps): { title: string; label: string } {
  const line = sprintLine(p);
  return { title: `${p.name}\n${line}`, label: `${p.name}, ${line}` };
}

/** The sprint of a work item row: "S12". A label, not a control: no link, no tab stop. */
export function SprintChip(p: SprintChipProps) {
  const { title, label } = sprintChipText(p);
  return (
    <span className={cx(s.root, s[p.status])} role="img" aria-label={label} title={title}>
      <Glyph name="calendar" size={10} />
      <span>{sprintShort(p.name)}</span>
    </span>
  );
}
