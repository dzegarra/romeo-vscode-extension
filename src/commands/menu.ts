import * as vscode from "vscode";
import type { BatchItem } from "../azdo/batch";
import type { DetailsError } from "../core/details/inputs";
import { idAndTitle } from "../core/actions/idAndTitle";
import {
  ACTION_CATALOG,
  entriesFor,
  titleOf,
  type CatalogAction,
  type CatalogEntry,
} from "../core/menu/catalog";
import {
  menuContext,
  parseMenuTarget,
  workItemsOf,
  type MenuFlags,
  type MenuTarget,
} from "../core/menu/target";
import type { PageMessage } from "../webview/protocol";

// The right-click menu's commands (017 FR-002, port of `registerContextMenuCommands` and
// `runEntry` of the old project's commands/contextMenu.ts): one handler per catalogue entry. A
// command that exists without the menu (create branch, the pull request flows, review) stays in
// its module and is called from here (`ELSEWHERE`), not copied. The entries of later stories are
// registered now and say they are not available yet; each carries the task that fills it in.

/** What a handler is given: the target it parsed and the context object the command received. */
export interface MenuRun {
  target: MenuTarget;
  argument: unknown;
}

export interface MenuDeps {
  /** The sidebar's own page messages (copy link, open a pull request): called, not copied. */
  page: (message: PageMessage) => Promise<void>;
  /** Opens or reveals the Details panel of the item. */
  openDetails: (id: number) => void;
  /** Opens the Sprint timeline and, when it can, brings the item into view. */
  openTimeline: (id: number) => void;
  /** Opens the work item's page in Azure DevOps. */
  openWeb: (id: number) => void;
  /** Type and title of an item, from data already held (no request: FR-015). */
  headOf: (id: number) => { type: string; title: string } | undefined;
  /** Title of a pull request, from the lists already held. */
  pullRequestTitle: (key: string) => string | undefined;
  write: WriteDeps;
}

type Handler = (deps: MenuDeps, run: MenuRun) => Promise<void> | void;

const COPIED_MS = 3000;

/** The entry of a later story: says so instead of failing; `task` is the one that builds it. */
const notYet = (task: string): Handler & { task: string } =>
  Object.assign<Handler, { task: string }>(
    async () => {
      await vscode.window.showInformationMessage("This action is not available yet.");
    },
    { task },
  );

const onWorkItem =
  (run: (deps: MenuDeps, id: number) => Promise<void> | void): Handler =>
  (deps, { target }) =>
    target.kind === "workItem" ? run(deps, target.id) : undefined;

const onPullRequest =
  (run: (deps: MenuDeps, key: string) => Promise<void> | void): Handler =>
  (deps, { target }) =>
    target.kind === "pullRequest" ? run(deps, target.key) : undefined;

/** Commands that live in their own module (they work from the palette too, or are 008/009's). */
const ELSEWHERE_ACTIONS = [
  "createBranch",
  "showCiFailure",
  "publishPullRequest",
  "completePullRequest",
  "autoCompletePullRequest",
  "cancelAutoComplete",
  "reviewPullRequest",
  "votePullRequest",
] as const satisfies readonly CatalogAction[];
type ElsewhereAction = (typeof ELSEWHERE_ACTIONS)[number];
const ELSEWHERE: ReadonlySet<CatalogAction> = new Set(ELSEWHERE_ACTIONS);

const copied = async (text: string, shown: string): Promise<void> => {
  await vscode.env.clipboard.writeText(text);
  vscode.window.setStatusBarMessage(shown, COPIED_MS);
};

/** The work item an entry stands for; a pull request with several asks which (undefined: none). */
async function pickWorkItemOf(deps: MenuDeps, target: MenuTarget): Promise<number | undefined> {
  const ids = workItemsOf(target);
  if (ids.length <= 1) return ids[0];
  const picked = await vscode.window.showQuickPick(
    ids.map((id) => ({ label: `#${id} ${deps.headOf(id)?.title.trim() ?? ""}`.trim(), id })),
    {
      title: `PR ${target.kind === "pullRequest" ? target.id : ""} is linked to several work items`,
      placeHolder: "Select a work item",
    },
  );
  return picked?.id;
}

const onPickedItem =
  (run: (deps: MenuDeps, id: number) => Promise<void> | void): Handler =>
  async (deps, { target }) => {
    const id = await pickWorkItemOf(deps, target);
    if (id !== undefined) await run(deps, id);
  };

const copyIdAndTitle: Handler = async (deps, { target }) => {
  let text: string | undefined;
  if (target.kind === "pullRequest") {
    const title = deps.pullRequestTitle(target.key);
    if (title !== undefined) text = idAndTitle("PR", target.id, title);
  } else if (target.kind === "workItem") {
    const head = deps.headOf(target.id);
    if (head) text = idAndTitle(head.type, target.id, head.title);
  } else return;
  if (text === undefined) {
    await vscode.window.showInformationMessage("The title is not known yet: nothing was copied.");
    return;
  }
  await copied(text, `Copied: ${text}`);
};

// TODO(T017, T021, T022, T026, T027, T028, T030, T031): the entries of the later stories.
const HANDLERS: Record<Exclude<CatalogAction, ElsewhereAction>, Handler> = {
  openInDetails: onWorkItem((deps, id) => deps.openDetails(id)),
  copyId: onWorkItem(async (_deps, id) => {
    await copied(String(id), `Copied #${id}`);
  }),
  copyLink: onWorkItem((deps, id) => deps.page({ type: "copyLink", id })),
  openPullRequest: onPullRequest((deps, key) => deps.page({ type: "openPullRequest", key })),
  copyPullRequestLink: onPullRequest((deps, key) =>
    deps.page({ type: "copyPullRequestLink", key }),
  ),
  openInTimeline: onWorkItem((deps, id) => deps.openTimeline(id)),
  openInAzure: onWorkItem((deps, id) => deps.openWeb(id)),
  openWorkItemInDetails: onPickedItem((deps, id) => deps.openDetails(id)),
  openWorkItemInTimeline: onPickedItem((deps, id) => deps.openTimeline(id)),
  openWorkItemInAzure: onPickedItem((deps, id) => deps.openWeb(id)),
  copyIdAndTitle,
  openRun: notYet("T031"),
  changeState: notYet("T017"),
  assignTo: notYet("T021"),
  addTask: notYet("T022"),
  createPullRequest: notYet("T030"),
  checkout: notYet("T030"),
  pullLatest: notYet("T030"),
  rebase: notYet("T030"),
  deleteBranch: notYet("T030"),
  linkToPullRequest: notYet("T026"),
  linkToWorkItem: notYet("T026"),
  linkBranchToTask: notYet("T027"),
  linkBranchToWorkItem: notYet("T027"),
  addPredecessor: notYet("T028"),
  addSuccessor: notYet("T028"),
};

/** Runs an entry for a target (the menu, and later the Details "All actions…" QuickPick). */
export async function runEntry(
  deps: MenuDeps,
  entry: CatalogEntry,
  target: MenuTarget,
): Promise<void> {
  if (ELSEWHERE.has(entry.action)) {
    // The command reads the context object, as when the menu runs it.
    await vscode.commands.executeCommand(entry.command, menuContext(target, {}));
    return;
  }
  const handler = HANDLERS[entry.action as keyof typeof HANDLERS];
  await handler(deps, { target, argument: menuContext(target, {}) });
}

interface ActionPick extends vscode.QuickPickItem {
  run?: () => Promise<void> | void;
}

/**
 * The Details panel's "All actions…" (017 FR-013, port of `showActionsQuickPick`): the entries the
 * right-click menu offers for the item, in its order, a separator between groups, then Reload.
 * `flags` are the ones the panel already holds: nothing is requested.
 */
export async function showActionsQuickPick(
  deps: MenuDeps,
  target: MenuTarget,
  flags: MenuFlags,
  reload: () => void,
): Promise<void> {
  const items: ActionPick[] = [];
  let group: string | undefined;
  for (const entry of entriesFor(target, flags)) {
    if (group !== undefined && group !== entry.group)
      items.push({ label: "", kind: vscode.QuickPickItemKind.Separator });
    group = entry.group;
    items.push({ label: titleOf(entry, flags), run: () => runEntry(deps, entry, target) });
  }
  if (items.length > 0) items.push({ label: "", kind: vscode.QuickPickItemKind.Separator });
  items.push({ label: "Reload", run: reload });
  const head = target.kind === "workItem" ? deps.headOf(target.id) : undefined;
  const title =
    target.kind === "workItem" && head
      ? idAndTitle(head.type, target.id, head.title)
      : target.kind === "workItem"
        ? `Work item ${String(target.id)}`
        : "Actions";
  const picked = await vscode.window.showQuickPick(items, { title, ignoreFocusOut: true });
  await picked?.run?.();
}

/** The commands of the catalogue that this module registers (the others have their module). */
export const MENU_COMMANDS: readonly CatalogEntry[] = ACTION_CATALOG.filter(
  (e) => !ELSEWHERE.has(e.action),
);

export function registerMenuCommands(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: MenuDeps,
): void {
  for (const entry of MENU_COMMANDS) {
    context.subscriptions.push(
      vscode.commands.registerCommand(entry.command, async (argument?: unknown) => {
        const target = parseMenuTarget(argument);
        if (!target) return;
        const handler = HANDLERS[entry.action as keyof typeof HANDLERS];
        await handler(deps, { target, argument });
      }),
    );
  }
}

// ---- The write helper of the edit entries (017 FR-014, FR-015) ---------------------------------

export type WriteResult = { ok: true; item: BatchItem } | { ok: false; error: DetailsError };

export interface WriteDeps {
  /** The one fresh read of an item (with its relations); undefined: it could not be read. */
  read: (id: number) => Promise<BatchItem | undefined>;
  /** The views that show the item take this answer (the sidebar's list, the Details panels). */
  applied: (item: BatchItem) => Promise<void> | void;
  info: (text: string) => void;
  error: (text: string) => void;
}

export interface ItemChange {
  /** The one write: it tests the `rev` of the item it is given (API-WI-16, API-WI-20). */
  write: (fresh: BatchItem) => Promise<WriteResult>;
  /** What changed, for the confirmation ("#24 changed"). */
  done: (before: BatchItem, after: BatchItem) => string;
}

export type WriteOutcome = "written" | "conflict" | "refused" | "unreadable" | "failed";

const TYPE_FIELD = "System.WorkItemType";

/** "<type> <id>" for a message; the type is the process's own name for it. */
export const labelOf = (id: number, item?: BatchItem): string => {
  const type = item?.fields[TYPE_FIELD];
  return `${typeof type === "string" && type !== "" ? type : "Work item"} ${id}`;
};

/**
 * One fresh read of the item, then one write that tests its revision. A refusal because the item
 * changed since (412) writes nothing, says so and reads the item again (US2 scenario 4); a success
 * says what changed and gives the answer to the views that show the item. Never throws.
 */
export async function writeItem(
  deps: WriteDeps,
  id: number,
  change: ItemChange,
): Promise<WriteOutcome> {
  let fresh: BatchItem | undefined;
  try {
    fresh = await deps.read(id);
  } catch (e) {
    deps.error(`${labelOf(id)} could not be read: nothing was written. ${messageOf(e)}`);
    return "unreadable";
  }
  if (!fresh) {
    deps.error(`${labelOf(id)} could not be read: nothing was written.`);
    return "unreadable";
  }
  let result: WriteResult;
  try {
    result = await change.write(fresh);
  } catch (e) {
    deps.error(`${labelOf(id, fresh)} was not changed: ${messageOf(e)}`);
    return "failed";
  }
  if (result.ok) {
    await deps.applied(result.item);
    deps.info(change.done(fresh, result.item));
    return "written";
  }
  if (result.error.kind === "conflict") {
    deps.error(
      `${labelOf(id, fresh)} changed in Azure DevOps since it was read: nothing was written. It has been read again; try once more.`,
    );
    try {
      const again = await deps.read(id);
      if (again) await deps.applied(again);
    } catch {
      // The next refresh reads it.
    }
    return "conflict";
  }
  deps.error(
    `${labelOf(id, fresh)} was not changed: ${result.error.kind === "refused" ? result.error.message : "refused"}`,
  );
  return "refused";
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
