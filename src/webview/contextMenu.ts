import { branchKey } from "../core/branches/key";
import {
  blankMenuContext,
  menuContext,
  menuStateKey,
  MENU_LEVELS,
  type MenuFlags,
  type MenuLevel,
} from "../core/menu/target";
import { linkMenuContext } from "../core/planner/linkEdits";
import { assignMenuContext } from "../core/planner/people/assignMenu";
import { releaseMenuContext } from "../core/planner/releaseMenu";
import type { MenuFlagsMap } from "./menuFlagsMessage";

// VS Code's own right-click menu in the webview (004 T014, 017 FR-001): an element carries
// `data-vscode-context`; VS Code merges the attributes of the clicked element and its ancestors
// (the nearest wins), the `webview/context` menus of package.json read the keys in their `when`
// clauses, and the command receives the same object. The model (keys, targets, parsing) is
// `src/core/menu/target.ts`; this file only writes it on the drawn elements. Every key is always
// written, so a task row inside a card never inherits what the card says.
// `preventDefaultContextMenuItems` takes Cut, Copy and Paste out of our menus.

/** For a container that is no target: every key blank, so nothing of an ancestor leaks. */
export const NO_TARGET: Record<string, unknown> = blankMenuContext();

/**
 * Gives every drawn target its menu context, read from the data attributes its component writes:
 * a work item (`data-id`, optional `data-level` and `data-type-name`), a pull request card
 * (`data-pr-key`, `data-pr` the id, optional `data-pr-items` the ids of its work items, and the
 * `data-pr-*` state of the card) and a branch (`data-branch`, `data-repo-id`, optional
 * `data-work-item`). `flags` is the host's `menuFlags` message: what is known of each target
 * (`kind:id`). Set on the DOM, not as a prop: the components stay free of VS Code; React leaves
 * attributes it does not own alone.
 */
export function markMenuTargets(root: ParentNode, flags: MenuFlagsMap = {}): void {
  // Writes only a value that differs: an identical refresh leaves the DOM untouched (004/FR-021).
  const set = (el: HTMLElement, value: Record<string, unknown>) => {
    const text = JSON.stringify(value);
    if (el.dataset["vscodeContext"] !== text) el.dataset["vscodeContext"] = text;
  };
  for (const el of root.querySelectorAll<HTMLElement>("[data-id]")) {
    const id = Number(el.dataset["id"]);
    if (!id) continue;
    const known = flags[menuStateKey("workItem", id)] ?? {};
    // The level the host knows (its flags), else the one the component wrote.
    const level: MenuLevel =
      MENU_LEVELS.find((l) => l === (known.level ?? el.dataset["level"])) ?? "other";
    set(
      el,
      menuContext({ kind: "workItem", id, level, typeName: el.dataset["typeName"] ?? "" }, known),
    );
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-pr-key]")) {
    const key = el.dataset["prKey"] ?? "";
    const id = Number(el.dataset["pr"]);
    if (!key || !id) continue;
    // What the card says of itself (008 FR-004, 009), then what the host knows of the pull request.
    const card: MenuFlags = {
      ...(el.dataset["prOpen"] === "1" ? { prOpen: true } : {}),
      ...(el.dataset["prDraft"] === "1" ? { prDraft: true } : {}),
      ...(el.dataset["prMine"] === "1" ? { prMine: true } : {}),
      ...(el.dataset["prReady"] === "1" ? { prReady: true } : {}),
      ...(el.dataset["prAuto"] === "1" ? { prAuto: true } : {}),
      ...(el.dataset["prCiFailed"] === "1" ? { prCiFailed: true } : {}),
      ...(el.dataset["prReview"] === "1" ? { prReview: true } : {}),
    };
    const workItems = (el.dataset["prItems"] ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);
    set(
      el,
      menuContext(
        { kind: "pullRequest", key, id, workItems },
        { ...card, ...flags[menuStateKey("pullRequest", key)] },
      ),
    );
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-branch]")) {
    const name = el.dataset["branch"] ?? "";
    const repoId = el.dataset["repoId"] ?? "";
    if (!name || !repoId) continue;
    const workItem = Number(el.dataset["workItem"]);
    set(
      el,
      menuContext(
        {
          kind: "branch",
          repoId,
          name,
          ...(Number.isInteger(workItem) && workItem > 0 ? { workItem } : {}),
        },
        flags[menuStateKey("branch", branchKey(repoId, name))] ?? {},
      ),
    );
  }
}

/**
 * Gives every drawn link of the planner (arrow, chevron, Related line, tag) its menu context (034): read from the
 * `data-link-*` attributes the ArrowLayer writes (line, a, b, from, to), with `planEditing` (the plan is unlocked)
 * for the `when` of the entries. A roll-up writes none, so it gets none.
 */
export function markLinkTargets(root: ParentNode, planEditing: boolean): void {
  for (const el of root.querySelectorAll<HTMLElement>("[data-link-line]")) {
    const line = el.dataset["linkLine"];
    const [a, b, from, to] = ["linkA", "linkB", "linkFrom", "linkTo"].map((k) =>
      Number(el.dataset[k]),
    );
    if ((line !== "dependency" && line !== "related") || !a || !b || !from || !to) continue;
    const text = JSON.stringify(linkMenuContext({ line, a, b, drawn: [from, to] }, planEditing));
    if (el.dataset["vscodeContext"] !== text) el.dataset["vscodeContext"] = text;
  }
}

/**
 * Gives every card of the planner its menu context for Assign to… (035/FR-015): `plannerCard`, the ids it acts on (the
 * picked cards when the card is one of several picked, else itself), `planEditing` (unlocked) and `pbiMode` (PBI
 * estimates). The command checks the same keys again.
 */
export function markPlannerCards(
  root: ParentNode,
  state: { planEditing: boolean; pbiMode: boolean; picked: ReadonlySet<number> },
): void {
  for (const el of root.querySelectorAll<HTMLElement>("[data-card-id]")) {
    const id = Number(el.dataset["cardId"]);
    if (!id) continue;
    const ids = state.picked.size > 1 && state.picked.has(id) ? [...state.picked] : [id];
    const text = JSON.stringify(
      assignMenuContext(ids, { planEditing: state.planEditing, pbiMode: state.pbiMode }),
    );
    if (el.dataset["vscodeContext"] !== text) el.dataset["vscodeContext"] = text;
  }
}

/**
 * Gives every Feature and Epic card of the Release planner its menu context for Move to and Split into another
 * release (041/FR-001), from the `data-plan-*` attributes the card writes. The command checks the same keys again.
 */
export function markReleaseCards(root: ParentNode, planEditing: boolean): void {
  for (const el of root.querySelectorAll<HTMLElement>("[data-plan-level]")) {
    const id = Number(el.dataset["id"]);
    const level = el.dataset["planLevel"];
    if (!id || (level !== "card" && level !== "group")) continue;
    const finished = el.dataset["planFinished"] === "true";
    const text = JSON.stringify(releaseMenuContext({ id, level, finished }, planEditing));
    if (el.dataset["vscodeContext"] !== text) el.dataset["vscodeContext"] = text;
  }
}
