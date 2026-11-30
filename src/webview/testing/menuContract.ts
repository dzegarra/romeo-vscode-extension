import { menuContext, type MenuFlags, type MenuTarget } from "../../core/menu/target.ts";

// One work item as the three views (sidebar, Details, Sprint timeline) must draw it for the same
// host flags (017 SC-001): the same `data-vscode-context`. Shared by their browser tests.

export const SHARED_FLAGS: MenuFlags = {
  sameProject: true,
  canAddTask: true,
  hasStateList: true,
  onTimeline: true,
  level: "requirement",
};

export const sharedTarget = (id: number, typeName: string): MenuTarget => ({
  kind: "workItem",
  id,
  level: "requirement",
  typeName,
});

/** What every view writes on the element of the item `id` of this type, given `SHARED_FLAGS`. */
export const sharedContext = (id: number, typeName: string): Record<string, unknown> =>
  menuContext(sharedTarget(id, typeName), SHARED_FLAGS);

export const contextOf = (el: Element | null | undefined): Record<string, unknown> =>
  JSON.parse(el?.getAttribute("data-vscode-context") ?? "null") as Record<string, unknown>;

/** Opens the browser's context menu on the element: the page must post nothing (SC-004). */
export function contextMenuOn(el: Element): void {
  el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
}
