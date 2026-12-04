import { Emitter } from "../core/emitter";
import type { GlossaryModel } from "../core/glossary/model";
import type { ProjectField } from "../azdo/endpoints/wit";
import { TtlCache } from "./cache";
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
  ) => Promise<{ referenceName: string; alwaysRequired: boolean }[]>;
  now?: () => number;
}

export function loadingModel(project: string): GlossaryModel {
  return {
    project,
    types: { state: "loading" },
    fields: {},
    boards: { state: "loading" },
    tags: { state: "loading" },
  };
}

export class GlossaryStore {
  private current: GlossaryModel | undefined;
  private projectKey: string | undefined;
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  /** Boards and tags of the project, kept for the time of the process metadata. */
  readonly cache: TtlCache<unknown>;

  constructor(private readonly deps: GlossaryDeps) {
    this.cache = new TtlCache(DAY_MS, deps.now ?? Date.now);
  }

  /** The model of the current project, or undefined when signed out or without a project. */
  model(): GlossaryModel | undefined {
    const c = this.deps.connection();
    if (!c) return undefined;
    const key = `${c.org}/${c.project}`;
    if (this.projectKey !== key || !this.current) {
      this.projectKey = key;
      this.current = loadingModel(c.project);
    }
    return this.current;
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
