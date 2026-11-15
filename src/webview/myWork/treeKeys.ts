// Keyboard of the sidebar tree (004/FR-014): one tab stop, ↑/↓, Home/End, → unfold or enter,
// ← fold or go to the parent, Enter opens, Space folds. Works on the DOM the components draw:
// every row is a `[role="treeitem"]`, the element that folds a row carries `data-toggle`, cards
// and task rows carry `data-id`.

const ROW = '[role="treeitem"]';

function rows(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(ROW)].filter(
    (el) => el.getClientRects().length > 0,
  );
}

/** Makes `target` the only row in the tab order, and focuses it. */
export function focusRow(root: HTMLElement, target: HTMLElement | undefined, focus = true): void {
  if (!target) return;
  for (const el of root.querySelectorAll<HTMLElement>(ROW)) el.tabIndex = el === target ? 0 : -1;
  if (focus) target.focus();
}

/** Gives the tree its tab stop: the focused row if still there, else the first row. */
export function ensureTabStop(root: HTMLElement): void {
  const all = rows(root);
  if (all.some((el) => el.tabIndex === 0)) return;
  focusRow(root, all[0], false);
}

const toggleOf = (row: HTMLElement) => row.querySelector<HTMLElement>("[data-toggle]");

export function onTreeKey(e: KeyboardEvent, root: HTMLElement, open: (id: number) => void): void {
  const current = (e.target as HTMLElement).closest<HTMLElement>(ROW);
  if (!current || !root.contains(current)) return;
  const all = rows(root);
  const i = all.indexOf(current);
  const expanded = current.getAttribute("aria-expanded");
  const go = (el: HTMLElement | undefined) => {
    e.preventDefault();
    focusRow(root, el);
  };
  switch (e.key) {
    case "ArrowDown":
      return go(all[i + 1]);
    case "ArrowUp":
      return go(all[i - 1]);
    case "Home":
      return go(all[0]);
    case "End":
      return go(all.at(-1));
    case "ArrowRight":
      e.preventDefault();
      if (expanded === "false") toggleOf(current)?.click();
      else if (expanded === "true")
        focusRow(root, current.querySelector<HTMLElement>(ROW) ?? undefined);
      return;
    case "ArrowLeft":
      e.preventDefault();
      if (expanded === "true") toggleOf(current)?.click();
      else focusRow(root, current.parentElement?.closest<HTMLElement>(ROW) ?? undefined);
      return;
    case " ":
      e.preventDefault();
      toggleOf(current)?.click();
      return;
    case "Enter": {
      const id = Number(current.dataset["id"]);
      if (id) {
        e.preventDefault();
        open(id);
      } else {
        e.preventDefault();
        toggleOf(current)?.click();
      }
      return;
    }
  }
}
