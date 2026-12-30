import { keyOfUnknown } from "../core/avatars/descriptor";
import { mapLimit } from "../azdo/concurrency";
import type { BatchItem } from "../azdo/batch";
import { diskKey, type DiskCache } from "../azdo/diskCache";
import type {
  ChildFields,
  CreateChildResult,
  ProjectField,
  UpdateStateResult,
} from "../azdo/endpoints/wit";
import type { CardSettings } from "../azdo/endpoints/work";
import { withFeature } from "../azdo/feature";
import { Emitter } from "../core/emitter";
import type {
  ActivityInputs,
  ActivityPullRequest,
  DetailsError,
  DetailsInputs,
  DetailsSettings,
  FieldMeta,
  LinkedItem,
  PendingWrite,
  TypeRequirements,
  TypeRule,
} from "../core/details/inputs";
import { parseForm, type TypeForm } from "../core/details/form";
import { parseRelations } from "../core/links/parseRelations";
import { includesName } from "../core/process/names";
import { parentOf, str } from "../core/myWork/fields";
import type { WorkItem, WorkItemCard } from "../core/myWork/model";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import { known, UNKNOWN, type BranchFacts, type PullRequestFacts } from "../core/sidebar/inputs";
import type { Sprint } from "../core/sprints/model";
import { QueryCache } from "./data/queryCache";
import type { Connection, Me } from "./connectionStore";
import type { ProjectRef } from "./processStore";
import { workItemKey } from "./data/collections";
import { itemAnswer, rowToItem } from "./data/items";
import type { Reader, ReadFn } from "./data/reader";
import {
  Readers,
  toUpdateResult,
  watchWorkItems,
  Writers,
  type WriterSource,
} from "./data/readers";
import type { Writer } from "./data/writes";
import type { WorkItemRow } from "../core/data/types";

// The details panel's data (012, research R5): per item id, what `DetailsInputs` needs. It takes
// the item and its linked items from the sidebar's list first (0 requests), reads the ids it
// lacks in ONE batch (two when the item itself is missing: the linked ids come with its
// relations), and keeps card settings and field metadata for an hour. Organization images come
// after the first draw (`loadImages`), kept on disk by URL. Hidden panels cost nothing: the host
// calls `refresh` with the visible ids only.
//
// Request cost of `open`, counting the item batches: a listed item with its linked items in the
// sidebar 0; a listed item 1 (SC-001); another item at most 2, plus one process model for
// another project; plus one batch per level of ancestors above the parent that neither the
// sidebar nor an earlier read holds (FR-002). Card settings, field metadata and the type's form
// are not item reads: one request each per project (and team level, and type), then cached for an
// hour; only the parsed form is kept, never the 40 KB answer.

const FEATURE = "details";
const HOUR_MS = 60 * 60 * 1000;
/** The process model's lifetime (002/FR-011): the type's required fields and rules live as long. */
const DAY_MS = 24 * HOUR_MS;
/** A copy this store read is used again without reading for this long (a re-open, a fast click). */
const OWN_FRESH_MS = 60 * 1000;
const IMAGES_IN_FLIGHT = 4;
/** A form that could not be read is not asked again for this long (Reload asks at once). */
const FORM_RETRY_MS = 60 * 1000;
/** A bound on the ancestors read, against a broken hierarchy. */
const MAX_ANCESTORS = 12;

export interface DetailsDeps {
  /** The ready connection; undefined: signed out (or not connected), the panels say so. */
  connection: () => Connection | undefined;
  /** The reader of an organization's data layer (036); without it, one over `read` (tests). */
  reader?: (org: string) => Reader;
  read?: ReadFn;
  /** The listed card of an item (004), when it is listed. */
  card: (id: number) => WorkItemCard | undefined;
  /** 025: the team rule alerts of an item, as the sidebar found them; none or absent: nothing to list. */
  alerts?: (id: number) => readonly { message: string }[] | undefined;
  /** 054: the snoozed team rule alerts of an item, soonest end first. */
  snoozed?: (id: number) => readonly { message: string; until: string }[] | undefined;
  /** The sidebar's facts of 007 and 008 (no request): a listed item's track and actions read them. */
  facts?: () => { branchFacts?: BranchFacts; prFacts?: PullRequestFacts };
  sprints: () => Sprint[];
  settings: () => DetailsSettings;
  processes: {
    processModel: (p: ProjectRef) => Promise<ProcessModel>;
    /** `ProcessStore.recolor`: the model with the state colors as the setting is now, no request. */
    recolor?: (m: ProcessModel) => ProcessModel;
  };
  /** The ref of any project of the organization (the connection's own, or one read once). */
  projectRef: (org: string, project: string) => Promise<ProjectRef>;
  /** The followed team of the project (003) and its backlog model (002); none: tags only. */
  followedTeam: (
    connection: Connection,
    project: string,
  ) => Promise<{ team: string; backlog?: TeamBacklogModel } | undefined>;
  cardSettings: (
    org: string,
    project: string,
    team: string,
    boardId: string,
  ) => Promise<CardSettings>;
  projectFields: (org: string, project: string) => Promise<ProjectField[]>;
  /** The `xmlForm` of one type of the project (API-PROCX-22); undefined: it has none. */
  typeForm: (org: string, project: string, type: string) => Promise<string | undefined>;
  /** The fields of one type with `alwaysRequired` (API-PROCX-20). */
  typeFields: (
    org: string,
    project: string,
    type: string,
  ) => Promise<{ referenceName: string; alwaysRequired: boolean }[]>;
  /** The process rules of one type (API-PROCX-20); refused: rejects. */
  typeRules: (org: string, processId: string, witRefName: string) => Promise<TypeRule[]>;
  /** `imageAsDataUri` of the gateway: undefined = refused (the image becomes a link). */
  image: (org: string, url: string) => Promise<string | undefined>;
  /** The writer of an organization (036/FR-013); without it, one over `send` (tests). */
  writer?: (org: string) => Writer;
  send?: WriterSource["send"];
  /** `moveState` succeeded (029 US2): the item before and what the PATCH returned; not awaited. */
  moved?: (before: WorkItem, after: BatchItem) => void;
  /** Creates a child (API-WI-18): `createChild` of the gateway. */
  createChild?: (
    org: string,
    project: string,
    type: string,
    fields: ChildFields,
    parentUrl: string,
  ) => Promise<CreateChildResult>;
  /** The signed-in user ("You" in the activity, the new task's assignee). */
  me?: () => Me | undefined;
  /** The reads of the activity (012 US5, research R10); each one request, answers as the server's. */
  activity?: {
    /** API-WI-6, every page. */
    updates: (org: string, project: string, id: number) => Promise<readonly unknown[]>;
    /** API-PR-9. */
    pullRequest: (org: string, prId: number) => Promise<unknown>;
    /** API-PR-5. */
    iterations: (org: string, repoId: string, prId: number) => Promise<readonly unknown[]>;
    /** API-PR-4. */
    threads: (org: string, repoId: string, prId: number) => Promise<readonly unknown[]>;
    /** API-BLD-2. */
    builds: (org: string, project: string, prId: number) => Promise<readonly unknown[]>;
  };
  disk?: Pick<DiskCache, "readThrough">;
  now?: () => number;
}

export interface DetailsUpdate {
  id: number;
  inputs: DetailsInputs;
}

interface LoadOptions {
  force?: boolean;
  all?: boolean;
}

const toItem = (b: BatchItem): WorkItem => ({
  id: b.id,
  rev: b.rev,
  fields: b.fields,
  ...(b.relations ? { relations: b.relations } : {}),
});

/** The ids an item links to that the panel shows (parent, children, 005 links), in id order. */
export function linkedIds(item: WorkItem): number[] {
  const l = parseRelations(item.relations);
  const ids = new Set<number>([
    ...(parentOf(item) !== undefined ? [parentOf(item)!] : []),
    ...(l.parent !== undefined ? [l.parent] : []),
    ...l.children,
    ...l.predecessors,
    ...l.successors,
    ...l.duplicates,
    ...(l.duplicateOf !== undefined ? [l.duplicateOf] : []),
  ]);
  ids.delete(item.id);
  return [...ids].sort((a, b) => a - b);
}

export function toLinked(w: WorkItem, withRelations = false): LinkedItem {
  const a = w.fields["System.AssignedTo"];
  const o = typeof a === "object" && a !== null ? (a as Record<string, unknown>) : undefined;
  const parent = parentOf(w);
  const assigneeKey = keyOfUnknown(o);
  const iteration = str(w, "System.IterationPath");
  return {
    id: w.id,
    ...(w.rev !== undefined ? { rev: w.rev } : {}),
    type: str(w, "System.WorkItemType"),
    state: str(w, "System.State"),
    title: str(w, "System.Title"),
    ...(o && typeof o["displayName"] === "string"
      ? {
          assignee: {
            ...(typeof o["id"] === "string" ? { id: o["id"] } : {}),
            displayName: o["displayName"],
            ...(assigneeKey ? { personKey: assigneeKey } : {}),
          },
        }
      : {}),
    ...(iteration ? { iterationPath: iteration } : {}),
    ...(parent !== undefined ? { parent } : {}),
    ...(withRelations && w.relations ? { relations: w.relations } : {}),
  };
}

/** The parent id of an item: `System.Parent`, else its parent link. */
const parentIdOf = (w: WorkItem): number | undefined =>
  parentOf(w) ?? parseRelations(w.relations).parent;

export class DetailsStore {
  /** When this store read an item itself; an item it did not read is the list's, which a cycle keeps. */
  private readonly own = new Map<number, number>();
  private readonly readers: Readers;
  private readonly writers: Writers;
  /** Ids asked for and not returned: the item cannot be read (deleted, no access). */
  private readonly unreadable = new Set<number>();
  private readonly images = new Map<number, Record<string, string>>();
  private readonly known = new Map<number, DetailsInputs>();
  /** Writes in flight: the state shown while the request runs (optimistic, FR-019). */
  private readonly pending = new Map<number, PendingWrite>();
  /** The last Add task refusal per parent. */
  private readonly addRefused = new Map<number, { title: string; message: string }>();
  /** The activity per item: set by the first `activityVisible`, never read before (scenario 3). */
  private readonly activities = new Map<number, ActivityInputs>();
  /** Answers of active pull requests, kept until the next cycle (R10). */
  private readonly prMemory = new Map<string, Promise<unknown>>();
  /** The last refusal of a write, shown until the item is read again. */
  private readonly errors = new Map<number, DetailsError>();
  private readonly changed = new Emitter<DetailsUpdate>();
  readonly onDidChange = this.changed.event;
  private readonly cardCache: QueryCache<CardSettings>;
  private readonly fieldCache: QueryCache<FieldMeta[]>;
  /** The parsed form per org/project/type; `null`: the form is not usable (plain list). */
  private readonly formCache: QueryCache<TypeForm | null>;
  private readonly formFailed = new Map<string, number>();
  private readonly fieldsOfTypeCache: QueryCache<
    { referenceName: string; alwaysRequired: boolean }[]
  >;
  private readonly rulesCache: QueryCache<TypeRule[]>;
  private readonly now: () => number;

  constructor(private readonly deps: DetailsDeps) {
    this.now = deps.now ?? Date.now;
    this.readers = new Readers({ ...deps, now: deps.now });
    this.writers = new Writers(this.readers, deps, deps.now);
    this.cardCache = new QueryCache("details.card", HOUR_MS, this.now);
    this.fieldCache = new QueryCache("details.field", HOUR_MS, this.now);
    this.formCache = new QueryCache("details.form", HOUR_MS, this.now);
    this.fieldsOfTypeCache = new QueryCache("details.typeFields", DAY_MS, this.now);
    this.rulesCache = new QueryCache("details.rules", DAY_MS, this.now);
  }

  /** The last inputs of an id, if it was opened. */
  inputs(id: number): DetailsInputs | undefined {
    return this.known.get(id);
  }

  private factsOf(): { branchFacts?: BranchFacts; prFacts?: PullRequestFacts } {
    return this.deps.facts?.() ?? {};
  }

  /**
   * The sidebar's list or facts changed: the listed items kept here take the new card and facts,
   * and are emitted again when one of them is a different object (nothing otherwise).
   */
  factsChanged(): void {
    const facts = this.factsOf();
    for (const [id, last] of this.known) {
      if (!last.item) continue;
      const card = this.deps.card(id);
      if (!card) continue;
      if (
        last.card === card &&
        last.branchFacts === facts.branchFacts &&
        last.prFacts === facts.prFacts
      )
        continue;
      const { branchFacts: _b, prFacts: _p, ...rest } = last;
      this.emit(id, { ...rest, card, ...facts });
    }
  }

  /** Forgets what is kept for an id (a closed panel). */
  forget(id: number): void {
    this.own.delete(id);
    this.unreadable.delete(id);
    this.images.delete(id);
    this.known.delete(id);
    this.errors.delete(id);
    this.addRefused.delete(id);
    this.activities.delete(id);
  }

  /** Reload and Refresh: the cached card settings and field metadata are read again. */
  clear(): void {
    this.own.clear();
    this.unreadable.clear();
    this.cardCache.clear();
    this.fieldCache.clear();
    this.formCache.clear();
    this.formFailed.clear();
    this.prMemory.clear();
  }

  /** Gathers the inputs of an item, from the sidebar first, and emits them. Never throws. */
  open(id: number): Promise<DetailsInputs> {
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      if (!connection) return this.emit(id, this.signedOut());
      this.watch(connection.org);
      this.unreadable.delete(id);
      this.errors.delete(id);
      this.addRefused.delete(id);
      this.clearTaskErrors(id);
      try {
        await this.load([id], connection, {});
      } catch {
        this.unreadable.add(id); // offline or refused: the panel says it cannot read the item
      }
      return this.emit(id, await this.compose(id, connection));
    });
  }

  /**
   * Reload (012 FR-016), asked by the user: reads the item, its tasks and its linked items again,
   * those the sidebar holds too. A held item that changed goes to the sidebar (`written`), so its
   * card (the linked branches and pull requests) follows. Never throws.
   */
  reload(id: number): Promise<void> {
    return this.readAgain([id], { all: true });
  }

  /**
   * The sidebar's cycle ended (006 FR-006): reads, in one batch, the visible items and
   * their linked items that the sidebar does not hold, then emits each visible id. Nothing when no
   * panel is visible (FR-016). An item the batch does not return is unreadable from now on.
   */
  refresh(visibleIds: readonly number[]): Promise<void> {
    return this.readAgain(visibleIds, {});
  }

  private readAgain(visibleIds: readonly number[], how: LoadOptions): Promise<void> {
    const ids = [...new Set(visibleIds)];
    if (ids.length === 0) return Promise.resolve();
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      if (!connection) {
        for (const id of ids) this.emit(id, this.signedOut());
        return;
      }
      for (const id of ids) {
        this.errors.delete(id);
        this.addRefused.delete(id);
        this.clearTaskErrors(id);
      }
      this.prMemory.clear(); // a new cycle: active pull requests are read again
      try {
        await this.load(ids, connection, how);
      } catch {
        return; // a failed refresh keeps what is on screen (006 story 2)
      }
      for (const id of ids) this.emit(id, await this.compose(id, connection));
      // An activity that was read is read again (the updates by revision, closed PRs from disk).
      await Promise.all(
        ids.filter((id) => this.activities.has(id)).map((id) => this.readActivity(id, connection)),
      );
    });
  }

  private clearTaskErrors(parent: number): void {
    const w = this.copy(parent, true);
    if (w) for (const c of parseRelations(w.relations).children) this.errors.delete(c);
  }

  /**
   * Moves an item to the state `to` (012 US2): the page shows it at once (`pending`), the write
   * tests the revision `rev` the page showed. The answer becomes the item (no read after, R1); a
   * refusal or a failure shows the previous item again with `error`. A second move of the same id
   * while one is in flight is ignored. Never throws.
   */
  moveState(id: number, to: string, _rev: number): Promise<void> {
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      // A task shown in its parent's panel is held without relations: its fields are enough.
      const before = this.unreadable.has(id)
        ? undefined
        : (this.copy(id, true) ?? this.copy(id, false));
      if (!connection || !before || this.pending.has(id)) return;
      this.errors.delete(id);
      this.pending.set(id, { kind: "state", to });
      await this.emitWithParents(id, connection);
      let result: UpdateStateResult;
      const writer = this.writers.of(connection.org);
      if (!writer) {
        result = { ok: false, error: { kind: "refused", message: "Nothing to write with." } };
      } else {
        result = toUpdateResult(
          await writer.write({
            id,
            ops: [{ op: "replace", path: "/fields/System.State", value: to }],
            optimistic: (d) => {
              d.fields["System.State"] = to;
            },
          }),
        );
      }
      this.pending.delete(id);
      if (!result.ok && result.error.kind === "refused") result.error = { ...result.error, to };
      if (result.ok) {
        const answer = toItem(result.item);
        const item = answer.relations ? answer : { ...answer, relations: before.relations };
        if (item.relations === undefined) delete item.relations;
        this.write(connection.org, item);
        this.deps.moved?.(before, result.item);
      } else {
        this.errors.set(id, result.error);
      }
      await this.emitWithParents(id, connection);
    });
  }

  /**
   * A write made elsewhere (the right-click menu, 017): its answer is the item now. The sidebar's
   * copy follows (`written`) and the panels showing the item, or listing it as a child, draw it
   * again; nothing is read. Never throws.
   */
  adopt(answer: BatchItem): Promise<void> {
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      if (!connection) return;
      const before = this.copy(answer.id, true) ?? this.copy(answer.id, false);
      const written = toItem(answer);
      const item =
        written.relations || !before?.relations
          ? written
          : { ...written, relations: before.relations };
      this.write(connection.org, item);
      await this.emitWithParents(answer.id, connection);
    });
  }

  /**
   * Emits an item when a panel has it, then the known parents that list it as a child (a task's
   * state move shows in its parent's rows, 012 US5).
   */
  private async emitWithParents(id: number, connection: Connection): Promise<void> {
    if (this.known.has(id)) this.emit(id, await this.compose(id, connection));
    for (const pid of this.known.keys()) {
      if (pid === id) continue;
      const w = this.copy(pid, true);
      if (w && parseRelations(w.relations).children.includes(id))
        this.emit(pid, await this.compose(pid, connection));
    }
  }

  /**
   * Adds a task under the item (012 US5, FR-014): one `createChild` write, the user as assignee,
   * the parent's iteration and area. The page shows it at once (`pending` addTask); the answer is
   * added to the parent's children here (the parent's revision does not change, API-WI-18) and to
   * the sidebar's list. A refusal sets `addRefused`. A second add while one is in flight is
   * ignored. Never throws.
   */
  addTask(id: number, title: string, taskType?: string): Promise<void> {
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      const parent = this.unreadable.has(id) ? undefined : this.copy(id, true);
      const create = this.deps.createChild;
      const name = title.trim();
      if (!connection || !parent || !create || name === "" || this.pending.has(id)) return;
      const project = str(parent, "System.TeamProject") || connection.project;
      const uniqueName = this.deps.me?.()?.uniqueName ?? "";
      this.addRefused.delete(id);
      this.pending.set(id, { kind: "addTask", title: name });
      let type = taskType;
      if (type === undefined) {
        const followed = await this.deps.followedTeam(connection, project).catch(() => undefined);
        type = followed?.backlog?.levels.find((l) => l.kind === "task")?.types[0];
      }
      if (type === undefined) {
        this.pending.delete(id);
        return;
      }
      this.emit(id, await this.compose(id, connection));
      const fields: ChildFields = {
        title: name,
        assignedTo: uniqueName,
        iterationPath: str(parent, "System.IterationPath"),
        areaPath: str(parent, "System.AreaPath"),
      };
      const parentUrl = `https://dev.azure.com/${encodeURIComponent(connection.org)}/_apis/wit/workItems/${id}`;
      let result: CreateChildResult;
      try {
        result = await create(connection.org, project, type, fields, parentUrl);
      } catch (e) {
        result = {
          ok: false,
          error: { kind: "refused", message: e instanceof Error ? e.message : String(e) },
        };
      }
      this.pending.delete(id);
      if (result.ok) {
        const child = toItem(result.item);
        const next: WorkItem = {
          ...parent,
          relations: [
            ...(parent.relations ?? []),
            {
              rel: "System.LinkTypes.Hierarchy-Forward",
              url: `https://dev.azure.com/${encodeURIComponent(connection.org)}/_apis/wit/workItems/${child.id}`,
            },
          ],
        };
        // The new item's one link is to its parent: written with it, so it reads as expanded.
        const parentLink = { rel: "System.LinkTypes.Hierarchy-Reverse", url: parentUrl };
        this.write(connection.org, { ...child, relations: child.relations ?? [parentLink] });
        this.write(connection.org, next);
      } else {
        this.addRefused.set(id, {
          title: name,
          message: result.error.kind === "refused" ? result.error.message : "Changed meanwhile",
        });
      }
      this.emit(id, await this.compose(id, connection));
    });
  }

  /**
   * The activity of an item (012 US5, research R10), read on the page's first `activityVisible`
   * only: 1 request for the updates (more past 200) and, for each linked pull request, the
   * pull request itself plus its iterations, threads and builds (4 per PR). The updates up to a
   * revision and the answers of a closed PR are kept on disk and never read again; an active
   * PR's stay in memory until the next cycle. A part that cannot be read is left out silently.
   */
  loadActivity(id: number): Promise<void> {
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      if (!connection || this.activities.has(id) || !this.deps.activity) return;
      if (this.unreadable.has(id) || !this.copy(id, true)) return;
      this.activities.set(id, { state: "loading", updates: [], pullRequests: [] });
      this.emit(id, await this.compose(id, connection));
      await this.readActivity(id, connection);
    });
  }

  private async readActivity(id: number, connection: Connection): Promise<void> {
    const item = this.copy(id, true);
    const reads = this.deps.activity;
    if (!item || !reads) return;
    const { org } = connection;
    const project = str(item, "System.TeamProject") || connection.project;
    const [updates, prs] = await Promise.all([
      this.updatesOf(org, project, item),
      mapLimit(this.pullRequestIds(item), 2, (prId) => this.pullRequestOf(org, project, prId)),
    ]);
    const pullRequests = prs.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []));
    if (!this.activities.has(id)) return; // forgotten meanwhile
    this.activities.set(id, { state: "ready", updates, pullRequests });
    this.emit(id, await this.compose(id, connection));
  }

  private pullRequestIds(item: WorkItem): number[] {
    const ids = parseRelations(item.relations).development.flatMap((d) =>
      d.kind === "pullRequest" ? [d.pullRequestId] : [],
    );
    return [...new Set(ids)].sort((a, b) => a - b);
  }

  /** The updates up to the item's revision: kept on disk by revision, so a past one is never re-read. */
  private async updatesOf(
    org: string,
    project: string,
    item: WorkItem,
  ): Promise<Record<string, unknown>[]> {
    const read = async () => {
      try {
        return [
          ...((await this.deps.activity!.updates(org, project, item.id)) as Record<
            string,
            unknown
          >[]),
        ];
      } catch {
        return undefined;
      }
    };
    const rev = item.rev;
    const disk = this.deps.disk;
    if (!disk || rev === undefined) return (await read()) ?? [];
    const got = await disk.readThrough<Record<string, unknown>[] | undefined>({
      key: diskKey(org, project, "updates", item.id),
      accept: (m) => m["rev"] === rev,
      read,
      keep: (v) => (v === undefined ? undefined : { rev }),
    });
    return got ?? [];
  }

  /** One linked PR and its three reads; undefined: the PR itself cannot be read (left out). */
  private async pullRequestOf(
    org: string,
    project: string,
    prId: number,
  ): Promise<ActivityPullRequest | undefined> {
    const reads = this.deps.activity!;
    const prKey = `pr:${prId}`;
    const pr = (await this.memo(
      prKey,
      org,
      project,
      "pr",
      prId,
      (v) => isFinalPr(v),
      () => reads.pullRequest(org, prId),
    )) as Record<string, unknown> | undefined;
    if (!pr) return undefined;
    const final = isFinalPr(pr);
    const repo = pr["repository"] as { id?: unknown; project?: { name?: unknown } } | undefined;
    const repoId = typeof repo?.id === "string" ? repo.id : undefined;
    const prProject = typeof repo?.project?.name === "string" ? repo.project.name : project;
    const part = (kind: string, read: () => Promise<readonly unknown[]>) =>
      this.memo(`${kind}:${prId}`, org, project, kind, prId, () => final, read) as Promise<
        Record<string, unknown>[] | undefined
      >;
    const [iterations, threads, builds] = await Promise.all([
      repoId ? part("prIterations", () => reads.iterations(org, repoId, prId)) : undefined,
      repoId ? part("prThreads", () => reads.threads(org, repoId, prId)) : undefined,
      part("prBuilds", () => reads.builds(org, prProject, prId)),
    ]);
    return {
      pr,
      ...(iterations ? { iterations } : {}),
      ...(threads ? { threads } : {}),
      ...(builds ? { builds } : {}),
    };
  }

  /**
   * One read of a pull request's data: from memory when asked this cycle; a final answer (closed
   * PR) is kept on disk and never read again. A failure gives undefined and is not remembered.
   */
  private memo(
    key: string,
    org: string,
    project: string,
    kind: string,
    prId: number,
    isFinal: (v: unknown) => boolean,
    read: () => Promise<unknown>,
  ): Promise<unknown> {
    const mem = this.prMemory.get(key);
    if (mem) return mem;
    const disk = this.deps.disk;
    const run = async (): Promise<unknown> => {
      try {
        if (!disk) return await read();
        return await disk.readThrough<unknown>({
          key: diskKey(org, project, kind, prId),
          accept: (m) => m["final"] === true,
          read,
          keep: (v) => (isFinal(v) ? { final: true } : undefined),
        });
      } catch {
        this.prMemory.delete(key);
        return undefined;
      }
    };
    const p = run();
    this.prMemory.set(key, p);
    return p;
  }

  /**
   * Downloads the organization images of an item (after its first draw) and emits again with
   * `images`. `urls` are the sources `imageSources` found in the sanitized fields; another host's
   * sends no request (the gateway call refuses it), a refused or failed one is left out and the
   * page shows a link. Each image costs 1 request, once: the data URI is kept on disk by URL.
   */
  loadImages(id: number, urls: readonly string[]): Promise<void> {
    return withFeature(FEATURE, async () => {
      const connection = this.deps.connection();
      const mine = this.images.get(id) ?? {};
      const wanted = [...new Set(urls)].filter((u) => !(u in mine));
      if (!connection || wanted.length === 0) return;
      const { org, project } = connection;
      const got = await mapLimit(wanted, IMAGES_IN_FLIGHT, (url) =>
        this.imageOf(org, project, url),
      );
      const next = { ...mine };
      got.forEach((r, i) => {
        if (r.status === "fulfilled" && r.value !== undefined) next[wanted[i]!] = r.value;
      });
      this.images.set(id, next);
      const last = this.known.get(id);
      if (last) this.emit(id, { ...last, images: next });
    });
  }

  private imageOf(org: string, project: string, url: string): Promise<string | undefined> {
    const read = () => this.deps.image(org, url);
    const disk = this.deps.disk;
    if (!disk) return read();
    return disk.readThrough<string | undefined>({
      key: diskKey(org, project, "image", url),
      accept: () => true,
      read,
      keep: (v) => (v === undefined ? undefined : {}),
    });
  }

  private signedOut(): DetailsInputs {
    return {
      signedOut: true,
      linked: [],
      sprints: [],
      fieldMeta: [],
      settings: this.deps.settings(),
      now: this.now(),
    };
  }

  /**
   * The state colors setting changed: every item kept takes the colors of its own project's
   * process, with no request (the panels draw again, hidden ones when they are shown).
   */
  recolor(): void {
    for (const [id, last] of this.known) {
      const next = this.recolored(last);
      if (next !== last) this.emit(id, next);
    }
  }

  private recolored(inputs: DetailsInputs): DetailsInputs {
    const recolor = this.deps.processes.recolor;
    if (!recolor || !inputs.process) return inputs;
    const process = recolor.call(this.deps.processes, inputs.process);
    return process === inputs.process ? inputs : { ...inputs, process };
  }

  private emit(id: number, original: DetailsInputs): DetailsInputs {
    // An answer composed before a change of the setting is colored as the setting is now.
    const inputs = this.recolored(original);
    this.known.set(id, inputs);
    this.changed.fire({ id, inputs });
    return inputs;
  }

  private reader(org: string): Reader {
    return this.readers.of(org);
  }

  private org(): string | undefined {
    return this.deps.connection()?.org;
  }

  /** The row of an item in the shared layer: the list's copy and ours are the same row (036). */
  private row(id: number) {
    const org = this.org();
    return org === undefined
      ? undefined
      : this.reader(org).collections.workItems.get(workItemKey(org, id));
  }

  /** The copy of an item: the row, when it holds the relations the caller needs. */
  private copy(id: number, needRelations: boolean): WorkItem | undefined {
    const row = this.row(id);
    if (!row || (row.relations === undefined && needRelations)) return undefined;
    this.seen.set(id, row);
    return rowToItem(row);
  }

  /** The rows the panels were last drawn from: a row that is another one now is a change to draw. */
  private readonly seen = new Map<number, WorkItemRow>();
  private watching: { org: string; dispose(): void } | undefined;

  /**
   * The panels follow the rows (036): when another store's write or read changes a row a panel
   * shows (the item or one it lists), the panel is drawn again once per microtask, with no request.
   */
  private watch(org: string): void {
    if (this.watching?.org === org) return;
    this.watching?.dispose();
    const sub = watchWorkItems(this.reader(org), (ids) => void this.follow(org, ids));
    this.watching = { org, dispose: () => sub.dispose() };
  }

  private async follow(org: string, ids: ReadonlySet<number>): Promise<void> {
    const connection = this.deps.connection();
    if (!connection || connection.org !== org) return;
    // A row that is gone is a read that found the item deleted: the read's own flow tells the panel.
    const changed = [...ids].filter((id) => {
      const row = this.row(id);
      return row !== undefined && this.seen.has(id) && row !== this.seen.get(id);
    });
    if (changed.length === 0) return;
    for (const pid of this.known.keys()) {
      const w = this.copy(pid, true);
      const shows =
        changed.includes(pid) || (w !== undefined && linkedIds(w).some((l) => changed.includes(l)));
      if (shows && !this.pending.has(pid)) this.emit(pid, await this.compose(pid, connection));
    }
  }

  private readonly used = new Set<number>();
  private usedIn: { release(owner: string): void } | undefined;

  dispose(): void {
    this.usedIn?.release("details");
    this.watching?.dispose();
    this.watching = undefined;
    this.changed.dispose();
  }

  /** A write's answer is the item now: it lands in the row every store reads (no push, FR-001). */
  private write(org: string, item: WorkItem): void {
    const { answer, project } = itemAnswer(item, this.now());
    const reader = this.reader(org);
    if (!reader.collections.workItems.has(workItemKey(org, item.id)))
      this.own.set(item.id, this.now());
    reader.collections.applyAnswers([{ answer, project }]);
  }

  private fresh(id: number, needRelations: boolean): boolean {
    if (!this.copy(id, needRelations)) return false;
    const at = this.own.get(id);
    return at === undefined || this.now() - at < OWN_FRESH_MS;
  }

  /**
   * Makes sure `ids` (read with relations) and their linked items are in the sidebar or in our
   * copies. `force`: read what the sidebar does not hold even when our copy is recent, which is
   * what a cycle wants. `all`: read every one, held by the sidebar or not (Reload).
   */
  private async load(
    ids: readonly number[],
    connection: Connection,
    o: LoadOptions,
  ): Promise<void> {
    const need = (id: number, relations: boolean) => {
      if (o.all) return true;
      // The row is the list's (read by someone else): its cycles keep it.
      if (this.copy(id, relations) && !this.own.has(id)) return false;
      return o.force ? true : !this.fresh(id, relations);
    };
    const items = ids.filter((id) => need(id, true));
    // Tasks of an item in tasks mode: read with their relations (013 R6), in the same batch.
    const taskIds = new Set<number>();
    for (const id of ids) for (const t of await this.tasksOf(id, connection)) taskIds.add(t);
    const taskReads = [...taskIds].filter((id) => !items.includes(id) && need(id, true));
    const linkedOfKnown = ids.flatMap((id) => {
      const w = this.copy(id, true);
      return w ? linkedIds(w) : [];
    });
    const linked = [...new Set(linkedOfKnown)].filter(
      (id) => !ids.includes(id) && !taskReads.includes(id) && need(id, false),
    );
    const first = [...items, ...taskReads, ...linked];
    const got = await this.read(connection.org, first, o.all === true);
    for (const id of items) if (!got.has(id)) this.dropped(id);
    const asked = new Set(first);
    for (const id of got.keys()) asked.delete(id);
    // The item was missing: its linked ids are known only now.
    const more = [
      ...new Set(
        items.flatMap((id) => {
          const w = got.get(id);
          return w ? linkedIds(w) : [];
        }),
      ),
    ].filter((id) => !ids.includes(id) && !first.includes(id) && need(id, false));
    // The item was missing: its tasks are known only now; they are read with their relations.
    for (const id of items) {
      if (got.has(id))
        for (const t of await this.tasksOf(id, connection))
          if (!first.includes(t) && !more.includes(t) && need(t, true)) more.push(t);
    }
    if (more.length > 0) {
      const gotMore = await this.read(connection.org, more, o.all === true);
      for (const id of more) if (!gotMore.has(id)) asked.add(id);
    }
    await this.loadAncestors(ids, connection, asked);
  }

  /**
   * The task children of an item in tasks mode (the item is at the requirement level or is a bug,
   * and the team's task level is known), as `buildChildren` decides; a child's type is read from
   * the copy held. Empty outside tasks mode.
   */
  private async tasksOf(id: number, connection: Connection): Promise<number[]> {
    const w = this.copy(id, true);
    if (!w) return [];
    const children = parseRelations(w.relations).children;
    if (children.length === 0) return [];
    const project = str(w, "System.TeamProject") || connection.project;
    const [process, followed] = await Promise.all([
      this.process(connection, project),
      this.deps.followedTeam(connection, project).catch(() => undefined),
    ]);
    return this.taskChildren(w, process, followed?.backlog);
  }

  private taskChildren(
    w: WorkItem,
    process: ProcessModel | undefined,
    backlog: TeamBacklogModel | undefined,
  ): number[] {
    const levels = backlog?.levels ?? [];
    const taskTypes = levels.find((l) => l.kind === "task")?.types ?? [];
    const type = str(w, "System.WorkItemType");
    const tasksMode =
      taskTypes.length > 0 &&
      (levels.some((l) => l.kind === "requirement" && includesName(l.types, type)) ||
        includesName(process?.bugTypes ?? [], type));
    if (!tasksMode) return [];
    return parseRelations(w.relations).children.filter((c) => {
      const k = this.copy(c, false);
      return k !== undefined && includesName(taskTypes, str(k, "System.WorkItemType"));
    });
  }

  /**
   * Reads the ancestors above each item's parent that nobody holds, one batch per level (FR-002,
   * 004/FR-008). An ancestor that cannot be read ends its chain silently (constitution II) and is
   * not asked again until Reload; a failed read leaves the chain as it is. `skip`: ids the caller
   * just asked for without an answer.
   */
  private async loadAncestors(
    ids: readonly number[],
    connection: Connection,
    skip: ReadonlySet<number>,
  ): Promise<void> {
    const seen = new Set<number>(ids);
    const parents = (list: Iterable<number>) => {
      const next = new Set<number>();
      for (const id of list) {
        const w = this.copy(id, false);
        const p = w ? parentIdOf(w) : undefined;
        if (p !== undefined && !seen.has(p)) next.add(p);
      }
      return [...next];
    };
    try {
      let tips = parents(ids);
      for (let depth = 0; depth < MAX_ANCESTORS && tips.length > 0; depth++) {
        const missing = tips.filter(
          (id) => !this.copy(id, false) && !this.unreadable.has(id) && !skip.has(id),
        );
        if (missing.length > 0) {
          const got = await this.read(connection.org, missing);
          for (const id of missing) if (!got.has(id)) this.unreadable.add(id);
        }
        for (const t of tips) seen.add(t);
        tips = parents(tips);
      }
    } catch {
      // The chain stays as far as it was read.
    }
  }

  private dropped(id: number): void {
    this.own.delete(id);
    this.unreadable.add(id);
  }

  private async read(
    org: string,
    ids: readonly number[],
    again = false,
  ): Promise<Map<number, WorkItem>> {
    const out = new Map<number, WorkItem>();
    if (ids.length === 0) return out;
    const reader = this.reader(org);
    // Held rows are kept current by the change feed (036): only what is missing is read, except
    // a Reload (`again`), which follows a write and must see the server's answer.
    await reader.want(ids, [], { relations: true, feature: FEATURE, force: again });
    for (const id of ids) this.used.add(id);
    reader.layer.use("details", this.used);
    this.usedIn = reader.layer;
    for (const id of ids) {
      const row = reader.collections.workItems.get(workItemKey(org, id));
      if (!row) continue;
      out.set(id, rowToItem(row));
      this.unreadable.delete(id);
      this.own.set(id, this.now());
    }
    return out;
  }

  private async compose(id: number, connection: Connection): Promise<DetailsInputs> {
    const base = {
      linked: [] as LinkedItem[],
      sprints: this.deps.sprints(),
      fieldMeta: [] as FieldMeta[],
      settings: this.deps.settings(),
      now: this.now(),
    };
    const shown = this.unreadable.has(id) ? undefined : this.copy(id, true);
    if (!shown) return base;
    const pending = this.pending.get(id);
    const error = this.errors.get(id);
    const w: WorkItem =
      pending?.kind === "state"
        ? { ...shown, fields: { ...shown.fields, "System.State": pending.to } }
        : shown;
    const project = str(w, "System.TeamProject") || connection.project;
    const type = str(w, "System.WorkItemType");
    const item = { ...w, project, type, state: str(w, "System.State") };
    const card = this.deps.card(id);
    const [process, followed, fieldMeta, form] = await Promise.all([
      this.process(connection, project),
      this.deps.followedTeam(connection, project).catch(() => undefined),
      this.fields(connection.org, project),
      this.formOf(connection.org, project, type),
    ]);
    const cardSettings = await this.cardSettingsOf(connection.org, project, type, followed);
    const requirements = await this.requirementsOf(connection.org, project, type, process);
    const tasks = new Set(this.taskChildren(w, process, followed?.backlog));
    const linked = linkedIds(w).flatMap((l) => {
      const c = this.copy(l, tasks.has(l));
      return c ? [toLinked(c, tasks.has(l))] : [];
    });
    const ancestors = this.ancestorsOf(w, new Set(linked.map((l) => l.id)));
    const taskPending: Record<number, string> = {};
    const taskRefused: Record<number, string> = {};
    for (const l of linked) {
      const p = this.pending.get(l.id);
      if (p?.kind === "state") taskPending[l.id] = p.to;
      const e = this.errors.get(l.id);
      if (e) taskRefused[l.id] = e.kind === "refused" ? e.message : "Changed meanwhile";
    }
    const addRefused = this.addRefused.get(id);
    const activity = this.activities.get(id);
    const me = this.deps.me?.();
    // Read last: images can arrive while the reads above are in flight.
    const images = this.images.get(id);
    return {
      ...(Object.keys(taskPending).length > 0 ? { taskPending } : {}),
      ...(Object.keys(taskRefused).length > 0 ? { taskRefused } : {}),
      ...(addRefused ? { addRefused } : {}),
      ...(activity ? { activity } : {}),
      ...(me ? { me } : {}),
      ...base,
      item,
      linked,
      ...(ancestors.length > 0 ? { ancestors } : {}),
      ...(form ? { form } : {}),
      fieldMeta,
      ...(requirements ? { requirements } : {}),
      ...(process ? { process } : {}),
      ...(followed?.backlog ? { team: followed.backlog } : {}),
      ...(card ? { card, ...this.factsOf() } : {}),
      ...(this.deps.alerts?.(id)?.length ? { alerts: this.deps.alerts(id)! } : {}),
      ...(this.deps.snoozed?.(id)?.length ? { snoozed: this.deps.snoozed(id)! } : {}),
      ...(cardSettings ? { cardSettings } : {}),
      ...(images ? { images } : {}),
      ...(pending ? { pending } : {}),
      ...(error ? { error } : {}),
    };
  }

  /** The parents above the item's parent that were read, nearest first. */
  private ancestorsOf(w: WorkItem, exclude: ReadonlySet<number>): LinkedItem[] {
    const out: LinkedItem[] = [];
    const seen = new Set<number>([w.id]);
    let id = parentIdOf(w);
    while (id !== undefined && !seen.has(id) && out.length < MAX_ANCESTORS) {
      seen.add(id);
      const c = this.copy(id, false);
      if (!c) break;
      if (!exclude.has(id)) out.push(toLinked(c));
      id = parentIdOf(c);
    }
    return out;
  }

  /** The parsed Details form of the item's type, read lazily once per project and type. */
  private async formOf(org: string, project: string, type: string): Promise<TypeForm | undefined> {
    if (type === "") return undefined;
    const key = `${org}/${project}/${type}`.toLowerCase();
    const failed = this.formFailed.get(key);
    if (failed !== undefined && this.now() - failed < FORM_RETRY_MS) return undefined;
    try {
      const form = await this.formCache.get(org, key, async () => {
        const xml = await this.deps.typeForm(org, project, type);
        return (xml === undefined ? undefined : parseForm(xml)) ?? null;
      });
      this.formFailed.delete(key);
      return form ?? undefined;
    } catch {
      this.formFailed.set(key, this.now());
      return undefined;
    }
  }

  /**
   * The type's required fields and rules (research R3): each read once per project and type
   * (fields) and per process and type (rules), kept as long as the process model. A failed fields
   * read: none; a refused rules read: `rules` absent, silently.
   */
  private async requirementsOf(
    org: string,
    project: string,
    type: string,
    process: ProcessModel | undefined,
  ): Promise<TypeRequirements | undefined> {
    if (type === "") return undefined;
    const fkey = `${org}/${project}/${type}`.toLowerCase();
    const fieldsFailed = this.formFailed.get(`fields:${fkey}`);
    if (fieldsFailed !== undefined && this.now() - fieldsFailed < FORM_RETRY_MS) return undefined;
    let list: { referenceName: string; alwaysRequired: boolean }[];
    try {
      list = await this.fieldsOfTypeCache.get(org, fkey, () =>
        this.deps.typeFields(org, project, type),
      );
      this.formFailed.delete(`fields:${fkey}`);
    } catch {
      this.formFailed.set(`fields:${fkey}`, this.now());
      return undefined;
    }
    const rules = await this.rulesOf(org, project, type, process);
    return {
      alwaysRequired: list.filter((f) => f.alwaysRequired).map((f) => f.referenceName),
      typeFields: list.map((f) => f.referenceName),
      ...(rules ? { rules } : {}),
    };
  }

  private async rulesOf(
    org: string,
    project: string,
    type: string,
    process: ProcessModel | undefined,
  ): Promise<TypeRule[] | undefined> {
    const witRefName = process?.types.find(
      (t) => t.name.toLowerCase() === type.toLowerCase(),
    )?.referenceName;
    if (!witRefName) return undefined;
    try {
      const processId = (await this.deps.projectRef(org, project)).templateTypeId;
      if (!processId) return undefined;
      const key = `${org}/${processId}/${witRefName}`.toLowerCase();
      const failed = this.formFailed.get(`rules:${key}`);
      if (failed !== undefined && this.now() - failed < FORM_RETRY_MS) return undefined;
      try {
        const rules = await this.rulesCache.get(org, key, () =>
          this.deps.typeRules(org, processId, witRefName),
        );
        this.formFailed.delete(`rules:${key}`);
        return rules;
      } catch {
        this.formFailed.set(`rules:${key}`, this.now());
        return undefined;
      }
    } catch {
      return undefined;
    }
  }

  private async process(c: Connection, project: string): Promise<ProcessModel | undefined> {
    try {
      return await this.deps.processes.processModel(await this.deps.projectRef(c.org, project));
    } catch {
      return undefined;
    }
  }

  private async fields(org: string, project: string): Promise<FieldMeta[]> {
    try {
      return await this.fieldCache.get(org, `${org}/${project}`.toLowerCase(), async () =>
        (await this.deps.projectFields(org, project)).map((f) => ({
          referenceName: f.referenceName,
          name: f.name,
          type: f.type,
        })),
      );
    } catch {
      return [];
    }
  }

  /** Card fields of the item's type on the followed team's board level; none: tags only. */
  private async cardSettingsOf(
    org: string,
    project: string,
    type: string,
    followed: { team: string; backlog?: TeamBacklogModel } | undefined,
  ): Promise<DetailsInputs["cardSettings"]> {
    const level = followed?.backlog?.levels.find((l) =>
      l.types.some((t) => t.toLowerCase() === type.toLowerCase()),
    );
    if (!followed || !level) return undefined;
    try {
      const all = await this.cardCache.get(
        org,
        `${org}/${project}/${followed.team}/${level.id}`.toLowerCase(),
        () => this.deps.cardSettings(org, project, followed.team, level.id),
      );
      const key = Object.keys(all).find((t) => t.toLowerCase() === type.toLowerCase());
      return key === undefined ? undefined : known(all[key]!, new Date(this.now()).toISOString());
    } catch {
      return UNKNOWN;
    }
  }
}

/** A closed or abandoned pull request no longer changes: its answers are final (R10). */
function isFinalPr(v: unknown): boolean {
  const status =
    typeof v === "object" && v !== null ? (v as { status?: unknown }).status : undefined;
  return status === "completed" || status === "abandoned";
}
