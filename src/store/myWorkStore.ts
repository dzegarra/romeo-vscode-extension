import type { BatchShape } from "../azdo/batch";
import type { WiqlAnswer } from "../azdo/endpoints/wiql";
import { AnalyticsRefused } from "../azdo/endpoints/analytics";
import { isAzdoError } from "../azdo/errors";
import { withFeature } from "../azdo/feature";
import type { StateCategory } from "../core/answers";
import { Emitter } from "../core/emitter";
import { parseRelations } from "../core/links/parseRelations";
import { missingAncestors } from "../core/myWork/breadcrumbs";
import { buildList } from "../core/myWork/buildList";
import { parentOf, str } from "../core/myWork/fields";
import type { MyWorkList, WorkItem } from "../core/myWork/model";
import {
  foldCounts,
  myWorkQuery,
  needsTimePrecision,
  sprintCountQuery,
} from "../core/myWork/query";
import { Watermarks } from "../core/freshness/watermark";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import { groupCurrentSprints } from "../core/sprints/group";
import type { AreaValue, SprintCounts, SprintGroup, Team } from "../core/sprints/model";
import type { ProcessStore } from "./processStore";
import type { Connection, Me } from "./connectionStore";
import type { TeamStore } from "./teamStore";
import { boardMarker, type TeamPlan } from "../core/myWork/boardVisibility";
import type { SharedFetch } from "../core/freshness/sharedFetch";
import type { SharedRecord, SharedRecords } from "../core/freshness/sharedRecord";
import type { WorkItemRow } from "../core/data/types";
import { workItemKey } from "./data/collections";
import { itemAnswer, rowToItem } from "./data/items";
import type { Reader, ReadFn } from "./data/reader";
import { readerOver, watchWorkItems } from "./data/readers";
import { LIST_KINDS, leanItem, snapshotFor, type ListSnapshot } from "./listSnapshot";

// The sprint list of the connected project (004 T009, SC-002). A cold load costs, on top of the
// team (003) and process (002) data: 1 query, 1 batch of my items with relations, 1 batch of the
// parents, children, predecessors and duplicates not read yet, and 1 batch per missing ancestor
// level. A failed refresh keeps the last list on screen, marked stale (006 story 2).
//
// Then two cycles keep it fresh (006 FR-007, FR-008, FR-009), run by the `RefreshSchedule`:
// - fast: the same query "changed since" the previous answer's `asOf`, then a batch of the changed
//   ids only (and whatever new item they bring). Nothing changed: 1 request.
// - slow: the full ids query, which finds the items that left (moved, deleted, reassigned,
//   API-DEL-1, API-DEL-3), and one read of every listed item with its relations, which finds the
//   link-only changes and tag renames that "changed since" cannot see (API-WI-5, API-WI-13).
//   It also takes the team and process data again from their caches: a new sprint shows up here.
//
// With `shared`, the windows of one project share these reads (006 FR-014..FR-017): each cycle
// first looks at the record another window wrote, uses it when it is fresh, and writes its own
// answer otherwise. A record is used only when it is newer than this window's list, and only for
// the same user and the same sprints. Refresh (`force`) always reads.

const FEATURE = "sprint list";
/** Breadcrumbs stop after this many levels of parents (a cycle or a very deep tree). */
const MAX_ANCESTOR_LEVELS = 8;
const ANCESTOR_FIELDS = ["System.Title", "System.WorkItemType", "System.State", "System.Parent"];
/**
 * The most ids a WIQL answer holds. Not verified (constitution V): taken from the documentation.
 * A "changed since" answer that reaches it may have lost ids: read everything again instead.
 */
export const WIQL_CAP = 20_000;
/**
 * A record is due a little before one full interval (006 T027). It is written when the read ends,
 * and the next timer fires one period after the previous one: without this margin a window alone
 * found its own record a fraction of a second too young and skipped every other cycle.
 */
const DUE_AT = 0.9;

export interface MyWorkData {
  list: MyWorkList;
  groups: SprintGroup[];
  process: ProcessModel;
  /** Server time of the query answer: the watermark of 006. */
  asOf: string;
  /** When this list was loaded (epoch ms): "Last refreshed" of the stale banner. */
  loadedAt: number;
  /** The types of the task level of the followed teams' backlogs (002), for 011's parent rule. */
  taskTypes?: string[];
  /** The backlog model of each team of `groups` (002), for the whole-team views' query (015). */
  backlogs?: ReadonlyMap<string, TeamBacklogModel | undefined>;
  /** The whole-sprint counts by lower-case sprint path (019); absent: none known. */
  sprintCounts?: ReadonlyMap<string, SprintCounts>;
  me: Me;
  connection: Connection;
}

export type MyWorkState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "noTeam"; project: string }
  | { kind: "noSprint"; teams: string[] }
  | { kind: "ready"; data: MyWorkData; stale?: { since: number; message: string } }
  | { kind: "error"; message: string };

export interface MyWorkDeps {
  teams: Pick<TeamStore, "followedTeams" | "myTeams" | "team">;
  processes: Pick<ProcessStore, "processModel" | "teamBacklog"> &
    Partial<Pick<ProcessStore, "recolor">>;
  query: (
    org: string,
    project: string,
    wiql: string,
    options: { timePrecision?: boolean },
  ) => Promise<WiqlAnswer>;
  /** The reader of an organization's data layer (036); without it, one over `read` (tests). */
  reader?: (org: string) => Reader;
  read?: ReadFn;
  /** The team names saved for this project (003/FR-002), undefined = my teams. */
  followed: (org: string, project: string) => readonly string[] | undefined;
  doneForDependencies: () => readonly StateCategory[];
  /** `romeo-azdo.resolvedCountsAsDone`; unset: off. */
  resolvedCountsAsDone?: () => boolean;
  /**
   * Story 5 (FR-009): the plans of every team of the project, for the "not on any sprint board"
   * marker. Read with the context (cold load and slow cycle, never the fast one); the team store
   * keeps them an hour. Without it, or switched off, no marker.
   */
  boardVisibility?: {
    enabled: () => boolean;
    plans: (key: { org: string; project: string; projectId: string }) => Promise<TeamPlan[]>;
  };
  /**
   * 019 FR-011: the count of a whole sprint's work items per state category (Analytics, one request
   * per sprint). Throws `AnalyticsRefused` on 401/403: the store then counts with WIQL. Without it,
   * no counts.
   */
  sprintCounts?: (
    org: string,
    project: string,
    sprintPath: string,
    areas: readonly AreaValue[],
    /** The task-level types of the team backlogs, left out so the counts match the cards. */
    excludedTypes: readonly string[],
  ) => Promise<SprintCounts>;
  now?: () => number;
  /** The fetch shared by the windows of the project (006 T026); without it, each reads alone. */
  shared?: {
    fetch: Pick<SharedFetch, "run">;
    records: Pick<SharedRecords, "read" | "write">;
    intervals: () => { fastMs: number; slowMs: number };
    /** Another window's answer was used: the requests it saved, for the usage report. */
    onUsed?: () => void;
  };
}

const byId = (a: number, b: number) => a - b;
const union = (...lists: readonly (readonly number[])[]): number[] =>
  [...new Set(lists.flat())].sort(byId);

/**
 * The work items one list shows. The rows live in the data layer (036/FR-001), shared with the
 * other stores; this keeps only which ids the list holds, and how they were read.
 */
class ItemSet {
  private readonly ids: Set<number>;
  /** Read with their relations (not only the fields of a breadcrumb). */
  private readonly expanded: Set<number>;
  /** Asked for and not returned (deleted, another project, no access): not asked again until slow. */
  private readonly unreadable: Set<number>;

  /** `fresh`: a read of the whole list, which reads again what the layer holds (slow cycle, Refresh). */
  constructor(
    private readonly reader: Reader,
    private readonly now: () => number,
    private readonly fresh: boolean,
    from?: ItemSet,
  ) {
    this.ids = new Set(from?.ids);
    this.expanded = new Set(from?.expanded);
    this.unreadable = new Set(from?.unreadable);
  }

  private get c() {
    return this.reader.collections;
  }

  /** The rows the cards were built from last: a row another store changed since shows as a difference. */
  private built = new Map<number, WorkItemRow>();

  mark(): void {
    this.built = new Map();
    for (const id of this.ids) {
      const row = this.row(id);
      if (row) this.built.set(id, row);
    }
  }

  /** Whether a row the list shows is no longer the one the cards were built from (036). */
  differs(): boolean {
    for (const id of this.ids) if (this.row(id) !== this.built.get(id)) return true;
    return false;
  }

  private row(id: number) {
    return this.c.workItems.get(workItemKey(this.reader.org, id));
  }

  /** The items of the list, built from the rows now in the layer. */
  get items(): Map<number, WorkItem> {
    const out = new Map<number, WorkItem>();
    for (const id of this.ids) {
      const row = this.row(id);
      if (row) out.set(id, rowToItem(row));
    }
    return out;
  }

  /** The ids the list holds. */
  get shown(): ReadonlySet<number> {
    return this.ids;
  }

  get expandedIds(): number[] {
    return [...this.expanded].sort(byId);
  }

  held(id: number): { item: WorkItem; expanded: boolean } | undefined {
    const row = this.ids.has(id) ? this.row(id) : undefined;
    return row ? { item: rowToItem(row), expanded: this.expanded.has(id) } : undefined;
  }

  /**
   * Replaces the copy of an item the list holds (after a write): relations the answer lacks are
   * kept, and so is how the item was read. False when the list does not hold it.
   */
  replace(item: WorkItem): boolean {
    const old = this.ids.has(item.id) ? this.row(item.id) : undefined;
    if (!old) return false;
    this.c.applyAnswers([
      itemAnswer(item, this.now(), item.relations ?? old.relations, item.rev ?? old.rev),
    ]);
    return true;
  }

  /**
   * Adds an item the list did not hold (a task just created under a held parent, 012 US5); it is
   * not read with relations. Kept when the list already holds it.
   */
  add(item: WorkItem): void {
    if (this.ids.has(item.id)) return;
    this.c.applyAnswers([itemAnswer(item, this.now())]);
    this.ids.add(item.id);
  }

  /** For the shared record: the items without their rich text. */
  snapshot(meId: string, shape: string, mine: readonly number[]): ListSnapshot {
    return {
      meId,
      shape,
      mine: [...mine],
      items: [...this.items.values()].map(leanItem),
      expanded: this.expandedIds,
      unreadable: [...this.unreadable].sort(byId),
    };
  }

  /** Another window's list: its items are written to the layer by the rev rule (FR-002). */
  static fromSnapshot(reader: Reader, now: () => number, s: ListSnapshot): ItemSet {
    const set = new ItemSet(reader, now, false);
    const expanded = new Set(s.expanded);
    reader.collections.applyAnswers(
      s.items.map((w) =>
        itemAnswer(w, now(), expanded.has(w.id) ? (w.relations ?? []) : w.relations),
      ),
    );
    for (const w of s.items) set.ids.add(w.id);
    for (const id of s.expanded) set.expanded.add(id);
    for (const id of s.unreadable) set.unreadable.add(id);
    return set;
  }

  /** Reads the ids not read yet in that shape; `force` reads them again (they changed). */
  async fetch(ids: readonly number[], shape: BatchShape, force = false): Promise<void> {
    const relations = "expand" in shape;
    const wanted = force
      ? [...new Set(ids)]
      : ids.filter(
          (id) => !this.unreadable.has(id) && !(relations ? this.expanded : this.ids).has(id),
        );
    if (wanted.length === 0) return;
    await this.reader.want(wanted, "fields" in shape ? shape.fields : [], {
      relations,
      feature: FEATURE,
      force: force || this.fresh,
    });
    for (const id of wanted) {
      if (this.row(id)) {
        this.ids.add(id);
        if (relations) this.expanded.add(id);
        else this.expanded.delete(id);
      } else this.unreadable.add(id);
    }
  }

  /**
   * Everything a card shows besides my items, as in a cold load: parents (context cards, 004/FR-004),
   * children (FR-005), predecessors and duplicates (005), the other children of context cards, and
   * the ancestors one level per request (FR-008). Then drops what no card shows any more.
   */
  async complete(mine: readonly number[]): Promise<void> {
    const mineItems = () => {
      const items = this.items;
      return mine.flatMap((id) => items.get(id) ?? []);
    };
    const related = new Set<number>();
    for (const w of mineItems()) {
      const links = parseRelations(w.relations);
      const parent = parentOf(w);
      if (parent !== undefined) related.add(parent);
      for (const id of [...links.children, ...links.predecessors, ...links.duplicates])
        related.add(id);
      if (links.duplicateOf !== undefined) related.add(links.duplicateOf);
    }
    for (const id of mine) related.delete(id);
    await this.fetch([...related].sort(byId), { expand: "relations" });

    const mineSet = new Set(mine);
    const contextChildren = new Set<number>();
    const items = this.items;
    for (const w of mineItems()) {
      const parent = parentOf(w);
      const p = parent === undefined ? undefined : items.get(parent);
      if (p && !mineSet.has(p.id))
        for (const c of parseRelations(p.relations).children) contextChildren.add(c);
    }
    await this.fetch([...contextChildren].sort(byId), { expand: "relations" });

    this.prune([...mine, ...related, ...contextChildren]);
    for (let level = 0; level < MAX_ANCESTOR_LEVELS; level++) {
      const missing = missingAncestors(this.items).filter((id) => !this.unreadable.has(id));
      if (missing.length === 0) break;
      await this.fetch(missing, { fields: ANCESTOR_FIELDS });
    }
  }

  /** Keeps these items and their ancestors; the rest was shown by an older answer only. */
  private prune(keep: readonly number[]): void {
    const items = this.items;
    const kept = new Set<number>();
    const stack = [...keep];
    while (stack.length > 0) {
      const id = stack.pop()!;
      const w = items.get(id);
      if (kept.has(id) || !w) continue;
      kept.add(id);
      const parent = parentOf(w);
      if (parent !== undefined) stack.push(parent);
    }
    // Only this list lets go of them: the rows stay in the layer, other stores may show them.
    for (const id of this.ids) {
      if (kept.has(id)) continue;
      this.ids.delete(id);
      this.expanded.delete(id);
    }
  }
}

/** What the teams and the process give a list: the current sprints and how to read the items. */
interface ListContext {
  groups: SprintGroup[];
  process: ProcessModel;
  backlogs: Map<string, TeamBacklogModel | undefined>;
  /** The sprint paths: the "query shape" of the watermark (006 T007). */
  shape: string;
  /** Whole-sprint counts by lower-case sprint path; a sprint without an entry has none (II). */
  counts?: ReadonlyMap<string, SprintCounts>;
  /** Every project team's areas and sprints; undefined = not asked or not readable (silent). */
  plans?: TeamPlan[];
}

/** What the next cycle starts from: the last list that was read without failing. */
interface Basis {
  connection: Connection;
  me: Me;
  context: ListContext;
  items: ItemSet;
  mine: number[];
  /** The server time of the answer the items come from. */
  asOf: string;
  /** When the items were read, by this window or another (epoch ms, local clock). */
  writtenAt: number;
}

interface Outcome {
  state: MyWorkState;
  basis?: Basis;
  /** The server time of the answer; `fresh`: a full read, which starts the watermark again. */
  watermark?: { asOf: string; fresh: boolean };
}

type ListOutcome = Outcome & { basis: Basis; watermark: { asOf: string; fresh: boolean } };

type CycleKind = keyof typeof LIST_KINDS;

/** The types of the task level of the team backlogs, from the metadata only (002). */
const taskTypesOf = (backlogs: ReadonlyMap<string, TeamBacklogModel | undefined>): string[] => [
  ...new Set(
    [...backlogs.values()].flatMap((b) =>
      (b?.levels ?? []).filter((l) => l.kind === "task").flatMap((l) => l.types),
    ),
  ),
];

export class MyWorkStore {
  private current: MyWorkState = { kind: "idle" };
  private readonly changed = new Emitter<MyWorkState>();
  readonly onDidChange = this.changed.event;
  /** The state colors changed (014 T054): the same list with new colors; no new data. */
  private readonly recolors = new Emitter<void>();
  readonly onDidRecolor = this.recolors.event;
  private run = 0;
  private inFlight = 0;
  private basis: Basis | undefined;
  /** Analytics refused this session (401/403): sprint counts go straight to WIQL. */
  private analyticsRefused = false;
  private readonly watermarks = new Watermarks();

  constructor(private readonly deps: MyWorkDeps) {}

  get state(): MyWorkState {
    return this.current;
  }

  /** A load is running (the Refresh waits for its end to release the team data). */
  get loading(): boolean {
    return this.inFlight > 0;
  }

  private set(state: MyWorkState): void {
    this.current = this.recolored(state);
    this.changed.fire(this.current);
  }

  /** The state with the process colored by the setting as it is now (never a request). */
  private recolored(state: MyWorkState): MyWorkState {
    const recolor = this.deps.processes.recolor?.bind(this.deps.processes);
    if (!recolor || state.kind !== "ready") return state;
    const process = recolor(state.data.process);
    return process === state.data.process ? state : { ...state, data: { ...state.data, process } };
  }

  /**
   * The setting of the state colors changed: the list shown takes the new colors, with no request
   * and without `onDidChange` (its listeners read again: nothing here is new data). Later cycles
   * and loads in flight take them too, since every state goes through `set`.
   */
  recolor(): void {
    const next = this.recolored(this.current);
    if (next === this.current) return;
    this.current = next;
    this.recolors.fire();
  }

  /**
   * A work item the current list holds, for the details panel (012 R5): `expanded` tells whether it
   * was read with its relations. Undefined before a list, or when the list does not hold it.
   */
  heldItem(id: number): { item: WorkItem; expanded: boolean } | undefined {
    return this.basis?.items.held(id);
  }

  /**
   * An item was written by this window (012 US2): the list's copy is replaced and the cards are
   * built again, without a request. Nothing when the list does not hold the item. The next cycle
   * reads the change anyway (it is newer than the watermark), so nothing else is kept.
   */
  applyItem(item: WorkItem): void {
    const basis = this.basis;
    if (!basis || !basis.items.replace(item)) return;
    this.set(this.ready(basis).state);
  }

  /**
   * A child was created under `parent` by this window (012 US5): the list's copy of the parent
   * takes its new relation and the child joins the list, so the parent's task rows show it at
   * once, without a request. Nothing when the list does not hold the parent.
   */
  applyChild(parent: WorkItem, child: WorkItem): void {
    const basis = this.basis;
    if (!basis || !basis.items.held(parent.id)) return;
    basis.items.add(child);
    basis.items.replace(parent);
    this.set(this.ready(basis).state);
  }

  /** Nothing to load: the connection is not ready. */
  reset(): void {
    this.run++;
    this.basis = undefined;
    this.watermarks.reset();
    this.set({ kind: "idle" });
  }

  /**
   * Loads the list again in full. Later calls win; a failure keeps the last list, marked stale.
   * `force` (the Refresh command, 006 story 1.3) reads even when another window just did.
   */
  async refresh(
    connection: Connection,
    me: Me,
    options: { force?: boolean } = {},
  ): Promise<MyWorkState> {
    return this.runLoad(connection, () => this.full(connection, me, options.force ?? false));
  }

  /** Another window wrote a newer list (the watcher, 006 FR-017): show it now. */
  adopt(record: SharedRecord<unknown>): void {
    const basis = this.basis;
    if (!basis || this.inFlight > 0 || record.writtenAt <= basis.writtenAt) return;
    const { org, project } = basis.connection;
    if (
      record.org.toLowerCase() !== org.toLowerCase() ||
      record.project.toLowerCase() !== project.toLowerCase() ||
      !snapshotFor(basis.me.id, basis.context.shape)(record.answer)
    )
      return;
    this.run++;
    this.commit(
      this.fromRecord(basis.connection, basis.me, basis.context, {
        answer: record.answer,
        asOf: record.asOf ?? "",
        writtenAt: record.writtenAt,
      }),
    );
  }

  /**
   * A fast or slow cycle of the schedule (006 FR-007). Does nothing before a first list, or while
   * another load runs (it would answer the same question); without a watermark it reads in full.
   */
  async cycle(kind: "fast" | "slow"): Promise<MyWorkState> {
    const basis = this.basis;
    if (!basis || this.inFlight > 0) return this.current;
    return this.runLoad(basis.connection, () =>
      kind === "fast" ? this.fast(basis) : this.slow(basis),
    );
  }

  private async runLoad(
    connection: Connection,
    load: () => Promise<Outcome>,
  ): Promise<MyWorkState> {
    const run = ++this.run;
    const previous = this.current.kind === "ready" ? this.current : undefined;
    if (!previous) this.set({ kind: "loading" });
    this.inFlight++;
    try {
      const next = await withFeature(FEATURE, load);
      // Only the run that wins moves the watermark: a dropped answer's asOf would skip changes.
      if (run === this.run) this.commit(next);
    } catch (e) {
      if (run !== this.run) return this.current;
      const message = isAzdoError(e) ? e.message : e instanceof Error ? e.message : String(e);
      if (previous && previous.data.connection.projectId === connection.projectId) {
        const since = previous.stale?.since ?? (this.deps.now ?? Date.now)();
        this.set({ kind: "ready", data: previous.data, stale: { since, message } });
      } else {
        this.basis = undefined;
        this.set({ kind: "error", message });
      }
    } finally {
      this.inFlight--;
    }
    return this.current;
  }

  private watching: { org: string; dispose(): void } | undefined;

  /**
   * The cards follow the rows (036): a row of the list changed by another store (Details' write,
   * the team load) draws the list again once per microtask, with no request.
   */
  private watch(basis: Basis | undefined): void {
    const org = basis?.connection.org;
    if (this.watching?.org === org) return;
    this.watching?.dispose();
    this.watching = undefined;
    if (!basis || org === undefined) return;
    const sub = watchWorkItems(
      this.readerFor(basis.connection),
      () => {
        const b = this.basis;
        if (!b || this.inFlight > 0 || !b.items.differs()) return;
        this.set(this.ready(b).state);
      },
      () => this.basis?.items.shown,
    );
    this.watching = { org, dispose: () => sub.dispose() };
  }

  dispose(): void {
    this.usedIn?.release("myWork");
    this.usedIn = undefined;
    this.watching?.dispose();
    this.watching = undefined;
    this.changed.dispose();
    this.recolors.dispose();
  }

  private usedIn: { release(owner: string): void } | undefined;

  private commit(next: Outcome): void {
    if (next.basis) {
      const layer = this.readerFor(next.basis.connection).layer;
      layer.use("myWork", next.basis.items.shown);
      this.usedIn = layer;
    }
    this.basis = next.basis;
    this.watch(next.basis);
    if (!next.basis || next.watermark?.fresh) this.watermarks.reset();
    if (next.basis && next.watermark?.asOf)
      this.watermarks.record(next.basis.context.shape, next.watermark.asOf);
    this.set(next.state);
  }

  private async context(connection: Connection): Promise<ListContext | MyWorkState> {
    const { org, project, projectId, templateTypeId } = connection;
    const key = { org, project, projectId };
    const refs = await this.deps.teams.followedTeams(key, this.deps.followed(org, project));
    if (refs.length === 0) return { kind: "noTeam", project };
    const mineIds = new Set((await this.deps.teams.myTeams(key)).map((t) => t.id));
    const loaded = await Promise.all(
      refs.map((r) => this.deps.teams.team(key, r, mineIds.has(r.id))),
    );
    const teams: Team[] = loaded.map((l) => l.team);
    const groups = groupCurrentSprints(teams);
    if (groups.length === 0) return { kind: "noSprint", teams: teams.map((t) => t.name) };

    const projectRef = { org, project, templateTypeId };
    const process = await this.deps.processes.processModel(projectRef);
    const backlogs = new Map<string, TeamBacklogModel | undefined>();
    await Promise.all(
      loaded.map(async (l) =>
        backlogs.set(
          l.team.id,
          await this.deps.processes.teamBacklog(projectRef, l.team.id, l.settings),
        ),
      ),
    );
    const shape = groups
      .map((g) => g.sprint.path.toLowerCase())
      .sort()
      .join("\n");
    const plans = await this.boardPlans(key);
    const counts = await this.sprintCountsOf(connection, groups, process, taskTypesOf(backlogs));
    return {
      groups,
      process,
      backlogs,
      shape,
      ...(plans ? { plans } : {}),
      ...(counts ? { counts } : {}),
    };
  }

  /**
   * One Analytics request per shown sprint. A 401/403 (remembered for the session) gives three WIQL
   * counts per sprint instead; any other Analytics failure (404, 5xx, network, an answer that is
   * not JSON) gives them for that sprint on this refresh only, Analytics is asked again on the next.
   * A sprint whose WIQL counts fail has none: silent (constitution II).
   */
  private async sprintCountsOf(
    connection: Connection,
    groups: readonly SprintGroup[],
    process: ProcessModel,
    excluded: readonly string[],
  ): Promise<Map<string, SprintCounts> | undefined> {
    const count = this.deps.sprintCounts;
    if (!count) return undefined;
    const { org, project } = connection;
    const resolvedDone = this.deps.resolvedCountsAsDone?.() === true;
    const out = new Map<string, SprintCounts>();
    await Promise.all(
      groups.map(async (g) => {
        const areas = g.teams.flatMap((t) => t.areas);
        const key = g.sprint.path.toLowerCase();
        const done = (c: SprintCounts | undefined) => c && out.set(key, c);
        if (!this.analyticsRefused) {
          try {
            return done(
              foldCounts(await count(org, project, g.sprint.path, areas, excluded), resolvedDone),
            );
          } catch (e) {
            // Only a refusal is remembered; any other failure falls back for this refresh only.
            if (e instanceof AnalyticsRefused) this.analyticsRefused = true;
          }
        }
        done(
          await this.wiqlCounts(connection, g.sprint.path, areas, process, resolvedDone, excluded),
        );
      }),
    );
    return out;
  }

  /**
   * The bar shows three groups: not started (Proposed), in progress, done. Resolved goes with done
   * when `resolvedCountsAsDone` is on, else with in progress. One WIQL per group; count = ids.
   */
  private async wiqlCounts(
    connection: Connection,
    sprintPath: string,
    areas: readonly AreaValue[],
    process: ProcessModel,
    resolvedDone: boolean,
    excluded: readonly string[],
  ): Promise<SprintCounts | undefined> {
    const groups: [StateCategory, StateCategory[]][] = [
      ["Proposed", ["Proposed"]],
      ["InProgress", resolvedDone ? ["InProgress"] : ["InProgress", "Resolved"]],
      ["Completed", resolvedDone ? ["Completed", "Resolved"] : ["Completed"]],
    ];
    try {
      const byCategory: SprintCounts["byCategory"] = {};
      for (const [key, categories] of groups) {
        const states = [
          ...new Set(
            process.types.flatMap((t) =>
              t.states.filter((s) => categories.includes(s.category)).map((s) => s.name),
            ),
          ),
        ];
        if (states.length === 0) continue;
        const wiql = sprintCountQuery(sprintPath, areas, states, excluded);
        const a = await this.deps.query(connection.org, connection.project, wiql, {});
        byCategory[key] = a.ids.length;
      }
      return { byCategory, total: Object.values(byCategory).reduce((n, v) => n + v, 0) };
    } catch {
      return undefined;
    }
  }

  private async boardPlans(key: {
    org: string;
    project: string;
    projectId: string;
  }): Promise<TeamPlan[] | undefined> {
    const bv = this.deps.boardVisibility;
    if (!bv?.enabled()) return undefined;
    // Unknown means silent (constitution II): a failed read shows no marker, never an error.
    return bv.plans(key).catch(() => undefined);
  }

  private async queryMine(
    connection: Connection,
    context: ListContext,
    changedSince?: string,
  ): Promise<WiqlAnswer> {
    const options = changedSince !== undefined ? { changedSince } : {};
    const wiql = myWorkQuery(
      context.groups.map((g) => g.sprint.path),
      options,
    );
    if (!wiql) return { ids: [], asOf: "" };
    return this.deps.query(connection.org, connection.project, wiql, {
      timePrecision: needsTimePrecision(options),
    });
  }

  private readers = new Map<string, Reader>();

  private readerFor(connection: Connection): Reader {
    const { org } = connection;
    if (this.deps.reader) return this.deps.reader(org);
    let r = this.readers.get(org);
    if (!r) {
      const read = this.deps.read!;
      this.readers.set(org, (r = readerOver(org, read, this.deps.now)));
    }
    return r;
  }

  private newSet(connection: Connection, fresh: boolean, from?: ItemSet): ItemSet {
    return new ItemSet(this.readerFor(connection), this.deps.now ?? Date.now, fresh, from);
  }

  /** The cold load, and the Refresh command (006 story 1.3). */
  private async full(connection: Connection, me: Me, force: boolean): Promise<Outcome> {
    const context = await this.context(connection);
    if (!("shape" in context)) return { state: context };
    // A cold start may use a list another window read less than a fast interval ago.
    return this.viaShared(
      connection,
      me,
      context,
      force ? "slow" : "fast",
      { force, full: true },
      () => this.fromScratch(connection, me, context, []),
    );
  }

  /** Reads my items (and `alsoExpand`, with relations) into a new set, then what the cards show. */
  private async fromScratch(
    connection: Connection,
    me: Me,
    context: ListContext,
    alsoExpand: readonly number[],
  ): Promise<ListOutcome> {
    const answer = await this.queryMine(connection, context);
    const items = this.newSet(connection, true);
    await items.fetch(union(answer.ids, alsoExpand), { expand: "relations" });
    await items.complete(answer.ids);
    return this.ready(
      { connection, me, context, items, mine: answer.ids, asOf: answer.asOf, writtenAt: 0 },
      true,
    );
  }

  private fast(basis: Basis): Promise<Outcome> {
    return this.viaShared(
      basis.connection,
      basis.me,
      basis.context,
      "fast",
      { basis },
      async () => {
        // A record too old to use may still be newer than this list: start from it and its asOf.
        const newer = await this.newerRecord(basis);
        return newer ? this.ownFast(newer, newer.asOf) : this.ownFast(basis);
      },
    );
  }

  private async newerRecord(basis: Basis): Promise<Basis | undefined> {
    const shared = this.deps.shared;
    if (!shared) return undefined;
    const { connection, me, context } = basis;
    const r = await shared.records
      .read(connection.org, connection.project, LIST_KINDS.fast, snapshotFor(me.id, context.shape))
      .catch(() => undefined);
    if (!r?.asOf || r.writtenAt <= basis.writtenAt) return undefined;
    return this.fromRecord(connection, me, context, { ...r, asOf: r.asOf }).basis;
  }

  private async ownFast(
    basis: Basis,
    since = this.watermarks.get(basis.context.shape),
  ): Promise<ListOutcome> {
    const { connection, me, context } = basis;
    if (since === undefined) return this.fromScratch(connection, me, context, []);
    const answer = await this.queryMine(connection, context, since);
    if (answer.ids.length >= WIQL_CAP) return this.fromScratch(connection, me, context, []);
    const mine = union(basis.mine, answer.ids);
    const next = { ...basis, mine, asOf: answer.asOf };
    if (answer.ids.length === 0) return this.ready(next); // 1 request
    const items = this.newSet(connection, false, basis.items);
    await items.fetch(answer.ids, { expand: "relations" }, true);
    await items.complete(mine);
    return this.ready({ ...next, items });
  }

  private async slow(basis: Basis): Promise<Outcome> {
    const context = await this.context(basis.connection);
    if (!("shape" in context)) return { state: context };
    const same = context.shape === basis.context.shape;
    // Every item a card showed is read again with its relations, in the same batch as mine.
    const shown = same ? basis.items.expandedIds : [];
    return this.viaShared(
      basis.connection,
      basis.me,
      context,
      "slow",
      { full: true, ...(same ? { basis } : {}) },
      () => this.fromScratch(basis.connection, basis.me, context, shown),
    );
  }

  /**
   * Runs `own` through the shared fetch, or uses the record of another window. A record not newer
   * than `basis` changes nothing; a full read also refreshes the record of the other cycle, so a
   * window does not read fast what another has just read in full.
   */
  private async viaShared(
    connection: Connection,
    me: Me,
    context: ListContext,
    kind: CycleKind,
    o: { force?: boolean; full?: boolean; basis?: Basis },
    own: () => Promise<ListOutcome>,
  ): Promise<Outcome> {
    const shared = this.deps.shared;
    const now = this.deps.now ?? Date.now;
    if (!shared) {
      const outcome = await own();
      outcome.basis.writtenAt = now();
      return outcome;
    }
    const { org, project } = connection;
    const { fastMs, slowMs } = shared.intervals();
    let outcome: ListOutcome | undefined;
    const got = await shared.fetch.run<ListSnapshot>({
      org,
      project,
      kind: LIST_KINDS[kind],
      intervalMs: (kind === "fast" ? fastMs : slowMs) * DUE_AT,
      ...(o.force ? { force: true } : {}),
      valid: snapshotFor(me.id, context.shape),
      fetch: async () => {
        outcome = await own();
        const b = outcome.basis;
        return { answer: b.items.snapshot(me.id, context.shape, b.mine), asOf: b.asOf };
      },
    });
    if (got.source === "fetched" && outcome) {
      outcome.basis.writtenAt = got.writtenAt;
      if (o.full) {
        const other = LIST_KINDS[kind === "fast" ? "slow" : "fast"];
        void shared.records
          .write({
            org,
            project,
            kind: other,
            writtenAt: got.writtenAt,
            answer: got.answer,
            asOf: got.asOf ?? "",
          })
          .catch(() => undefined);
      }
      return outcome;
    }
    shared.onUsed?.();
    if (o.basis && got.writtenAt <= o.basis.writtenAt) return this.ready(o.basis);
    return this.fromRecord(connection, me, context, {
      answer: got.answer,
      asOf: got.asOf ?? "",
      writtenAt: got.writtenAt,
    });
  }

  /** The list of another window's record; its asOf is this window's watermark from now on (T007). */
  private fromRecord(
    connection: Connection,
    me: Me,
    context: ListContext,
    r: { answer: ListSnapshot; asOf: string; writtenAt: number },
  ): ListOutcome {
    const items = ItemSet.fromSnapshot(
      this.readerFor(connection),
      this.deps.now ?? Date.now,
      r.answer,
    );
    return this.ready(
      { connection, me, context, items, mine: r.answer.mine, asOf: r.asOf, writtenAt: r.writtenAt },
      true,
    );
  }

  private ready(basis: Basis, fresh = false): ListOutcome {
    const asOf = basis.asOf;
    // The list's query is held in the layer as ids and the answer's time (036/FR-004).
    const { org, project } = basis.connection;
    this.readerFor(basis.connection).collections.applyQueries([
      {
        key: `my-work:${org}:${project}:${basis.me.id}:${basis.context.shape}`,
        ids: basis.mine,
        asOf,
      },
    ]);
    basis.items.mark();
    const { groups, process, backlogs, plans, counts } = basis.context;
    const list = buildList({
      meId: basis.me.id,
      mine: basis.mine,
      items: basis.items.items,
      groups,
      backlogs,
      process,
      doneForDependencies: this.deps.doneForDependencies(),
      resolvedCountsAsDone: this.deps.resolvedCountsAsDone?.() === true,
      ...(plans
        ? {
            boardMarker: (w: WorkItem, g: SprintGroup) =>
              boardMarker(
                str(w, "System.AreaPath"),
                str(w, "System.IterationPath"),
                g.sprint.name,
                plans,
              ),
          }
        : {}),
    });
    return {
      basis,
      watermark: { asOf, fresh },
      state: {
        kind: "ready",
        data: {
          list,
          groups,
          process,
          asOf,
          loadedAt: (this.deps.now ?? Date.now)(),
          taskTypes: taskTypesOf(backlogs),
          backlogs,
          ...(counts ? { sprintCounts: counts } : {}),
          me: basis.me,
          connection: basis.connection,
        },
      },
    };
  }
}
