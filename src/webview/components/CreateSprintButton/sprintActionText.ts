// The texts of the button on a projected sprint (040/FR-001). Pure.
import { listed } from "../../../core/planner/sprintDrafts.ts";

/** "Create Sprint 8…"; a sprint with no number to raise has no label to name. */
export const sprintActionText = (label: string): string =>
  label ? `Create ${label}…` : "Create the next sprint…";

/** The tooltip: "Create Sprint 8 (Jan 11 – 22) for Team A and Team B". */
export const sprintActionTitle = (label: string, range: string, teams: readonly string[]): string =>
  `Create ${label || "the next sprint"} (${range}) for ${listed(teams)}`;
