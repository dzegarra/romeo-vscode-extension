import type { Category } from "../../webview/components/types.ts";

export type SectionCategory = Extract<Category, "InProgress" | "Proposed" | "Resolved" | "Unknown">;

/** Labels name the category, never a state of the process (004/FR-016). */
export const SECTION_LABELS: Record<SectionCategory, string> = {
  InProgress: "In progress",
  Proposed: "Not started",
  Resolved: "Resolved",
  Unknown: "State not in the process",
};

/** The order of the sections inside a sprint; the ClosedRow comes after them. */
export const SECTION_ORDER: SectionCategory[] = ["InProgress", "Proposed", "Resolved", "Unknown"];
