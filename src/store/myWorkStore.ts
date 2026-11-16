import type { BatchItem, BatchShape } from "../azdo/batch";
import type { WiqlAnswer } from "../azdo/endpoints/wiql";
import { isAzdoError } from "../azdo/errors";
import { withFeature } from "../azdo/feature";
import type { StateCategory } from "../core/answers";
import { Emitter } from "../core/emitter";
import { parseRelations } from "../core/links/parseRelations";
import { missingAncestors } from "../core/myWork/breadcrumbs";
import { buildList } from "../core/myWork/buildList";
import { parentOf } from "../core/myWork/fields";
import type { MyWorkList, WorkItem } from "../core/myWork/model";
import { myWorkQuery, needsTimePrecision } from "../core/myWork/query";
import { Watermarks } from "../core/freshness/watermark";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import { groupCurrentSprints } from "../core/sprints/group";
import type { SprintGroup, Team } from "../core/sprints/model";
import type { ProcessStore } from "./processStore";
import type { Connection, Me } from "./connectionStore";
import type { TeamStore } from "./teamStore";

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

const FEATURE = "sprint list";
/** Breadcrumbs stop after this many levels of parents (a cycle or a very deep tree). */
const MAX_ANCESTOR_LEVELS = 8;
const ANCESTOR_FIELDS = ["System.Title", "System.WorkItemType", "System.State", "System.Parent"];
/**
 * The most ids a WIQL answer holds. Not verified (constitution V): taken from the documentation.
 * A "changed since" answer that reaches it may have lost ids: read everything again instead.
 */
export const WIQL_CAP = 20_000;

export interface MyWorkData {
  list: MyWorkList;
  groups: SprintGroup[];
  process: ProcessModel;
  /** Server time of the query answer: the watermark of 006. */
  asOf: string;
  /** When this list was loaded (epoch ms): "Last refreshed" of the stale banner. */
  loadedAt: number;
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
  processes: Pick<ProcessStore, "processModel" | "teamBacklog">;
  query: (
    org: string,
    project: string,
    wiql: string,
    options: { timePrecision?: boolean },
  ) => Promise<WiqlAnswer>;
  read: (org: string, ids: readonly number[], shape: BatchShape) => Promise<BatchItem[]>;
  /** The team names saved for this project (003/FR-002), undefined = my teams. */
  followed: (org: string, project: string) => readonly string[] | undefined;
  doneForDependencies: () => readonly StateCategory[];
  now?: () => number;
}

const toItem = (b: BatchItem): WorkItem => ({
  id: b.id,
  rev: b.rev,
  fields: b.fields,
  ...(b.relations ? { relations: b.relations } : {}),
});

const byId = (a: number, b: number) => a - b;
const union = (...lists: readonly (readonly number[])[]): number[] =>
  [...new Set(lists.flat())].sort(byId);

/** The work items read for one list, kept between cycles so a fast one reads only what changed. */
class ItemSet {
  readonly items: Map<number, WorkItem>;
  /** Read with their relations (not only the fields of a breadcrumb). */
  private readonly expanded: Set<number>;
  /** Asked for and not returned (deleted, another project, no access): not asked again until slow. */
  private readonly unreadable: Set<number>;

  constructor(
    private readonly read: (ids: readonly number[], shape: BatchShape) => Promise<BatchItem[]>,
    from?: ItemSet,
  ) {
    this.items = new Map(from?.items);
    this.expanded = new Set(from?.expanded);
    this.unreadable = new Set(from?.unreadable);
  }

  get expandedIds(): number[] {
    return [...this.expanded].sort(byId);
  }

  /** Reads the ids not read yet in that shape; `force` reads them again (they changed). */
  async fetch(ids: readonly number[], shape: BatchShape, force = false): Promise<void> {
    const relations = "expand" in shape;
    const wanted = force
      ? [...new Set(ids)]
      : ids.filter(
          (id) => !this.unreadable.has(id) && !(relations ? this.expanded : this.items).has(id),
        );
    if (wanted.length === 0) return;
    const got = new Set<number>();
    for (const b of await this.read(wanted, shape)) {
      got.add(b.id);
      this.items.set(b.id, toItem(b));
      if (relations) this.expanded.add(b.id);
      else this.expanded.delete(b.id);
    }
    for (const id of wanted) if (!got.has(id)) this.unreadable.add(id);
  }

  /**
   * Everything a card shows besides my items, as in a cold load: parents (context cards, 004/FR-004),
   * children (FR-005), predecessors and duplicates (005), the other children of context cards, and
   * the ancestors one level per request (FR-008). Then drops what no card shows any more.
   */
  async complete(mine: readonly number[]): Promise<void> {
    const mineItems = () => mine.flatMap((id) => this.items.get(id) ?? []);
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
    for (const w of mineItems()) {
      const parent = parentOf(w);
      const p = parent === undefined ? undefined : this.items.get(parent);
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
    const kept = new Set<number>();
    const stack = [...keep];
    while (stack.length > 0) {
      const id = stack.pop()!;
      const w = this.items.get(id);
      if (kept.has(id) || !w) continue;
      kept.add(id);
      const parent = parentOf(w);
      if (parent !== undefined) stack.push(parent);
    }
    for (const id of this.items.keys()) {
      if (kept.has(id)) continue;
      this.items.delete(id);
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
}

/** What the next cycle starts from: the last list that was read without failing. */
interface Basis {
  connection: Connection;
  me: Me;
  context: ListContext;
  items: ItemSet;
  mine: number[];
}

interface Outcome {
  state: MyWorkState;
  basis?: Basis;
  /** The server time of the answer; `fresh`: a full read, which starts the watermark again. */
  watermark?: { asOf: string; fresh: boolean };
}

export class MyWorkStore {
  private current: MyWorkState = { kind: "idle" };
  private readonly changed = new Emitter<MyWorkState>();
  readonly onDidChange = this.changed.event;
  private run = 0;
  private inFlight = 0;
  private basis: Basis | undefined;
  private readonly watermarks = new Watermarks();

  constructor(private readonly deps: MyWorkDeps) {}

  get state(): MyWorkState {
    return this.current;
  }

  private set(state: MyWorkState): void {
    this.current = state;
    this.changed.fire(state);
  }

  /** Nothing to load: the connection is not ready. */
  reset(): void {
    this.run++;
    this.basis = undefined;
    this.watermarks.reset();
    this.set({ kind: "idle" });
  }

  /** Loads the list again in full. Later calls win; a failure keeps the last list, marked stale. */
  async refresh(connection: Connection, me: Me): Promise<MyWorkState> {
    return this.runLoad(connection, () => this.full(connection, me));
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
      if (run === this.run) {
        this.basis = next.basis;
        if (!next.basis || next.watermark?.fresh) this.watermarks.reset();
        if (next.basis && next.watermark?.asOf)
          this.watermarks.record(next.basis.context.shape, next.watermark.asOf);
        this.set(next.state);
      }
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
    return { groups, process, backlogs, shape };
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

  private readerFor(connection: Connection) {
    return (ids: readonly number[], shape: BatchShape) =>
      this.deps.read(connection.org, ids, shape);
  }

  /** The cold load, and the Refresh command (006 story 1.3). */
  private async full(connection: Connection, me: Me): Promise<Outcome> {
    const context = await this.context(connection);
    if (!("shape" in context)) return { state: context };
    return this.fromScratch(connection, me, context, []);
  }

  /** Reads my items (and `alsoExpand`, with relations) into a new set, then what the cards show. */
  private async fromScratch(
    connection: Connection,
    me: Me,
    context: ListContext,
    alsoExpand: readonly number[],
  ): Promise<Outcome> {
    const answer = await this.queryMine(connection, context);
    const items = new ItemSet(this.readerFor(connection));
    await items.fetch(union(answer.ids, alsoExpand), { expand: "relations" });
    await items.complete(answer.ids);
    return this.ready({ connection, me, context, items, mine: answer.ids }, answer.asOf, true);
  }

  private async fast(basis: Basis): Promise<Outcome> {
    const since = this.watermarks.get(basis.context.shape);
    if (since === undefined) return this.full(basis.connection, basis.me);
    const answer = await this.queryMine(basis.connection, basis.context, since);
    if (answer.ids.length >= WIQL_CAP) return this.full(basis.connection, basis.me);
    const mine = union(basis.mine, answer.ids);
    if (answer.ids.length === 0) return this.ready({ ...basis, mine }, answer.asOf); // 1 request
    const items = new ItemSet(this.readerFor(basis.connection), basis.items);
    await items.fetch(answer.ids, { expand: "relations" }, true);
    await items.complete(mine);
    return this.ready({ ...basis, items, mine }, answer.asOf);
  }

  private async slow(basis: Basis): Promise<Outcome> {
    const context = await this.context(basis.connection);
    if (!("shape" in context)) return { state: context };
    // Every item a card showed is read again with its relations, in the same batch as mine.
    const shown = context.shape === basis.context.shape ? basis.items.expandedIds : [];
    return this.fromScratch(basis.connection, basis.me, context, shown);
  }

  private ready(basis: Basis, asOf: string, fresh = false): Outcome {
    const { groups, process, backlogs } = basis.context;
    const list = buildList({
      meId: basis.me.id,
      mine: basis.mine,
      items: basis.items.items,
      groups,
      backlogs,
      process,
      doneForDependencies: this.deps.doneForDependencies(),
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
          me: basis.me,
          connection: basis.connection,
        },
      },
    };
  }
}
