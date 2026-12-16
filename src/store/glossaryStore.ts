import { Emitter } from "../core/emitter";
import type { GlossaryModel, GlossaryType } from "../core/glossary/model";
import { glossaryFields } from "../core/glossary/fields";
import { processLabel, type ProcessEntry } from "../core/glossary/process";
import { glossaryTypes } from "../core/glossary/types";
import { parseForm } from "../core/details/form";
import { groupByLevel } from "../core/glossary/levels";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import type { ProjectField } from "../azdo/endpoints/wit";
import { QueryCache } from "./data/queryCache";
import { DAY_MS } from "./processStore";
import type { Connection } from "./connectionStore";

// The Glossary's data (030): the model the page draws, section by section. This is the shell: every
// section starts `loading`; the sections fill in later tasks. Field lists and forms come through
// detailsStore's readers (passed in, so the Details panel and the glossary share their cache).
// The process list and tags are cached with the process-metadata time of 006. Refresh forgets the memory.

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
  /** The default team's backlog levels (cached by processStore); a failure leaves the types in one group. */
  backlog?: (org: string, project: string) => Promise<TeamBacklogModel | undefined>;
  /** The team names (cached by teamStore: 0 requests warm). */
  teams?: (org: string, project: string) => Promise<string[]>;
  /** The organization's process list (1 request, cached), for the parent of an inherited process. */
  processList?: (org: string) => Promise<ProcessEntry[]>;
  /** The tag names of the project (1 request). */
  tags?: (org: string, project: string) => Promise<string[]>;
  now?: () => number;
}

/** Types read at the same time by a search (plan "Performance"). */
const MAX_PARALLEL = 4;

export function loadingModel(project: string): GlossaryModel {
  return {
    project,
    types: { state: "loading" },
    fields: {},
    tags: { state: "loading" },
    teams: { state: "loading" },
  };
}

export class GlossaryStore {
  private current: GlossaryModel | undefined;
  private projectKey: string | undefined;
  private loading = new Set<string>();
  private generation = 0;
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  /** Process list and tags, kept for the time of the process metadata. */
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

  /** The page unfolds a type: its rows are read once (cached). */
  loadType(name: string): void {
    const c = this.deps.connection();
    if (!c || !this.current) return;
    void this.readType(c.org, c.project, name, this.generation);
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
        await this.readType(c.org, c.project, n, g);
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
    let teams: string[] | undefined;
    try {
      teams = (await this.deps.teams?.(org, project)) ?? [];
    } catch {
      teams = undefined;
    }
    try {
      const process = await this.deps.processModel?.(org, project);
      if (process) types = glossaryTypes(process);
    } catch {
      types = undefined;
    }
    let backlog: TeamBacklogModel | undefined;
    if (types) {
      try {
        backlog = await this.deps.backlog?.(org, project);
      } catch {
        backlog = undefined;
      }
    }
    if (g !== this.generation) return;
    const groups = types ? groupByLevel(types, backlog) : undefined;
    this.set(g, (m) => ({
      ...m,
      ...(groups ? { groups } : {}),
      types: types ? { state: "ready", items: types } : { state: "error" },
      teams: teams ? { state: "ready", items: teams } : { state: "error" },
    }));
    await Promise.all([this.loadProcess(org, g), this.loadTags(org, project, g)]);
  }

  /** The header's process: the project's name, plus its parent when the list answers (FR-010). */
  private async loadProcess(org: string, g: number): Promise<void> {
    const c = this.deps.connection();
    if (!c?.templateName) return;
    const name = c.templateName;
    this.set(g, (m) => ({ ...m, process: { name } }));
    const read = this.deps.processList;
    if (!read) return;
    try {
      const list = await this.cached(org, `processes:${org}`, () => read(org));
      const process = processLabel(name, c.templateTypeId, list);
      if (process) this.set(g, (m) => ({ ...m, process }));
    } catch {
      // The name stays alone.
    }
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

  /** One type's rows: the project fields (1 request, cached), the type's fields and form (2). */
  private async readType(org: string, project: string, type: string, g: number): Promise<void> {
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
