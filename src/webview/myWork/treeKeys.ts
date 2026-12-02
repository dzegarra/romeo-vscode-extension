// Keyboard of the sidebar tree (004/FR-014): one tab stop, ↑/↓, Home/End, → unfold or enter,
// ← fold or go to the parent, Enter opens, Space folds. Works on the DOM the components draw:
// every row is a `[role="treeitem"]`, the element that folds a row carries `data-toggle`, cards
// and task rows carry `data-id`. A work item card has no aria-expanded: → there focuses its ID
// badge (`[data-hover-trigger] button`, tabIndex -1, so the card stays the tab stop) and the hover
// card opens on that keyboard focus; on the badge, ← or Escape give the focus back to the card
// (the hover card closes on blur) and → does nothing.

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

const BADGE = "[data-hover-trigger] button";
const toggleOf = (row: HTMLElement) => row.querySelector<HTMLElement>("[data-toggle]");

export function onTreeKey(e: KeyboardEvent, root: HTMLElement, open: (id: number) => void): void {
  const current = (e.target as HTMLElement).closest<HTMLElement>(ROW);
  if (!current || !root.contains(current)) return;
  const all = rows(root);
  const i = all.indexOf(current);
  const expanded = current.getAttribute("aria-expanded");
  const onBadge = (e.target as HTMLElement).closest(BADGE) !== null;
  const go = (el: HTMLElement | undefined) => {
    e.preventDefault();
    focusRow(root, el);
  };
  if (onBadge) {
    // A card with several badges (a PR's linked items and its "+N"): → and ← walk them in order.
    const badges = [...current.querySelectorAll<HTMLElement>(BADGE)];
    const at = badges.indexOf((e.target as HTMLElement).closest<HTMLElement>(BADGE)!);
    if (e.key === "Escape") return go(current);
    if (e.key === "ArrowLeft") {
      if (at > 0) {
        e.preventDefault();
        return badges[at - 1]?.focus();
      }
      return go(current);
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      return badges[at + 1]?.focus();
    }
    // The "+N" list: ↓ moves into its rows (they are buttons; Tab does not reach the portal).
    if (e.key === "ArrowDown" && (e.target as HTMLElement).closest("[data-hover-trigger=more]")) {
      const first = document.querySelector<HTMLElement>("[data-more-row]");
      if (first) {
        e.preventDefault();
        return first.focus();
      }
    }
  }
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
      if (expanded === null) current.querySelector<HTMLElement>(BADGE)?.focus();
      else if (expanded === "false") toggleOf(current)?.click();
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
