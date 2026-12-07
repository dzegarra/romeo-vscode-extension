import { Emitter } from "../core/emitter";
import type { BoardBlock, GlossaryModel, GlossaryType } from "../core/glossary/model";
import { glossaryFields } from "../core/glossary/fields";
import { glossaryTypes } from "../core/glossary/types";
import {
  buildBoardBlocks,
  failedTeamBlock,
  type BoardColumnInput,
  type BoardRead,
  type BoardRefInput,
} from "../core/glossary/boards";
import { sameName } from "../core/process/names";
import { parseForm } from "../core/details/form";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import type { ProjectField } from "../azdo/endpoints/wit";
import { QueryCache } from "./data/queryCache";
import { DAY_MS } from "./processStore";
import type { Connection } from "./connectionStore";

// The Glossary's data (030): the model the page draws, section by section. This is the shell: every
// section starts `loading`; the sections fill in later tasks. Field lists and forms come through
// detailsStore's readers (passed in, so the Details panel and the glossary share their cache).
// Boards and tags are cached with the process-metadata time of 006. Refresh forgets the memory.

export interface GlossaryDeps {
  /** The ready connection; undefined: signed out. */
  connection: () => Connection | undefined;
  projectFields: (org: string, project: string) => Promise<ProjectField[]>;
  typeForm: (org: string, project: string, type: string) => Promise<string | undefined>;
  typeFields: (
    org: string,
    project: string,
    type: string,
  ) => Promise<{ referenceName: string; alwaysRequired: boolean; allowedValues?: string[] }[]>;
  /** The process model of the project (cached by processStore: 0 requests when warm). */
  processModel?: (org: string, project: string) => Promise<ProcessModel | undefined>;
  /** The chosen teams with their backlog model (cached by teamStore and processStore: 0 requests warm). */
  teams?: (org: string, project: string) => Promise<GlossaryTeam[]>;
  /** The team's boards (1 request) and one board's columns (1 request each). */
  boards?: (org: string, project: string, team: string) => Promise<BoardRefInput[]>;
  board?: (org: string, project: string, team: string, id: string) => Promise<BoardColumnInput[]>;
  /** The tag names of the project (1 request). */
  tags?: (org: string, project: string) => Promise<string[]>;
  now?: () => number;
}

export interface GlossaryTeam {
  id: string;
  name: string;
  /** Undefined: the team is not set up (no area). */
  backlog?: TeamBacklogModel;
}

/** Types read at the same time by a search (plan "Performance"). */
const MAX_PARALLEL = 4;

export function loadingModel(project: string): GlossaryModel {
  return {
    project,
    types: { state: "loading" },
    fields: {},
    boards: { state: "loading" },
    tags: { state: "loading" },
    teams: { state: "loading" },
  };
}

export class GlossaryStore {
  private current: GlossaryModel | undefined;
  private projectKey: string | undefined;
  /** The type the Fields section shows; kept for the session (030/US1). */
  private chosen: string | undefined;
  private loading = new Set<string>();
  private generation = 0;
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  /** Boards and tags of the project, kept for the time of the process metadata. */
  readonly cache: QueryCache<unknown>;

  constructor(private readonly deps: GlossaryDeps) {
    this.cache = new QueryCache("glossary", DAY_MS, deps.now ?? Date.now);
  }

  /** The model of the current project, or undefined when signed out or without a project. */
  model(): GlossaryModel | undefined {
    const c = this.deps.connection();
    if (!c) return undefined;
    const key = `${c.org}/${c.project}`;
    if (this.projectKey !== key || !this.current) {
      this.projectKey = key;
      this.current = loadingModel(c.project);
      this.generation++;
      this.loading = new Set();
      void this.loadProject(c.org, c.project, this.generation);
    }
    return this.current;
  }

  /** The page picks another type: its rows are read once (cached), the choice is kept. */
  pickType(name: string): void {
    this.chosen = name;
    const c = this.deps.connection();
    if (!c || !this.current) return;
    this.current = { ...this.current, chosen: name };
    this.changed.fire();
    void this.loadType(c.org, c.project, name, this.generation);
  }

  /** The first search: reads the fields and form of every type not read yet, at most 4 at a time. */
  async loadAllTypes(): Promise<void> {
    const c = this.deps.connection();
    const m = this.current;
    if (!c || !m || m.types.state !== "ready") return;
    const g = this.generation;
    const queue = m.types.items.map((t) => t.name);
    const worker = async (): Promise<void> => {
      for (let n = queue.shift(); n !== undefined; n = queue.shift())
        await this.loadType(c.org, c.project, n, g);
    };
    await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, queue.length) }, worker));
  }

  private cached<T>(org: string, key: string, load: () => Promise<T>): Promise<T> {
    return this.cache.get(org, key, load) as Promise<T>;
  }

  private set(g: number, patch: (m: GlossaryModel) => GlossaryModel): void {
    if (g !== this.generation || !this.current) return;
    this.current = patch(this.current);
    this.changed.fire();
  }

  private async loadProject(org: string, project: string, g: number): Promise<void> {
    let types: GlossaryType[] | undefined;
    let teams: GlossaryTeam[] | undefined;
    try {
      teams = (await this.deps.teams?.(org, project)) ?? [];
    } catch {
      teams = undefined;
    }
    try {
      const process = await this.deps.processModel?.(org, project);
      const firstBacklog = teams?.find((t) => t.backlog)?.backlog;
      if (process) types = glossaryTypes(process, firstBacklog);
    } catch {
      types = undefined;
    }
    if (g !== this.generation) return;
    const first = types?.[0]?.name;
    const chosen =
      this.chosen !== undefined && types?.some((t) => t.name === this.chosen) ? this.chosen : first;
    this.set(g, (m) => ({
      ...m,
      types: types ? { state: "ready", items: types } : { state: "error" },
      teams: !teams
        ? { state: "error" }
        : teams.length === 0
          ? { state: "noTeams" }
          : { state: "ready", items: teams.map((t) => t.name) },
      ...(chosen !== undefined ? { chosen } : {}),
    }));
    const boards = this.loadBoards(org, project, teams, g);
    const tags = this.loadTags(org, project, g);
    if (chosen !== undefined) await this.loadType(org, project, chosen, g);
    await boards;
    await tags;
  }

  /** The project's tags (1 request, cached); a failure leaves the section in error. */
  private async loadTags(org: string, project: string, g: number): Promise<void> {
    try {
      const read = this.deps.tags;
      const items = read
        ? await this.cached(org, `tags:${org}/${project}`, () => read(org, project))
        : [];
      this.set(g, (m) => ({ ...m, tags: { state: "ready", items } }));
    } catch {
      this.set(g, (m) => ({ ...m, tags: { state: "error" } }));
    }
  }

  /** Per chosen team: the board list (1) and one board per visible level (1 each), cached. */
  private async loadBoards(
    org: string,
    project: string,
    teams: GlossaryTeam[] | undefined,
    g: number,
  ): Promise<void> {
    if (!teams) {
      this.set(g, (m) => ({ ...m, boards: { state: "error" } }));
      return;
    }
    if (teams.length === 0 || !this.deps.boards || !this.deps.board) {
      this.set(g, (m) => ({ ...m, boards: { state: "noTeams" } }));
      return;
    }
    const listBoards = this.deps.boards;
    const readBoard = this.deps.board;
    const perTeam = await Promise.all(
      teams.map(async (t): Promise<BoardBlock[]> => {
        if (!t.backlog) return [failedTeamBlock(t.name)];
        let refs: BoardRefInput[];
        try {
          refs = await this.cached(org, `boards:${org}/${project}/${t.id}`, () =>
            listBoards(org, project, t.id),
          );
        } catch {
          return [failedTeamBlock(t.name)];
        }
        const levels = t.backlog.levels;
        const wanted = refs.filter((r) =>
          levels.some((l) => !l.hidden && sameName(l.name, r.name)),
        );
        const reads: Record<string, BoardRead> = {};
        await Promise.all(
          wanted.map(async (r) => {
            try {
              const columns = await this.cached(
                org,
                `board:${org}/${project}/${t.id}/${r.id}`,
                () => readBoard(org, project, t.id, r.id),
              );
              reads[r.id] = { ok: true, columns };
            } catch {
              reads[r.id] = { ok: false };
            }
          }),
        );
        return buildBoardBlocks(t.name, levels, refs, reads);
      }),
    );
    this.set(g, (m) => ({ ...m, boards: { state: "ready", items: perTeam.flat() } }));
  }

  /** One type's rows: the project fields (1 request, cached), the type's fields and form (2). */
  private async loadType(org: string, project: string, type: string, g: number): Promise<void> {
    const have = this.current?.fields[type];
    if ((have && have.state !== "error") || this.loading.has(type)) return;
    this.loading.add(type);
    this.set(g, (m) => ({ ...m, fields: { ...m.fields, [type]: { state: "loading" } } }));
    try {
      const [projectFields, typeFields, xml] = await Promise.all([
        this.cached(org, `pf:${org}/${project}`, () => this.deps.projectFields(org, project)),
        this.cached(org, `tf:${org}/${project}/${type}`, () =>
          this.deps.typeFields(org, project, type),
        ),
        this.cached(org, `xml:${org}/${project}/${type}`, () =>
          this.deps.typeForm(org, project, type),
        ).catch(() => undefined),
      ]);
      const form = xml ? parseForm(xml) : undefined;
      const items = glossaryFields({ projectFields, typeFields, form });
      this.set(g, (m) => ({ ...m, fields: { ...m.fields, [type]: { state: "ready", items } } }));
    } catch {
      this.set(g, (m) => ({ ...m, fields: { ...m.fields, [type]: { state: "error" } } }));
    } finally {
      this.loading.delete(type);
    }
  }

  /** Forgets the memory kept here (the readers' caches are the caller's) and starts over. */
  refresh(): void {
    this.cache.clear();
    this.current = undefined;
    this.projectKey = undefined;
    this.changed.fire();
  }

  /** The project changed or the user signed in or out. */
  projectChanged(): void {
    this.current = undefined;
    this.projectKey = undefined;
    this.changed.fire();
  }
}
