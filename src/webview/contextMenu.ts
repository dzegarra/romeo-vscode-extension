// VS Code's own right-click menu in the webview (004 T014, FR-014): an element carries
// `data-vscode-context`; VS Code merges the attributes of the clicked element and its ancestors
// (the nearest wins), the `webview/context` menus of package.json read the keys in their `when`
// clauses, and the command receives the same object. Every key is always written, so a task row
// inside a card never inherits what the card says. `preventDefaultContextMenuItems` takes Cut,
// Copy and Paste out of our menus.

export interface MenuContext {
  adoKind: "none" | "workItem" | "pullRequest";
  adoId: number;
  /** A pull request's `<repoId>/<id>`; empty otherwise. */
  adoKey: string;
  /** A pull request's state, for the `when` of its menu (008 FR-004); false elsewhere. */
  adoPrOpen: boolean;
  adoPrDraft: boolean;
  adoPrMine: boolean;
  /** Nothing blocks completing it now. */
  adoPrReady: boolean;
  /** Auto-complete is set. */
  adoPrAuto: boolean;
  adoPrCiFailed: boolean;
  /** Someone else's open pull request that I review: the menu offers Review and Vote (009). */
  adoPrReview: boolean;
  preventDefaultContextMenuItems: true;
}

/** What a pull request card says about itself (`data-pr-*` on the card). */
export interface PullRequestFlags {
  open: boolean;
  draft: boolean;
  mine: boolean;
  ready: boolean;
  auto: boolean;
  ciFailed: boolean;
  review: boolean;
}

export const NO_TARGET: MenuContext = {
  adoKind: "none",
  adoId: 0,
  adoKey: "",
  adoPrOpen: false,
  adoPrDraft: false,
  adoPrMine: false,
  adoPrReady: false,
  adoPrAuto: false,
  adoPrCiFailed: false,
  adoPrReview: false,
  preventDefaultContextMenuItems: true,
};

export const workItemTarget = (id: number): MenuContext => ({
  ...NO_TARGET,
  adoKind: "workItem",
  adoId: id,
});

export const pullRequestTarget = (
  key: string,
  id: number,
  f?: Partial<PullRequestFlags>,
): MenuContext => ({
  ...NO_TARGET,
  adoKind: "pullRequest",
  adoId: id,
  adoKey: key,
  adoPrOpen: f?.open === true,
  adoPrDraft: f?.draft === true,
  adoPrMine: f?.mine === true,
  adoPrReady: f?.ready === true,
  adoPrAuto: f?.auto === true,
  adoPrCiFailed: f?.ciFailed === true,
  adoPrReview: f?.review === true,
});

/**
 * Gives every drawn work item row (`[data-id]`) and pull request card (`[data-pr-key]`) its menu
 * context. Set on the DOM, not as a prop: the components stay free of VS Code; React leaves
 * attributes it does not own alone.
 */
export function markMenuTargets(root: ParentNode): void {
  // Writes only a value that differs: an identical refresh leaves the DOM untouched (004/FR-021).
  const set = (el: HTMLElement, value: string) => {
    if (el.dataset["vscodeContext"] !== value) el.dataset["vscodeContext"] = value;
  };
  for (const el of root.querySelectorAll<HTMLElement>("[data-id]")) {
    const id = Number(el.dataset["id"]);
    if (id) set(el, JSON.stringify(workItemTarget(id)));
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-pr-key]")) {
    const key = el.dataset["prKey"] ?? "";
    const id = Number(el.dataset["pr"]);
    const on = (name: string) => el.dataset[name] === "1";
    if (key && id)
      set(
        el,
        JSON.stringify(
          pullRequestTarget(key, id, {
            open: on("prOpen"),
            draft: on("prDraft"),
            mine: on("prMine"),
            ready: on("prReady"),
            auto: on("prAuto"),
            ciFailed: on("prCiFailed"),
            review: on("prReview"),
          }),
        ),
      );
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

/** The pull request key of a context a menu command received, or undefined when it is not one. */
export function menuTargetKey(arg: unknown): string | undefined {
  if (typeof arg !== "object" || arg === null) return undefined;
  const o = arg as Record<string, unknown>;
  const key = o["adoKey"];
  return o["adoKind"] === "pullRequest" &&
    typeof key === "string" &&
    /^[^/\s]{1,100}\/[1-9][0-9]{0,9}$/.test(key)
    ? key
    : undefined;
}
