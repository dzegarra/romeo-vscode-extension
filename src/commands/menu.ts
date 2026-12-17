import * as vscode from "vscode";
import type { BatchItem } from "../azdo/batch";
import type { ChildFields } from "../azdo/endpoints/wit";
import type { DetailsError } from "../core/details/inputs";
import type { StateInfo } from "../core/process/model";
import { stateChoices } from "../core/actions/stateChoices";
import {
  ancestorChain,
  assignTitle,
  buildAssignRows,
  countAssignees,
  countingText,
  descendantsOf,
  samePerson,
  type AssignAncestor,
  type AssigneeCount,
  type AssignRow,
  type AssignTeam,
  type LinkEdge,
  type WorkFacts,
  type WorkHead,
} from "../core/actions/assignChoices";
import { headOf as headOfFresh } from "../azdo/assignReads";
import { idAndTitle } from "../core/actions/idAndTitle";
import {
  backlogChoices,
  linkWorkItemRows,
  parseTypedId,
  pullRequestChoices,
  taskChoices,
  toWorkItemChoice,
  type LinkWorkItemRow,
  type ListedItem,
  type PullRequestChoice,
  type WorkItemChoice,
} from "../core/actions/linkChoices";
import { branchLinkUrl, pullRequestLinkUrl } from "../core/branches/linkUrl";
import { parseRelations } from "../core/links/parseRelations";
import {
  dependencyCheck,
  dependencyTarget,
  DEPENDENCY_REL,
  type DependencyKind,
} from "../core/actions/dependencyLink";
import {
  ACTION_CATALOG,
  menuSectionsFor,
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
  /** The visible states of a type, in process order, from the process held (none: not known). */
  statesOf: (type: string) => readonly StateInfo[] | undefined;
  /** The task level's types of the team that shows the item's type (none: no task level). */
  taskTypesFor: (type: string) => readonly string[];
  /** The signed-in user's `uniqueName`, the assignee of a new task. */
  me: () => string | undefined;
  /** The state write (API-WI-16): tests the revision of the item it is given. */
  writeState: (fresh: BatchItem, to: string) => Promise<WriteResult>;
  /** The child write (API-WI-18) under `parent`, in its sprint and area. */
  createChild: (parent: BatchItem, type: string, fields: ChildFields) => Promise<WriteResult>;
  /** A task was created: the sidebar's parent and list follow at once. */
  taskAdded: (parent: BatchItem, child: BatchItem) => void;
  assign: AssignDeps;
  link: LinkDeps;
  /** The dependency write (API-WI-22): adds `rel` to `otherUrl` on the item, testing its revision. */
  addDependency: (fresh: BatchItem, rel: string, otherUrl: string) => Promise<WriteResult>;
  branch: BranchMenuDeps;
  /** The page of the run to open for a pull request, from the runs already held (none: no run). */
  lastRunUrl: (key: string) => string | undefined;
  /** Fill field value… (029): `fillWorkItem` of src/commands/fill.ts; absent until it is wired. */
  fill?: (id: number) => Promise<void> | void;
  /** After Change state wrote (029 US2): the item before and the one the write returned; not awaited. */
  afterMove?: (before: BatchItem, after: BatchItem) => Promise<void> | void;
}

/** The branch entries (FR-011): 013's flows and the sync flows, called, not copied. */
export interface BranchMenuDeps {
  /** Check out (013's flow, which asks about uncommitted changes). */
  checkOut: (branch: { repoId: string; name: string }) => Promise<void>;
  /** Open in worktree (026): opens the branch's worktree, making it first when there is none. */
  openWorktree: (branch: { repoId: string; name: string }) => Promise<void>;
  /** Remove worktree (026): asks first, names the uncommitted changes, keeps the branch. */
  removeWorktree: (branch: { repoId: string; name: string }) => Promise<void>;
  /** The pull request flow of a branch of a repository. */
  createPullRequest: (branch: { repoId: string; name: string }) => Promise<void>;
  /** The delete flow narrowed to that one branch (it confirms and keeps a branch that moved). */
  deleteBranch: (branch: { repoId: string; name: string }) => Promise<void>;
  /** Pull latest changes (US4's sync flow). */
  pull: (branch: string) => Promise<void>;
  /** Rebase over the default branch of the repository (US4's sync flow). */
  rebase: (branch: { repoId: string; name: string }) => Promise<void>;
}

/** What the link entries read and write (FR-009, FR-015): lists already held, one read for a typed PR. */
export interface LinkDeps {
  /** The signed-in user's open pull requests and the ones they review (lists already held). */
  pullRequests: () => { mine: PullRequestChoice[]; reviews: PullRequestChoice[] };
  /** Repository and project of a pull request typed by its number (one read). */
  pullRequestRef: (id: number) => Promise<{ repoId: string; projectId: string }>;
  /** The open project's id, for the links of held pull requests and branches. */
  projectId: () => string | undefined;
  /** The work items of the user's list and their tasks, from the list already held. */
  listed: () => ListedItem[];
  /** The tasks near a pull request's work items (two or three batch reads). */
  tasksNear: (ids: readonly number[]) => Promise<WorkItemChoice[]>;
  /** The branches linked to a listed item, by repository. */
  branchesOf: (id: number) => { repoId: string; name: string }[];
  /** The source branch of a pull request held by the sidebar. */
  pullRequestBranch: (key: string) => { repoId: string; name: string } | undefined;
  /** The branch is in the remote (one exact read). */
  branchExists: (repoId: string, name: string) => Promise<boolean>;
  /** The ArtifactLink write (API-DEV-4): `linked: false` when the item already has it. */
  addLink: (fresh: BatchItem, url: string, name: string) => Promise<{ linked: boolean }>;
  /** `romeo-azdo.branches.alsoLinkToParent`: a branch linked to a task is linked to its parent too. */
  alsoLinkToParent: () => boolean;
  /** A link was written: the sidebar reads the pull request and branch facts again. */
  changed: () => void;
}

/** What Assign to… reads and writes (FR-007, FR-015). */
export interface AssignDeps {
  /** Heads (title, type, parent, assignee) of work items: one batch read. */
  heads: (ids: readonly number[]) => Promise<WorkHead[]>;
  /** The type is on a portfolio level of the team's backlog, i.e. above the requirement level. */
  isAboveRequirement: (type: string) => boolean;
  /** The work under `root`: one tree query, then the assignee and state of what it found. */
  descendants: (root: number) => Promise<{ edges: LinkEdge[]; facts: Map<number, WorkFacts> }>;
  /** The followed teams with their members (cached with the team metadata). */
  teams: () => Promise<AssignTeam[]>;
  /** The round photo icon of a person (by photo key), once their photo is known; none without one. */
  icon: (photoKey: string) => Promise<vscode.Uri | undefined>;
  /** The assignee write (API-WI-20, API-WI-21): tests the revision of the item it is given. */
  write: (fresh: BatchItem, to: string | undefined) => Promise<WriteResult>;
}

type Handler = (deps: MenuDeps, run: MenuRun) => Promise<void> | void;

const COPIED_MS = 3000;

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
  "restartPullRequestMerge",
  "retargetPullRequest",
  "reviewPullRequest",
  "votePullRequest",
  "hideBranchStatus", // 024: src/commands/ci.ts
  "fixRule", // 025: src/commands/rules.ts
  "snoozeAlert", // 054: src/commands/snooze.ts
  "snoozeWarning",
  "unsnoozeAlerts",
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

const stateOf = (item: BatchItem): string => {
  const state = item.fields["System.State"];
  return typeof state === "string" ? state : "";
};

interface StatePick extends vscode.QuickPickItem {
  name?: string;
  current?: boolean;
}

/**
 * Change state… (FR-006, port of `changeState`): the QuickPick opens busy while the item is read
 * (one fresh read), lists the states of its type with the current one marked, stays busy while the
 * write runs; no states known: says so (empty). Nothing is written for the current state or when
 * the QuickPick is closed.
 */
const changeState: Handler = async (deps, { target }) => {
  if (target.kind !== "workItem") return;
  const { id } = target;
  const head = deps.headOf(id);
  const qp = vscode.window.createQuickPick<StatePick>();
  qp.title = head ? idAndTitle(head.type, id, head.title) : `Work item ${String(id)}`;
  qp.placeholder = "Change state";
  qp.busy = true;
  qp.ignoreFocusOut = true;
  const answer = new Promise<StatePick | undefined>((resolve) => {
    qp.onDidAccept(() => resolve(qp.selectedItems[0]));
    qp.onDidHide(() => resolve(undefined));
  });
  qp.show();
  let to = "";
  let moved: { before: BatchItem; after: BatchItem } | undefined;
  try {
    const outcome = await writeItem(deps.write, id, {
      write: async (fresh) => {
        const type = fresh.fields["System.WorkItemType"];
        const states = deps.statesOf(typeof type === "string" ? type : target.typeName) ?? [];
        qp.busy = false;
        if (states.length === 0) {
          qp.items = [{ label: "No states are known for this type", alwaysShow: true }];
          await answer;
          return undefined;
        }
        qp.placeholder = `Change state (now ${stateOf(fresh)})`;
        qp.items = stateChoices(states, stateOf(fresh)).map((c) => ({
          label: c.name,
          description: c.description,
          name: c.name,
          current: c.current,
        }));
        const picked = await answer;
        if (!picked?.name || picked.current) return undefined;
        to = picked.name;
        qp.busy = true;
        qp.enabled = false;
        const result = await deps.writeState(fresh, picked.name);
        if (result.ok) moved = { before: fresh, after: result.item };
        return result;
      },
      done: (_before, after) => `${String(after.id)} moved to ${stateOf(after) || to}.`,
    });
    // The move is done: the fill box (029 US2) follows it, and nothing waits for it.
    if (outcome === "written" && moved) void deps.afterMove?.(moved.before, moved.after);
  } finally {
    qp.dispose();
  }
};

/**
 * Add task… (FR-008, port of `addTask`): the task type of the task level (a pick with several), the
 * title, then one create in the item's sprint and area, assigned to me.
 */
const addTask: Handler = async (deps, { target }) => {
  if (target.kind !== "workItem") return;
  const { id } = target;
  const types = deps.taskTypesFor(target.typeName);
  if (types.length === 0) {
    await vscode.window.showInformationMessage("The team has no task type to add.");
    return;
  }
  const me = deps.me();
  if (!me) {
    await vscode.window.showInformationMessage("Sign in to add a task.");
    return;
  }
  const head = deps.headOf(id);
  const under = head ? `${head.type} ${String(id)}` : `#${String(id)}`;
  const type =
    types.length === 1
      ? types[0]
      : (
          await vscode.window.showQuickPick(
            types.map((label) => ({ label })),
            { title: `Add a task under ${under}`, placeHolder: "Which kind of task?" },
          )
        )?.label;
  if (type === undefined) return;
  const title = (
    await vscode.window.showInputBox({
      title: `Add a task under ${head ? idAndTitle(head.type, id, head.title) : under}`,
      prompt: `${type} title`,
      ignoreFocusOut: true,
      validateInput: (value) => (value.trim() ? undefined : "Title is required"),
    })
  )?.trim();
  if (!title) return;
  const text = (item: BatchItem, field: string): string => {
    const v = item.fields[field];
    return typeof v === "string" ? v : "";
  };
  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Window, title: `Creating ${type}` },
    () =>
      writeItem(deps.write, id, {
        write: async (parent) => {
          const result = await deps.createChild(parent, type, {
            title,
            assignedTo: me,
            iterationPath: text(parent, "System.IterationPath"),
            areaPath: text(parent, "System.AreaPath"),
          });
          if (result.ok) deps.taskAdded(parent, result.item);
          return result;
        },
        done: (before, after) => `${labelOf(after.id, after)} created under ${String(id)}.`,
      }),
  );
};

interface AssignPick extends vscode.QuickPickItem {
  row?: AssignRow;
}

const MAX_ANCESTORS = 8;
const PLACEHOLDER = "Pick a person";

/** The parents of the item, nearest first: one head read per level, up to the top. */
async function ancestorsOf(deps: AssignDeps, item: WorkHead): Promise<WorkHead[]> {
  const heads = new Map<number, WorkHead>();
  let current = item;
  for (let i = 0; i < MAX_ANCESTORS && current.parentId !== undefined; i++) {
    const [parent] = await deps.heads([current.parentId]);
    if (!parent || heads.has(parent.id)) break;
    heads.set(parent.id, parent);
    current = parent;
  }
  return ancestorChain(item, heads);
}

/**
 * Assign to… (FR-007, port of `assignTo`): the QuickPick opens busy while the item is read (one fresh
 * read); the parent's assignee and the followed teams show first, the people with most work under each
 * ancestor above the requirement level (one tree query, under the top one) and the photo icons fill in
 * as they arrive. Picking the current assignee writes nothing.
 */
const assignTo: Handler = async (deps, { target }) => {
  if (target.kind !== "workItem") return;
  const { id } = target;
  const a = deps.assign;
  const head = deps.headOf(id);
  const qp = vscode.window.createQuickPick<AssignPick>();
  qp.title = head ? `Assign ${head.type} #${String(id)} · ${head.title}` : `Assign #${String(id)}`;
  qp.placeholder = PLACEHOLDER;
  qp.matchOnDescription = true;
  qp.matchOnDetail = true;
  qp.busy = true;
  qp.ignoreFocusOut = true;
  let closed = false;
  const answer = new Promise<AssignPick | undefined>((resolve) => {
    qp.onDidAccept(() => {
      const picked = qp.selectedItems[0];
      if (picked?.row?.kind === "person" || picked?.row?.kind === "unassign") resolve(picked);
    });
    qp.onDidHide(() => {
      closed = true;
      resolve(undefined);
    });
  });
  qp.show();
  let who = "";
  try {
    await writeItem(deps.write, id, {
      write: async (fresh) => {
        const item = headOfFresh(fresh);
        qp.title = assignTitle(item);
        const teamsRead = a.teams().catch((): AssignTeam[] => []);
        const chain = await ancestorsOf(a, item).catch((): WorkHead[] => []);
        const teams = await teamsRead;
        const above = chain.filter((h) => a.isAboveRequirement(h.type));
        const counts = new Map<number, readonly AssigneeCount[]>();
        const icons = new Map<string, vscode.Uri>();
        const asked = new Set<string>();
        const draw = (): void => {
          if (closed) return;
          const active = qp.activeItems[0]?.row;
          const rows = buildAssignRows({
            item,
            ...(chain[0] ? { parent: chain[0] } : {}),
            ancestors: above.map((head): AssignAncestor => {
              const known = counts.get(head.id);
              return { head, ...(known ? { counts: known } : {}) };
            }),
            teams,
          });
          const items = rows.map((row) => assignPick(row, icons));
          qp.items = items;
          const kept = items.find(
            (entry) =>
              active !== undefined &&
              entry.row !== undefined &&
              (entry.row.kind === "person" && active.kind === "person"
                ? samePerson(entry.row.person, active.person)
                : entry.row.kind === active.kind),
          );
          if (kept) qp.activeItems = [kept];
          for (const row of rows) {
            const key = row.kind === "person" ? row.person.photoKey : undefined;
            if (!key || asked.has(key)) continue;
            asked.add(key);
            void a
              .icon(key)
              .then((uri) => {
                if (!uri) return;
                icons.set(key, uri);
                draw();
              })
              .catch(() => undefined);
          }
        };
        draw();
        const top = above.at(-1);
        if (top) {
          qp.placeholder = countingText(above.map((head) => ({ head })));
          void a
            .descendants(top.id)
            .then(({ edges, facts }) => {
              for (const head of above)
                counts.set(head.id, countAssignees(descendantsOf(head.id, edges), facts));
            })
            .catch(() => {
              // The pick still works without the counts.
              for (const head of above) counts.set(head.id, []);
            })
            .finally(() => {
              if (closed) return;
              qp.busy = false;
              qp.placeholder = PLACEHOLDER;
              draw();
            });
        } else qp.busy = false;
        const picked = await answer;
        const row = picked?.row;
        if (row?.kind !== "person" && row?.kind !== "unassign") return undefined;
        if (row.kind === "person" && row.current) return undefined;
        who = row.kind === "person" ? row.person.name : "";
        qp.busy = true;
        qp.enabled = false;
        return a.write(fresh, row.choice.kind === "assign" ? row.choice.value : undefined);
      },
      done: (_before, after) =>
        `${labelOf(after.id, after)} ${who ? `assigned to ${who}` : "unassigned"}.`,
    });
  } finally {
    qp.dispose();
  }
};

function assignPick(row: AssignRow, icons: ReadonlyMap<string, vscode.Uri>): AssignPick {
  switch (row.kind) {
    case "separator":
      return { label: row.label, kind: vscode.QuickPickItemKind.Separator };
    case "person": {
      const photo = row.person.photoKey ? icons.get(row.person.photoKey) : undefined;
      return {
        label: row.person.name,
        description: row.description,
        ...(row.detail ? { detail: row.detail } : {}),
        iconPath: photo ?? new vscode.ThemeIcon("account"),
        row,
      };
    }
    case "busy":
      return { label: "$(loading~spin) Counting…", row };
    case "unassign":
      return { label: "$(circle-slash) Unassigned", description: row.description, row };
  }
}

const OTHER_ONE = "Another one, by its number…";

/** The number of another PR or work item, typed by the user (undefined: cancelled). */
async function askNumber(title: string, placeHolder: string): Promise<number | undefined> {
  const typed = await vscode.window.showInputBox({
    title,
    placeHolder,
    ignoreFocusOut: true,
    validateInput: (value) => (parseTypedId(value) === undefined ? "Type a number" : undefined),
  });
  return typed === undefined ? undefined : parseTypedId(typed);
}

/** The pull requests the item already has in its Development section. */
const linkedPullRequestsOf = (item: BatchItem): number[] =>
  parseRelations(item.relations).development.flatMap((d) =>
    d.kind === "pullRequest" ? [d.pullRequestId] : [],
  );

/** Adds one development link to a work item and says what changed; the item is read again after. */
async function writeLink(
  deps: MenuDeps,
  id: number,
  link: (fresh: BatchItem) => Promise<{ url: string; name: string; text: string } | undefined>,
): Promise<WriteOutcome> {
  let said = "";
  const outcome = await writeItem(deps.write, id, {
    write: async (fresh) => {
      const what = await link(fresh);
      if (!what) return undefined;
      const { linked } = await deps.link.addLink(fresh, what.url, what.name);
      said = linked
        ? `${String(id)}: ${what.text} linked`
        : `${String(id)}: ${what.text} is already linked`;
      const after = (await deps.write.read(id)) ?? fresh;
      return { ok: true, item: after };
    },
    done: () => said,
  });
  if (outcome === "written") deps.link.changed();
  return outcome;
}

interface PrPick extends vscode.QuickPickItem {
  pr?: PullRequestChoice;
}

/**
 * Link to a PR… (FR-009, port of `linkWorkItemToPullRequest`): my open PRs and the ones I review,
 * minus those already linked, then "Another one, by its number…". The PR goes to the item's
 * Development section (API-DEV-1).
 */
const linkToPullRequest: Handler = async (deps, { target }) => {
  if (target.kind !== "workItem") return;
  const { id } = target;
  const l = deps.link;
  const title = `Link a PR to work item ${String(id)}`;
  await writeLink(deps, id, async (fresh) => {
    const held = l.pullRequests();
    const choices = pullRequestChoices(held.mine, held.reviews, linkedPullRequestsOf(fresh));
    const picked = await vscode.window.showQuickPick<PrPick>(
      [
        ...choices.map((pr) => ({
          label: `PR ${String(pr.id)}: ${pr.title}`,
          detail: pr.sourceBranch,
          pr,
        })),
        { label: OTHER_ONE },
      ],
      { title, matchOnDetail: true, ignoreFocusOut: true },
    );
    if (!picked) return undefined;
    let prId = picked.pr?.id;
    let ref: { repoId: string; projectId: string } | undefined;
    if (picked.pr) {
      const projectId = l.projectId();
      if (projectId) ref = { repoId: picked.pr.repoId, projectId };
    } else {
      prId = await askNumber(title, `PR to link to work item ${String(id)}`);
      if (prId === undefined) return undefined;
      ref = await l.pullRequestRef(prId);
    }
    if (prId === undefined || !ref) throw new Error("The project of the PR is not known.");
    return {
      url: pullRequestLinkUrl(ref.projectId, ref.repoId, prId),
      name: "Pull Request",
      text: `PR ${String(prId)}`,
    };
  });
};

/** Links a PR the caller already chose to a work item (025 fixes): one read for its repository, then the link write. */
export async function linkPullRequestTo(
  deps: MenuDeps,
  id: number,
  prId: number,
): Promise<WriteOutcome> {
  return writeLink(deps, id, async (fresh) => {
    if (linkedPullRequestsOf(fresh).includes(prId)) return undefined;
    const ref = await deps.link.pullRequestRef(prId);
    return {
      url: pullRequestLinkUrl(ref.projectId, ref.repoId, prId),
      name: "Pull Request",
      text: `PR ${String(prId)}`,
    };
  });
}

interface WorkItemPick extends vscode.QuickPickItem {
  id?: number;
}

function linkPick(row: LinkWorkItemRow, prId: number): WorkItemPick {
  switch (row.kind) {
    case "typed":
      return {
        label: String(row.id),
        description: row.known
          ? `${row.known.type} · ${row.known.title}`
          : `Link PR ${String(prId)} to it`,
        alwaysShow: true,
        id: row.id,
      };
    case "separator":
      return { label: row.label, kind: vscode.QuickPickItemKind.Separator };
    case "choice":
      return {
        label: `${String(row.choice.id)} ${row.choice.title}`,
        description: [row.choice.type, row.choice.state, row.choice.assignee]
          .filter(Boolean)
          .join(" · "),
        id: row.choice.id,
      };
  }
}

/**
 * Link to a work item… on a PR (FR-009, port of `linkPullRequestToWorkItem`): the QuickPick opens
 * with the typed number first, "Your list" and, once read, the tasks near the PR's work items.
 */
const linkToWorkItem: Handler = async (deps, { target }) => {
  if (target.kind !== "pullRequest") return;
  const l = deps.link;
  const prId = target.id;
  const repoId = target.key.slice(0, target.key.lastIndexOf("/"));
  const list = l
    .listed()
    .filter((i) => i.level !== "task")
    .map(toWorkItemChoice);
  let near: WorkItemChoice[] = [];
  const qp = vscode.window.createQuickPick<WorkItemPick>();
  qp.title = `Link PR ${String(prId)} to a work item`;
  qp.placeholder = "Type a work item number, or pick one";
  qp.matchOnDescription = true;
  qp.ignoreFocusOut = true;
  qp.busy = true;
  const draw = (): void => {
    qp.items = linkWorkItemRows({ typed: qp.value, near, list, linked: target.workItems }).map(
      (row) => linkPick(row, prId),
    );
  };
  draw();
  qp.onDidChangeValue(draw);
  const answer = new Promise<number | undefined>((resolve) => {
    qp.onDidAccept(() => {
      const id = qp.selectedItems[0]?.id;
      if (id === undefined) return;
      resolve(id);
      qp.hide();
    });
    qp.onDidHide(() => resolve(undefined));
  });
  qp.show();
  l.tasksNear(target.workItems)
    .then((tasks) => {
      near = tasks;
      draw();
    })
    .catch(() => undefined)
    .finally(() => {
      qp.busy = false;
    });
  const workItemId = await answer;
  qp.dispose();
  if (workItemId === undefined) return;
  const projectId = l.projectId();
  await writeLink(deps, workItemId, async () => {
    if (!projectId) throw new Error("The project of the PR is not known.");
    return {
      url: pullRequestLinkUrl(projectId, repoId, prId),
      name: "Pull Request",
      text: `PR ${String(prId)}`,
    };
  });
};

interface BranchRefOf {
  repoId: string;
  name: string;
}

/** The branch a target stands for: its own, a PR's source branch, an item's (a pick with several). */
async function branchOf(deps: MenuDeps, target: MenuTarget): Promise<BranchRefOf | undefined> {
  if (target.kind === "branch") return { repoId: target.repoId, name: target.name };
  if (target.kind === "pullRequest") return deps.link.pullRequestBranch(target.key);
  const branches = deps.link.branchesOf(target.id);
  if (branches.length <= 1) return branches[0];
  const picked = await vscode.window.showQuickPick(
    branches.map((b) => ({ label: b.name, branch: b })),
    { title: `Branch of work item ${String(target.id)}`, ignoreFocusOut: true },
  );
  return picked?.branch;
}

/** Runs `run` with the branch of the target, or says that there is none (port of `onBranch`). */
const onBranch =
  (run: (deps: MenuDeps, branch: BranchRefOf) => Promise<void>): Handler =>
  async (deps, { target }) => {
    const branch = await branchOf(deps, target);
    if (!branch) {
      await vscode.window.showInformationMessage("There is no branch here.");
      return;
    }
    await run(deps, branch);
  };

/** Links the branch to the work item picked, when the branch is in the remote (API-DEV-4). */
export async function linkBranch(
  deps: MenuDeps,
  id: number,
  branch: BranchRefOf,
): Promise<boolean> {
  if (!(await deps.link.branchExists(branch.repoId, branch.name))) {
    await vscode.window.showWarningMessage(
      `The branch ${branch.name} is not in the remote: push it first, then link it.`,
    );
    return false;
  }
  const projectId = deps.link.projectId();
  const outcome = await writeLink(deps, id, async () => {
    if (!projectId) throw new Error("The project is not known.");
    return {
      url: branchLinkUrl(projectId, branch.repoId, branch.name),
      name: "Branch",
      text: `branch ${branch.name}`,
    };
  });
  return outcome === "written";
}

interface ListedPick extends vscode.QuickPickItem {
  id?: number;
}

/** Link branch to a task… (FR-009, port of `linkBranchToTaskOf`): a task of the list, those under the target's items first. */
const linkBranchToTask: Handler = async (deps, { target }) => {
  const branch = await branchOf(deps, target);
  if (!branch) {
    await vscode.window.showInformationMessage("There is no branch here to link.");
    return;
  }
  const tasks = taskChoices(deps.link.listed(), workItemsOf(target));
  if (tasks.length === 0) {
    await vscode.window.showInformationMessage("Your list has no task to link the branch to.");
    return;
  }
  const picked = await vscode.window.showQuickPick<ListedPick>(
    tasks.map((t) => ({
      label: `${String(t.id)} ${t.title}`,
      detail: `Task of ${String(t.parentId)}`,
      id: t.id,
    })),
    { title: `Link ${branch.name} to a task`, matchOnDetail: true, ignoreFocusOut: true },
  );
  const task = tasks.find((t) => t.id === picked?.id);
  if (!task) return;
  const linked = await linkBranch(deps, task.id, branch);
  if (linked && task.parentId !== undefined && deps.link.alsoLinkToParent()) {
    await linkBranchToParent(deps, task.parentId, task.id, branch);
  }
};

/**
 * Also links the branch to the task's parent (the setting is on). A parent that has it is skipped
 * without a word; a failure is a warning that names the parent and leaves the task's link alone.
 */
async function linkBranchToParent(
  deps: MenuDeps,
  parentId: number,
  taskId: number,
  branch: BranchRefOf,
): Promise<void> {
  const held = deps.link.listed().find((i) => i.id === parentId);
  if (held?.branches.includes(branch.name)) return;
  const projectId = deps.link.projectId();
  const said = `${String(parentId)}: branch ${branch.name} linked`;
  let reason: string | undefined;
  const outcome = await writeItem(deps.write, parentId, {
    write: async (fresh) => {
      try {
        if (!projectId) throw new Error("The project is not known.");
        const url = branchLinkUrl(projectId, branch.repoId, branch.name);
        const { linked } = await deps.link.addLink(fresh, url, "Branch");
        if (!linked) return undefined;
        return { ok: true, item: (await deps.write.read(parentId)) ?? fresh };
      } catch (e) {
        reason = messageOf(e);
        return undefined;
      }
    },
    done: () => said,
  });
  if (outcome === "written") deps.link.changed();
  if (reason !== undefined) {
    await vscode.window.showWarningMessage(
      `The branch ${branch.name} is linked to ${String(taskId)}, but not to its parent ${String(parentId)}: ${reason}.`,
    );
  }
}

/** Link branch to a work item… (FR-009, port of `linkBranchToBacklogItem`): the requirement level and bugs of the list. */
const linkBranchToWorkItem: Handler = async (deps, { target }) => {
  const branch = await branchOf(deps, target);
  if (!branch) {
    await vscode.window.showInformationMessage("There is no branch here to link.");
    return;
  }
  const title = `Link ${branch.name} to a work item`;
  const picked = await vscode.window.showQuickPick<ListedPick>(
    [
      ...backlogChoices(deps.link.listed(), branch.name).map((i) => ({
        label: `${String(i.id)} ${i.title}`,
        detail: i.type,
        id: i.id,
      })),
      { label: OTHER_ONE },
    ],
    { title, matchOnDetail: true, ignoreFocusOut: true },
  );
  if (!picked) return;
  const id = picked.id ?? (await askNumber(title, `Work item to link ${branch.name} to`));
  if (id !== undefined) await linkBranch(deps, id, branch);
};

/**
 * Add a predecessor / successor by ID… (FR-010, port of `addDependency`): asks for the other id,
 * reads it (not found: says so), confirms in a modal, then one write on a fresh read of the item,
 * after the own id, an existing link and the reverse link are refused from its relations.
 */
const addDependencyOf =
  (kind: DependencyKind): Handler =>
  async (deps, { target }) => {
    if (target.kind !== "workItem") return;
    const { id } = target;
    const typed = await vscode.window.showInputBox({
      title: `Add a ${kind} to ${String(id)}`,
      prompt: `The ID of the ${kind} work item`,
      ignoreFocusOut: true,
      validateInput: (value) => {
        const n = parseTypedId(value);
        if (n === undefined) return "Type a number";
        return n === id ? `A work item cannot be its own ${kind}` : undefined;
      },
    });
    const other = typed === undefined ? undefined : parseTypedId(typed);
    if (other === undefined) return;
    let them: BatchItem | undefined;
    try {
      them = await deps.write.read(other);
    } catch {
      them = undefined;
    }
    if (!them) {
      deps.write.error(`Work item ${String(other)} was not found.`);
      return;
    }
    const text = (item: BatchItem, field: string): string => {
      const v = item.fields[field];
      return typeof v === "string" ? v : "";
    };
    const head = deps.headOf(id);
    const selfText = head ? idAndTitle(head.type, id, head.title) : labelOf(id);
    const otherText = idAndTitle(
      text(them, TYPE_FIELD) || "Work item",
      other,
      text(them, "System.Title"),
    );
    const confirm = "Add";
    const answer = await vscode.window.showInformationMessage(
      `Add ${kind}?`,
      { modal: true, detail: `${otherText}\nbecomes a ${kind} of\n${selfText}` },
      confirm,
    );
    if (answer !== confirm) return;
    await writeItem(deps.write, id, {
      write: (fresh) => {
        const refusal = dependencyCheck(fresh, kind, other);
        if (refusal) {
          deps.write.error(refusal);
          return Promise.resolve(undefined);
        }
        return deps.addDependency(fresh, DEPENDENCY_REL[kind], dependencyTarget(fresh.url, other));
      },
      done: () => `${String(id)}: ${String(other)} added as ${kind}`,
    });
  };

const HANDLERS: Record<Exclude<CatalogAction, ElsewhereAction>, Handler> = {
  openInDetails: onWorkItem((deps, id) => deps.openDetails(id)),
  copyId: onWorkItem(async (_deps, id) => {
    await copied(String(id), `Copied #${id}`);
  }),
  copyLink: onWorkItem((deps, id) => deps.page({ type: "copyLink", id })),
  openPullRequest: onPullRequest((deps, key) => deps.page({ type: "openPullRequest", key })),
  dismissPrEvents: onPullRequest((deps, key) => deps.page({ type: "dismissPrEvents", key })),
  copyPullRequestLink: onPullRequest((deps, key) =>
    deps.page({ type: "copyPullRequestLink", key }),
  ),
  openInTimeline: onWorkItem((deps, id) => deps.openTimeline(id)),
  openInAzure: onWorkItem((deps, id) => deps.openWeb(id)),
  openWorkItemInDetails: onPickedItem((deps, id) => deps.openDetails(id)),
  openWorkItemInTimeline: onPickedItem((deps, id) => deps.openTimeline(id)),
  openWorkItemInAzure: onPickedItem((deps, id) => deps.openWeb(id)),
  copyIdAndTitle,
  openRun: onPullRequest(async (deps, key) => {
    const url = deps.lastRunUrl(key);
    if (url === undefined) {
      await vscode.window.showInformationMessage("This pull request has no CI run yet.");
      return;
    }
    await vscode.env.openExternal(vscode.Uri.parse(url));
  }),
  changeState,
  assignTo,
  fillField: onWorkItem(async (deps, id) => {
    await deps.fill?.(id);
  }),
  addTask,
  createPullRequest: onBranch((deps, branch) => deps.branch.createPullRequest(branch)),
  checkout: onBranch((deps, branch) => deps.branch.checkOut(branch)),
  openWorktree: onBranch((deps, branch) => deps.branch.openWorktree(branch)),
  removeWorktree: onBranch((deps, branch) => deps.branch.removeWorktree(branch)),
  pullLatest: onBranch((deps, branch) => deps.branch.pull(branch.name)),
  rebase: onBranch((deps, branch) => deps.branch.rebase(branch)),
  deleteBranch: onBranch((deps, branch) => deps.branch.deleteBranch(branch)),
  linkToPullRequest,
  linkToWorkItem,
  linkBranchToTask,
  linkBranchToWorkItem,
  addPredecessor: addDependencyOf("predecessor"),
  addSuccessor: addDependencyOf("successor"),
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
  for (const section of menuSectionsFor(target, flags)) {
    // A titled separator names each submenu (055/FR-006); the blank ones split the groups.
    if (items.length > 0 || section.title)
      items.push({ label: section.title ?? "", kind: vscode.QuickPickItemKind.Separator });
    let group: string | undefined;
    section.entries.forEach((entry, i) => {
      const here = section.groups[i];
      if (group !== undefined && group !== here)
        items.push({ label: "", kind: vscode.QuickPickItemKind.Separator });
      group = here;
      items.push({ label: titleOf(entry, flags), run: () => runEntry(deps, entry, target) });
    });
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
  /** The one write: it tests the `rev` of the item it is given (API-WI-16, API-WI-20). Undefined: chosen not to write. */
  write: (fresh: BatchItem) => Promise<WriteResult | undefined>;
  /** What changed, for the confirmation ("#24 changed"). */
  done: (before: BatchItem, after: BatchItem) => string;
}

export type WriteOutcome =
  | "cancelled"
  | "written"
  | "conflict"
  | "refused"
  | "unreadable"
  | "failed";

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
  let result: WriteResult | undefined;
  try {
    result = await change.write(fresh);
  } catch (e) {
    deps.error(`${labelOf(id, fresh)} was not changed: ${messageOf(e)}`);
    return "failed";
  }
  if (!result) return "cancelled";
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
