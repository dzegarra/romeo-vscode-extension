// Props shared by several components. Everything comes from the view model (004/FR-013):
// names, colours and icons of types and states are the process's (002/FR-006).

export type Category = "Proposed" | "InProgress" | "Resolved" | "Completed" | "Removed" | "Unknown";

export interface TypeInfo {
  name: string;
  /** The process colour, `#rrggbb`. */
  color: string;
  /** The process icon id (`icon_book`…); an unknown id draws a filled circle. */
  icon: string;
}

export interface StateInfo {
  name: string;
  category: Category;
  /** The process colour, `#rrggbb`; none for a state no longer in the process. */
  color?: string;
}

/** "You", a display name, or undefined for unassigned. */
export type Assignee = string | undefined;

export interface CrumbItem {
  id: number;
  type: TypeInfo;
  title?: string;
}

export interface Predecessor {
  id: number;
  title: string;
  state: StateInfo;
}

export const isClosed = (s: StateInfo): boolean =>
  s.category === "Completed" || s.category === "Removed";
export const isUnknown = (s: StateInfo): boolean => s.category === "Unknown" || !s.color;
