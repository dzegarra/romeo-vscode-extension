import { queryIds } from "../azdo/endpoints/wiql";
import {
  iterationTree,
  linksChangedSince,
  type IterationNode as TreeNode,
} from "../azdo/endpoints/wit";
import { diskKey, type DiskCache } from "../azdo/diskCache";
import { readWorkItems } from "../azdo/batch";
import { currentFeature, withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import { Emitter } from "../core/emitter";
import type { WorkItem } from "../core/myWork/model";
import type { TeamBacklogModel } from "../core/process/model";
import type { TeamRef } from "../azdo/endpoints/teams";
import { buildCadences, type Cadence } from "../core/planner/cadences";
import type { Overrides } from "../core/planner/colours";
import { dayOfDate, type Day } from "../core/planner/dates";
import {
  buildLevels,
  plannerLevelOfType,
  type LevelChoice,
  type PlannerLevels,
} from "../core/planner/levels";
import { buildPlannerModel, type PlannerModel, type PlannerTeam } from "../core/planner/model";
import {
  buildChangedSinceQuery,
  buildPlannerQuery,
  narrowToIds,
  removedStates,
  type TeamFieldArea,
} from "../core/planner/query";
import {
  defaultRelease,
  releaseNodes,
  sprintsInRelease,
  toIterationTree,
  toTeamSprints,
  type Release,
  type ReleaseNode,
  type TeamSprint,
} from "../core/planner/release";
import { toPlanSnapshot } from "../core/planner/snapshot";
import type { PlanSnapshot } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import { TtlCache } from "./cache";
import type { ProcessStore } from "./processStore";
import type { TeamStore } from "./teamStore";
import type { Storage } from "./timelineStore";

// The Release planner's data (032, FR-015): the iteration tree and the planner teams' metadata
// (cached, 003/002), one WIQL, a revision read of its ids (batches of 200), a full read only of the
// items whose revision is not on disk, then the parents (and, later, the link ends) in batch. Refresh
// on return asks what changed since the read (API-WI-7) and reloads only when it touches the plan.
// Nothing is read while the panel is hidden. The release and the page options live in `workspaceState`.
// A failed load keeps the last plan and says so (II); a team that cannot be read is left out, with a line.

const FEATURE = "releasePlanner";
const HOUR_MS = 60 * 60 * 1000;
export const RELEASE_KEY = "romeo-azdo.planner.release";
export const OPTIONS_KEY = "romeo-azdo.planner.options";
/** Rounds of parents read above the scope: item, card, group, one more level of a portfolio. */
const PARENT_ROUNDS = 5;

/** What a read of the item asks for before the revision is known: the paths that can change without one. */
const FRESH_FIELDS = ["System.IterationPath", "System.AreaPath"];
const ITEM_FIELDS = [
  "System.Title",
  "System.WorkItemType",
  "System.State",
  "System.IterationPath",
  "System.AreaPath",
  "System.Parent",
];

/** The `romeo-azdo.planner.*` settings the store reads, on every load. */
export interface PlannerSettings {
  teams: readonly string[];
  release: string;
  epicColours: Overrides;
  hideTitlePrefixes: boolean;
  refreshOnReturn: boolean;
}

/** The page options kept per workspace (PLANNER-185); a missing one takes the setting's value. */
export interface PlannerOptions {
  levels?: LevelChoice;
  colourByEpic: boolean;
  hideTitlePrefixes: boolean;
  refreshOnReturn: boolean;
}

/** PLANNER-191: a team left out of the plan, and why. */
export interface UnreadTeam {
  team: string;
  reason: string;
}

export interface LoadedPlan {
  /** Undefined: no release could be chosen (no planner team has a dated sprint under a node). */
  release?: Release;
  /** The menu of releases (nodes holding planner sprints). */
  releases: ReleaseNode[];
  levels: PlannerLevels;
  model: PlannerModel;
  cadences: Cadence[];
  /** The teams drawn, in order. */
  teams: string[];
  /** Epic ids to colours the user chose (setting). */
  epicColours: Overrides;
  /** The plan for the page. */
  snapshot: PlanSnapshot;
}

export interface PlannerState {
  /** A load is running (the page shows the loading state over the last plan). */
  loading: boolean;
  plan?: LoadedPlan;
  /** The last load failed: the message, shown with the last plan kept. */
  error?: string;
  unread: UnreadTeam[];
}

export type PlannerChange = { kind: "state" } | { kind: "options" };

export interface PlannerDeps {
  gateway: Gateway;
  teams: Pick<TeamStore, "allTeams" | "myTeams" | "team">;
  process: Pick<ProcessStore, "processModel" | "teamBacklog">;
  /** The ready connection; undefined: signed out. */
  connection: () => Connection | undefined;
  settings: () => PlannerSettings;
  /** `romeo-azdo.teams.followed`: the planner teams when `planner.teams` is empty and it is set. */
  followed: () => readonly string[] | undefined;
  /** `workspaceState`. */
  storage: Storage;
  disk?: Pick<DiskCache, "readManyThrough">;
  now?: () => number;
  today?: () => Day;
}

interface Watch {
  planQuery: string | undefined;
  types: string[];
  since: string;
  /** Every id the plan holds, scope and outside. */
  ids: ReadonlySet<number>;
  scope: ReadonlySet<number>;
}

const typeOf = (w: WorkItem): string => {
  const t = w.fields["System.WorkItemType"];
  return typeof t === "string" ? t : "";
};
const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class PlannerStore {
  private readonly changed = new Emitter<PlannerChange>();
  readonly onDidChange = this.changed.event;
  private readonly tree: TtlCache<TreeNode>;
  private current: PlannerState = { loading: false, unread: [] };
  private visible = false;
  /** A load was asked while hidden, or the release or options changed: read when shown. */
  private stale = true;
  private generation = 0;
  private watch: Watch | undefined;
  private running: Promise<void> | undefined;

  constructor(private readonly deps: PlannerDeps) {
    const now = deps.now ?? Date.now;
    this.tree = new TtlCache(HOUR_MS, now, () =>
      deps.gateway.log.cacheHit(currentFeature(), now()),
    );
  }

  get state(): PlannerState {
    return this.current;
  }

  /** The options kept for this workspace; what was never chosen takes the setting's value. */
  get options(): PlannerOptions {
    const s = this.deps.settings();
    const saved = this.deps.storage.get<Partial<PlannerOptions>>(OPTIONS_KEY) ?? {};
    return {
      ...(saved.levels ? { levels: saved.levels } : {}),
      colourByEpic: saved.colourByEpic ?? true,
      hideTitlePrefixes: saved.hideTitlePrefixes ?? s.hideTitlePrefixes,
      refreshOnReturn: saved.refreshOnReturn ?? s.refreshOnReturn,
    };
  }

  /** The release the user chose (kept), if any. */
  get chosenRelease(): Release | undefined {
    return this.deps.storage.get<Release>(RELEASE_KEY);
  }

  /** The panel shows or hides: nothing is read while hidden; showing reads what waits. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible && this.stale) void this.load();
  }

  async chooseRelease(release: Release | undefined): Promise<void> {
    await this.deps.storage.update(RELEASE_KEY, release);
    this.stale = true;
    this.changed.fire({ kind: "options" });
    if (this.visible) await this.load();
  }

  /** Saves the options the page changed; a change of levels reads again (the query changes). */
  async setOptions(change: Partial<PlannerOptions>): Promise<void> {
    const saved = this.deps.storage.get<Partial<PlannerOptions>>(OPTIONS_KEY) ?? {};
    const next = { ...saved, ...change };
    await this.deps.storage.update(OPTIONS_KEY, next);
    this.changed.fire({ kind: "options" });
    if (change.levels) {
      this.stale = true;
      if (this.visible) await this.load();
    } else if (this.current.plan) {
      this.changed.fire({ kind: "state" });
    }
  }

  /** The Refresh button: forgets the metadata kept in memory and reads again. */
  async refresh(): Promise<void> {
    this.tree.clear();
    this.stale = true;
    if (this.visible) await this.load();
  }

  /**
   * Loads the plan (nothing while hidden: it waits for `setVisible`). A load asked while one runs
   * starts again after it, and the older answer is dropped.
   */
  load(): Promise<void> {
    if (!this.visible) {
      this.stale = true;
      return Promise.resolve();
    }
    const generation = ++this.generation;
    this.running = (this.running ?? Promise.resolve()).then(() => this.run(generation));
    return this.running;
  }

  /**
   * The user came back to the tab or the window (PLANNER-187): two small requests, and a reload only
   * when what changed touches the plan. Never while hidden or when the option is off.
   */
  async returned(): Promise<void> {
    const c = this.deps.connection();
    const w = this.watch;
    if (!this.visible || !c || !w || !this.options.refreshOnReturn || this.current.loading) return;
    const generation = this.generation;
    try {
      const touched = await withFeature(FEATURE, async () => {
        const changed = await queryIds(
          this.deps.gateway,
          c.org,
          c.project,
          buildChangedSinceQuery(w.types, w.since),
          { timePrecision: true },
        );
        const links = await linksChangedSince(this.deps.gateway, c.org, c.project, w.since);
        if (changed.ids.some((id) => w.ids.has(id))) return true;
        if (links.some((l) => w.ids.has(l.sourceId) || w.ids.has(l.targetId))) return true;
        const unknown = changed.ids.filter((id) => !w.ids.has(id));
        if (unknown.length > 0 && w.planQuery) {
          const now = await queryIds(
            this.deps.gateway,
            c.org,
            c.project,
            narrowToIds(w.planQuery, unknown),
          );
          if (now.ids.length > 0) return true;
        }
        if (generation === this.generation) this.watch = { ...w, since: changed.asOf };
        return false;
      });
      if (touched && generation === this.generation) await this.load();
    } catch {
      // A failed check changes nothing: the plan on screen stays and the next return asks again (II).
    }
  }

  private set(state: PlannerState): void {
    this.current = state;
    this.changed.fire({ kind: "state" });
  }

  private async run(generation: number): Promise<void> {
    if (generation !== this.generation) return; // a newer load follows this one
    const c = this.deps.connection();
    if (!c) {
      this.set({ ...this.current, loading: false, error: "Not connected." });
      return;
    }
    this.stale = false;
    this.set({ ...this.current, loading: true });
    try {
      const { plan, unread, watch } = await withFeature(FEATURE, () => this.read(c));
      if (generation !== this.generation) return;
      this.watch = watch;
      this.set({ loading: false, ...(plan ? { plan } : {}), unread });
    } catch (e) {
      if (generation !== this.generation) return;
      this.set({ ...this.current, loading: false, error: messageOf(e) });
    }
  }

  private async read(c: Connection): Promise<{
    plan?: LoadedPlan;
    unread: UnreadTeam[];
    watch?: Watch;
  }> {
    const { gateway } = this.deps;
    const p = { org: c.org, project: c.project, projectId: c.projectId };
    const settings = this.deps.settings();
    const today = (this.deps.today ?? (() => dayOfDate(new Date())))();
    const unread: UnreadTeam[] = [];

    // The planner teams: the setting, else the followed ones, else mine. A name that is not a team of
    // this project (or one that cannot be read) is left out with a line (PLANNER-191).
    const named = settings.teams.length > 0 ? settings.teams : (this.deps.followed() ?? []);
    const mine = await this.deps.teams.myTeams(p);
    let refs: TeamRef[];
    if (named.length === 0) refs = mine;
    else {
      const all = await this.deps.teams.allTeams(p);
      refs = [];
      for (const name of named) {
        const ref = all.find((t) => t.name.toLowerCase() === name.toLowerCase());
        if (ref) refs.push(ref);
        else unread.push({ team: name, reason: "Not a team of this project." });
      }
    }
    const mineIds = new Set(mine.map((t) => t.id));
    const loaded = await Promise.all(
      refs.map(async (ref) => {
        try {
          return { ref, loaded: await this.deps.teams.team(p, ref, mineIds.has(ref.id)) };
        } catch (e) {
          unread.push({ team: ref.name, reason: messageOf(e) });
          return undefined;
        }
      }),
    );
    const teamsLoaded = loaded.flatMap((l) => (l ? [l] : []));
    const teams: PlannerTeam[] = teamsLoaded.map(({ ref, loaded: l }) => ({
      name: ref.name,
      field: l.team.teamField,
      areas: l.team.areas,
      sprints: toTeamSprints(ref.name, l.team.sprints),
    }));

    // The levels come from the first team with a backlog configuration (API-PROC-1).
    const templateTypeId = c.templateTypeId;
    const process = await this.deps.process.processModel({
      org: c.org,
      project: c.project,
      templateTypeId,
    });
    let backlog: TeamBacklogModel | undefined;
    for (const { ref, loaded: l } of teamsLoaded) {
      backlog = await this.deps.process
        .teamBacklog({ org: c.org, project: c.project, templateTypeId }, ref.id, l.settings)
        .catch(() => undefined);
      if (backlog) break;
    }

    const root = await this.tree.get(`${c.org}/${c.project}`.toLowerCase(), () =>
      iterationTree(gateway, c.org, c.project),
    );
    const tree = [toIterationTree(root as Parameters<typeof toIterationTree>[0])];
    const sprints: TeamSprint[] = teams.flatMap((t) => [...t.sprints]);
    const releases = releaseNodes(tree, sprints);
    const release =
      this.chosenRelease ??
      defaultRelease({
        setting: settings.release,
        tree,
        sprints,
        ...(teams[0] ? { firstTeam: teams[0].name } : {}),
        today,
      });
    if (!backlog || !release) return { unread };

    const levels = buildLevels(backlog, this.options.levels);
    const types = [levels.requirement, levels.card, levels.group].flatMap((l) => l?.types ?? []);
    const areas: TeamFieldArea[] = teams.flatMap((t) =>
      t.areas.map((a) => ({ field: t.field, value: a.value, includeChildren: a.includeChildren })),
    );
    const planQuery = buildPlannerQuery({
      types,
      areas,
      release,
      sprints,
      removedStates: removedStates(process),
      ...(backlog.fieldRoles.order ? { orderField: backlog.fieldRoles.order } : {}),
    });
    const wiql = planQuery
      ? await queryIds(gateway, c.org, c.project, planQuery, { timePrecision: true })
      : { ids: [] as number[], asOf: undefined };

    const fields = [
      ...new Set([
        ...ITEM_FIELDS,
        ...teams.map((t) => t.field),
        ...(backlog.fieldRoles.effort ? [backlog.fieldRoles.effort] : []),
      ]),
    ];
    const items = await this.readItems(c, wiql.ids, levels, fields);

    const model = buildPlannerModel({
      process,
      levels,
      teams,
      ...(backlog.fieldRoles.effort ? { effortField: backlog.fieldRoles.effort } : {}),
      tree,
      release,
      items,
      scopeIds: wiql.ids,
      epicColours: settings.epicColours,
    });
    const cadences = buildCadences(
      sprintsInRelease(release, sprints),
      teams.map((t) => t.name),
      model.range?.end ?? 0,
    );
    const plan: LoadedPlan = {
      release,
      releases,
      levels,
      model,
      cadences,
      teams: teams.map((t) => t.name),
      epicColours: settings.epicColours,
      snapshot: toPlanSnapshot({ types: process.types, release, levels, cadences, model }),
    };
    return {
      plan,
      unread,
      ...(wiql.asOf
        ? {
            watch: {
              planQuery,
              types,
              since: wiql.asOf,
              ids: new Set(items.map((i) => i.id)),
              scope: new Set(wiql.ids),
            },
          }
        : {}),
    };
  }

  /**
   * The scope, then the parents round by round (an item of the group level, or of the card level
   * when there is no group level, needs none). Each round is a revision read and a full read of
   * what the disk does not hold at that revision.
   */
  private async readItems(
    c: Connection,
    scope: readonly number[],
    levels: PlannerLevels,
    fields: readonly string[],
  ): Promise<WorkItem[]> {
    const known = new Map<number, WorkItem>();
    let wanted = [...scope];
    for (let round = 0; round <= PARENT_ROUNDS && wanted.length > 0; round++) {
      const read = await this.readRevisions(c, wanted, fields);
      for (const w of read) known.set(w.id, w);
      const needsParent = (w: WorkItem): boolean => {
        const kind = plannerLevelOfType(levels, typeOf(w));
        return !(kind === "group" || (kind === "card" && !levels.group));
      };
      wanted = [
        ...new Set(
          read.flatMap((w) => {
            const parent = w.fields["System.Parent"];
            return typeof parent === "number" && !known.has(parent) && needsParent(w)
              ? [parent]
              : [];
          }),
        ),
      ];
    }
    // The scope in the order of the query; the parents after it.
    return [...known.values()];
  }

  /** The items with their current paths; the rest of each from disk when kept at the same revision. */
  private async readRevisions(
    c: Connection,
    ids: readonly number[],
    fields: readonly string[],
  ): Promise<WorkItem[]> {
    const { gateway, disk } = this.deps;
    const head = await readWorkItems(gateway, c.org, ids, { fields: FRESH_FIELDS });
    const heads = new Map(head.map((h) => [h.id, h]));
    const readable = ids.filter((id) => heads.has(id));
    const read = (missing: number[]) =>
      readWorkItems(gateway, c.org, missing, { fields }).then(
        (full) => new Map(full.map((f) => [f.id, f])),
      );
    const kept = disk
      ? await disk.readManyThrough({
          ids: readable,
          perRequest: 200,
          key: (id) => diskKey(c.org, c.project, "plannerItem", `${id}@${heads.get(id)?.rev ?? 0}`),
          read,
          keep: () => ({ final: true }),
        })
      : await read(readable);
    return readable.flatMap((id) => {
      const full = kept.get(id);
      const h = heads.get(id);
      return full && h
        ? [{ id, rev: h.rev, fields: { ...full.fields, ...h.fields } } as WorkItem]
        : [];
    });
  }
}
