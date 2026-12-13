import { Emitter } from "../core/emitter";
import type { IterationNode, TeamFieldValues, TeamIteration, TeamSettings } from "../core/answers";
import { iterationRows } from "../core/structure/iterations";
import type { StructureModel } from "../core/structure/model";
import { teamColumns, type TeamInput, type TeamReads } from "../core/structure/teams";
import { QueryCache } from "./data/queryCache";
import { DAY_MS } from "./processStore";
import type { Connection } from "./connectionStore";

// The data of the project-structure panel (049): the model the page draws. Reads only when the panel
// asks for the model (it asks while visible, FR-015). First load: iteration tree + area tree + 3 reads
// per team (settings, area values, sprints), at most 4 teams at a time; a team that fails shows as
// unreadable and the rest load (FR-010). Everything is kept for the process-metadata time; refresh forgets it.

export interface StructureDeps {
  /** The ready connection; undefined: signed out. */
  connection: () => Connection | undefined;
  /** Every team of the project (cached by teamStore: 0 requests warm). */
  projectTeams: (org: string, project: string) => Promise<{ id: string; name: string }[]>;
  /** The ids of the teams the user belongs to (cached by teamStore). */
  myTeamIds: (org: string, project: string) => Promise<string[]>;
  iterationTree: (org: string, project: string) => Promise<IterationNode>;
  /** Kept raw until the Areas tab is built (T010). */
  areaTree: (org: string, project: string) => Promise<unknown>;
  teamSettings: (org: string, project: string, team: string) => Promise<TeamSettings>;
  teamFieldValues: (org: string, project: string, team: string) => Promise<TeamFieldValues>;
  teamIterations: (org: string, project: string, team: string) => Promise<TeamIteration[]>;
  now?: () => number;
}

/** Teams read at the same time (plan "Performance Goals"). */
const MAX_PARALLEL = 4;

const AREA_FIELD = "System.AreaPath";

export function loadingModel(project: string): StructureModel {
  return {
    project,
    teams: [],
    iterations: { state: "loading", rows: [], unknownSprints: {} },
    areas: { state: "loading", rows: [], teamFieldIsArea: false },
  };
}

/** Local date as YYYY-MM-DD. */
function localDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export class StructureStore {
  private current: StructureModel | undefined;
  private projectKey: string | undefined;
  private generation = 0;
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  readonly cache: QueryCache<unknown>;
  private readonly now: () => number;

  constructor(private readonly deps: StructureDeps) {
    this.now = deps.now ?? Date.now;
    this.cache = new QueryCache("structure", DAY_MS, this.now);
  }

  /** The model of the current project, or undefined when signed out. Starts the read the first time. */
  model(): StructureModel | undefined {
    const c = this.deps.connection();
    if (!c) return undefined;
    const key = `${c.org}/${c.project}`;
    if (this.projectKey !== key || !this.current) {
      this.projectKey = key;
      this.current = loadingModel(c.project);
      this.generation++;
      void this.load(c.org, c.project, this.generation);
    }
    return this.current;
  }

  private cached<T>(org: string, key: string, load: () => Promise<T>): Promise<T> {
    return this.cache.get(org, key, load) as Promise<T>;
  }

  private async readTeam(org: string, project: string, id: string): Promise<TeamReads> {
    try {
      const k = `${org}/${project}/${id}`;
      const [settings, fieldValues, iterations] = await Promise.all([
        this.cached(org, `settings:${k}`, () => this.deps.teamSettings(org, project, id)),
        this.cached(org, `fields:${k}`, () => this.deps.teamFieldValues(org, project, id)),
        this.cached(org, `iterations:${k}`, () => this.deps.teamIterations(org, project, id)),
      ]);
      return { ok: true, settings, fieldValues, iterations };
    } catch (e) {
      return { ok: false, reason: e instanceof Error ? e.message : String(e) };
    }
  }

  private async load(org: string, project: string, g: number): Promise<void> {
    const fail = () => {
      if (g !== this.generation || !this.current) return;
      this.current = {
        ...this.current,
        iterations: { state: "error", rows: [], unknownSprints: {} },
        areas: { state: "error", rows: [], teamFieldIsArea: false },
      };
      this.changed.fire();
    };
    const key = `${org}/${project}`;
    const tree = this.cached(org, `itree:${key}`, () => this.deps.iterationTree(org, project));
    const areas = this.cached(org, `atree:${key}`, () => this.deps.areaTree(org, project));
    tree.catch(() => undefined);
    areas.catch(() => undefined);
    let list: { id: string; name: string }[];
    let mine: Set<string>;
    try {
      list = await this.cached(org, `teams:${key}`, () => this.deps.projectTeams(org, project));
      mine = new Set(
        await this.cached(org, `mine:${key}`, () => this.deps.myTeamIds(org, project)),
      );
    } catch {
      return fail();
    }
    const inputs: TeamInput[] = [];
    const queue = [...list];
    const worker = async (): Promise<void> => {
      for (let t = queue.shift(); t !== undefined; t = queue.shift()) {
        const reads = await this.readTeam(org, project, t.id);
        inputs.push({ id: t.id, name: t.name, yours: mine.has(t.id), reads });
      }
    };
    await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, queue.length) }, worker));
    if (g !== this.generation || !this.current) return;
    let iterationTree: IterationNode | undefined;
    let areasOk = true;
    try {
      iterationTree = await tree;
    } catch {
      iterationTree = undefined;
    }
    try {
      await areas;
    } catch {
      areasOk = false;
    }
    if (g !== this.generation || !this.current) return;
    const readable = inputs.filter((t) => t.reads.ok);
    const rows = iterationTree
      ? iterationRows(iterationTree, inputs, localDate(this.now()))
      : undefined;
    this.current = {
      ...this.current,
      teams: teamColumns(inputs),
      iterations: rows
        ? { state: "ready", rows: rows.rows, unknownSprints: rows.unknownSprints }
        : { state: "error", rows: [], unknownSprints: {} },
      areas: {
        state: areasOk ? "ready" : "error",
        rows: [],
        teamFieldIsArea: readable.every(
          (t) => t.reads.ok && t.reads.fieldValues.field.referenceName === AREA_FIELD,
        ),
      },
    };
    this.changed.fire();
  }

  /** Forgets the memory kept here and reads again on the next `model()`. */
  refresh(): void {
    this.cache.clear();
    this.current = undefined;
    this.projectKey = undefined;
    this.generation++;
    this.changed.fire();
  }

  /** The project changed or the user signed in or out. */
  projectChanged(): void {
    this.current = undefined;
    this.projectKey = undefined;
    this.generation++;
    this.changed.fire();
  }
}
