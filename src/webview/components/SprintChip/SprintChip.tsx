import {
  sprintShort,
  sprintLine,
  type SprintChipStatus,
} from "../../../core/timeline/sprintShort.ts";
import { Badge } from "../Badge/Badge.tsx";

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
    <Badge
      ghost
      tone={p.status === "current" ? "info" : "neutral"}
      icon="calendar"
      role="img"
      aria-label={label}
      title={title}
    >
      <span>{sprintShort(p.name)}</span>
    </Badge>
  );
}
