// The fields added with More filters… (062/FR-021): reference names per organization and project, in the global
// state under `romeo-azdo.filterFields` (personal, per machine, never in settings), shared by the three boards.
// No request of its own.
import { Emitter } from "../core/emitter";
import type { StateStorage } from "./sidebarStore";

export const FILTER_FIELDS_KEY = "romeo-azdo.filterFields";

type Stored = Record<string, string[]>;

const projectKey = (org: string, project: string): string => `${org}/${project}`.toLowerCase();

const without = (refs: readonly string[], ref: string): string[] =>
  refs.filter((r) => r.toLowerCase() !== ref.toLowerCase());

export class FilterFieldsStore {
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;

  constructor(private readonly storage: StateStorage) {}

  /** The added fields of these projects, each once, in the order they were added. */
  list(org: string, projects: readonly string[]): string[] {
    const stored = this.read();
    const refs = new Map<string, string>();
    for (const project of projects)
      for (const ref of stored[projectKey(org, project)] ?? [])
        if (!refs.has(ref.toLowerCase())) refs.set(ref.toLowerCase(), ref);
    return [...refs.values()];
  }

  /** `projects`: those that have the field. */
  add(org: string, projects: readonly string[], ref: string): void {
    this.write(org, projects, (refs) =>
      without(refs, ref).length < refs.length ? refs : [...refs, ref],
    );
  }

  remove(org: string, projects: readonly string[], ref: string): void {
    this.write(org, projects, (refs) => without(refs, ref));
  }

  dispose(): void {
    this.changed.dispose();
  }

  /** What is stored, damaged entries dropped. */
  private read(): Stored {
    const raw = this.storage.get<unknown>(FILTER_FIELDS_KEY);
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw).flatMap(([key, refs]) =>
        Array.isArray(refs) ? [[key, refs.filter((r): r is string => typeof r === "string")]] : [],
      ),
    );
  }

  private write(
    org: string,
    projects: readonly string[],
    change: (refs: string[]) => string[],
  ): void {
    const stored = this.read();
    let differs = false;
    for (const project of projects) {
      const key = projectKey(org, project);
      const before = stored[key] ?? [];
      const after = change(before);
      if (after.length === before.length) continue;
      stored[key] = after;
      differs = true;
    }
    if (!differs) return;
    void this.storage.update(FILTER_FIELDS_KEY, stored);
    this.changed.fire();
  }
}
