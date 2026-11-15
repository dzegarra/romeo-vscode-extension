// VS Code's own right-click menu in the webview (004 T014, FR-014): an element carries
// `data-vscode-context`; VS Code merges the attributes of the clicked element and its ancestors
// (the nearest wins), the `webview/context` menus of package.json read the keys in their `when`
// clauses, and the command receives the same object. Every key is always written, so a task row
// inside a card never inherits what the card says. `preventDefaultContextMenuItems` takes Cut,
// Copy and Paste out of our menus.

export interface MenuContext {
  adoKind: "none" | "workItem";
  adoId: number;
  preventDefaultContextMenuItems: true;
}

export const NO_TARGET: MenuContext = {
  adoKind: "none",
  adoId: 0,
  preventDefaultContextMenuItems: true,
};

export const workItemTarget = (id: number): MenuContext => ({
  adoKind: "workItem",
  adoId: id,
  preventDefaultContextMenuItems: true,
});

/**
 * Gives every drawn work item row (`[data-id]`) its menu context. Set on the DOM, not as a prop:
 * the components stay free of VS Code; React leaves attributes it does not own alone.
 */
export function markMenuTargets(root: ParentNode): void {
  for (const el of root.querySelectorAll<HTMLElement>("[data-id]")) {
    const id = Number(el.dataset["id"]);
    if (id) el.dataset["vscodeContext"] = JSON.stringify(workItemTarget(id));
  }
}

/** The work item id of a context a menu command received, or undefined when it is not one. */
export function menuTargetId(arg: unknown): number | undefined {
  if (typeof arg !== "object" || arg === null) return undefined;
  const o = arg as Record<string, unknown>;
  const id = o["adoId"];
  return o["adoKind"] === "workItem" && typeof id === "number" && Number.isInteger(id) && id > 0
    ? id
    : undefined;
}
