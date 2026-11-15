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
import { myWorkQuery } from "../core/myWork/query";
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

const FEATURE = "sprint list";
/** Breadcrumbs stop after this many levels of parents (a cycle or a very deep tree). */
const MAX_ANCESTOR_LEVELS = 8;
const ANCESTOR_FIELDS = ["System.Title", "System.WorkItemType", "System.State", "System.Parent"];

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
  query: (org: string, project: string, wiql: string) => Promise<WiqlAnswer>;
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

export class MyWorkStore {
  private current: MyWorkState = { kind: "idle" };
  private readonly changed = new Emitter<MyWorkState>();
  readonly onDidChange = this.changed.event;
  private run = 0;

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
    this.set({ kind: "idle" });
  }

  /** Loads the list again. Later calls win; a failure keeps the last list, marked stale. */
  async refresh(connection: Connection, me: Me): Promise<MyWorkState> {
    const run = ++this.run;
    const previous = this.current.kind === "ready" ? this.current : undefined;
    if (!previous) this.set({ kind: "loading" });
    try {
      const next = await withFeature(FEATURE, () => this.load(connection, me));
      if (run === this.run) this.set(next);
    } catch (e) {
      if (run !== this.run) return this.current;
      const message = isAzdoError(e) ? e.message : e instanceof Error ? e.message : String(e);
      if (previous && previous.data.connection.projectId === connection.projectId) {
        const since = previous.stale?.since ?? (this.deps.now ?? Date.now)();
        this.set({ kind: "ready", data: previous.data, stale: { since, message } });
      } else {
        this.set({ kind: "error", message });
      }
    }
    return this.current;
  }

  private async load(connection: Connection, me: Me): Promise<MyWorkState> {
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

    const wiql = myWorkQuery(groups.map((g) => g.sprint.path));
    const answer = wiql ? await this.deps.query(org, project, wiql) : { ids: [], asOf: "" };
    const items = new Map<number, WorkItem>();
    const readInto = async (ids: readonly number[], shape: BatchShape) => {
      const wanted = ids.filter((id) => !items.has(id));
      if (wanted.length === 0) return;
      for (const b of await this.deps.read(org, wanted, shape)) items.set(b.id, toItem(b));
    };

    // 1. My items, with relations.
    await readInto(answer.ids, { expand: "relations" });
    // 2. Everything a card shows that is not mine: parents (context cards, 004/FR-004), children
    //    (all tasks of a card, FR-005), predecessors and duplicates (005). With relations, so a
    //    context card lists all of its children and a task row its own children.
    const related = new Set<number>();
    for (const w of items.values()) {
      const links = parseRelations(w.relations);
      const parent = parentOf(w);
      if (parent !== undefined) related.add(parent);
      for (const id of [...links.children, ...links.predecessors, ...links.duplicates])
        related.add(id);
      if (links.duplicateOf !== undefined) related.add(links.duplicateOf);
    }
    await readInto(
      [...related].sort((a, b) => a - b),
      { expand: "relations" },
    );
    // 3. The other children of context cards: another person's item with my task inside.
    const mine = new Set(answer.ids);
    const contextChildren = new Set<number>();
    for (const id of answer.ids) {
      const parent = items.get(id) && parentOf(items.get(id)!);
      const p = parent === undefined ? undefined : items.get(parent);
      if (p && !mine.has(p.id))
        for (const c of parseRelations(p.relations).children) contextChildren.add(c);
    }
    await readInto(
      [...contextChildren].sort((a, b) => a - b),
      { expand: "relations" },
    );
    // 4. The ancestors, one level per request (FR-008).
    for (let level = 0; level < MAX_ANCESTOR_LEVELS; level++) {
      const missing = missingAncestors(items);
      if (missing.length === 0) break;
      const before = items.size;
      await readInto(missing, { fields: ANCESTOR_FIELDS });
      if (items.size === before) break; // the rest cannot be read: breadcrumbs stop there
    }

    const list = buildList({
      meId: me.id,
      mine: answer.ids,
      items,
      groups,
      backlogs,
      process,
      doneForDependencies: this.deps.doneForDependencies(),
    });
    return {
      kind: "ready",
      data: {
        list,
        groups,
        process,
        asOf: answer.asOf,
        loadedAt: (this.deps.now ?? Date.now)(),
        me,
        connection,
      },
    };
  }
}
