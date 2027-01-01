// The added fields of the Sprint timeline (062/FR-019 to FR-022, FR-026): the fields of the projects its rows
// come from, read when More filters… opens or an added field needs them, and the values put on the rows from the
// items the host already holds (no request). Several projects list the added fields of all of them (FR-021).
import type { ProjectField, TypeFieldInfo } from "../azdo/endpoints/wit";
import {
  filterFields,
  offeredFields,
  type AddedField,
  type FilterFieldsMessage,
  type FilterFieldsRequest,
  type ProjectFieldSource,
} from "../core/find/filterFields";
import type { FilterField } from "../core/find/filters";
import type { WorkItem } from "../core/myWork/model";
import { str } from "../core/myWork/fields";
import { filterValueOf } from "../core/planner/items";
import { drawnItems, withFieldValues } from "../core/timeline/addedFields";
import type { TimelineModel } from "../core/timeline/types";
import type { FieldCatalogue } from "./fieldCatalogue";
import type { FilterFieldsStore } from "./filterFieldsStore";

export interface TimelineFieldsDeps {
  store: Pick<FilterFieldsStore, "list" | "add" | "remove" | "onDidChange">;
  catalogue: Pick<FieldCatalogue, "projectFields" | "typeFields" | "clear">;
  post: (message: FilterFieldsMessage) => void;
}

/** Where the drawn items come from. */
export interface FieldItems {
  org: string;
  /** The project of an item that does not say its own. */
  project: string;
  item: (id: number) => WorkItem | undefined;
}

type Answer = ProjectField[] | TypeFieldInfo[] | "failed";

interface Read {
  key: string;
  run: () => Promise<ProjectField[] | TypeFieldInfo[]>;
}

/** The drawn types by project. */
type Shown = Map<string, Set<string>>;

const lower = (s: string): string => s.toLowerCase();

export class TimelineFields {
  private held = new Map<string, Answer>();
  private reading = new Set<string>();
  private org = "";
  private shown: Shown = new Map();
  /** The page asked what More filters… offers: it is told of every change. */
  private asked = false;
  private sent = "";
  /** The timeline itself is still loading: its rows are not known. */
  private loading = true;

  constructor(
    private readonly deps: TimelineFieldsDeps,
    private readonly redraw: () => void,
  ) {}

  /** The model with the added fields and their values on the rows. */
  apply(model: TimelineModel, from: FieldItems | undefined): TimelineModel {
    if (!from) return model;
    const projects = new Map<number, string>();
    const projectOf = (id: number): string => {
      let project = projects.get(id);
      if (project === undefined) {
        const w = from.item(id);
        project = (w && str(w, "System.TeamProject")) || from.project;
        projects.set(id, project);
      }
      return project;
    };
    const shown: Shown = new Map();
    for (const { id, type } of drawnItems(model)) {
      const project = projectOf(id);
      const types = shown.get(project) ?? new Set();
      shown.set(project, types.add(type));
    }
    this.org = from.org;
    this.shown = shown;
    this.loading = model.state === "loading";
    const refs = this.deps.store.list(this.org, [...shown.keys()]);
    if (refs.length || this.asked) this.read(this.reads().filter((r) => !this.held.has(r.key)));
    if (this.asked) this.post();
    if (!refs.length) return model;

    const added = this.added(refs);
    const ready = added.filter((f) => f.state === "ready");
    const has = new Map<string, boolean>();
    const typeHasField = (project: string, type: string, ref: string): boolean => {
      const key = `${project}/${type}/${ref}`;
      let known = has.get(key);
      if (known === undefined) {
        const fields = this.held.get(this.typeKey(project, type));
        known = Array.isArray(fields) && fields.some((f) => lower(f.referenceName) === lower(ref));
        has.set(key, known);
      }
      return known;
    };
    const drawn = withFieldValues(model, ({ id, type }) => {
      const w = from.item(id);
      const values = ready.flatMap((f) => {
        const value = filterValueOf(w?.fields[f.ref], f.kind);
        return value === undefined ? [] : [[f.ref, value] as const];
      });
      const lacks = ready
        .filter((f) => f.types.includes(type) && !typeHasField(projectOf(id), type, f.ref))
        .map((f) => f.ref);
      return {
        ...(values.length ? { fields: Object.fromEntries(values) } : {}),
        ...(lacks.length ? { lacks } : {}),
      };
    });
    return { ...drawn, addedFields: added };
  }

  handle(message: FilterFieldsRequest): void {
    const projects = [...this.shown.keys()];
    switch (message.type) {
      case "filterFields":
        this.asked = true;
        this.sent = "";
        // Asked of the catalogue again (it keeps an hour); what failed is tried again (Retry).
        for (const [key, answer] of this.held) if (answer === "failed") this.held.delete(key);
        this.read(this.reads());
        this.post();
        this.redraw();
        return;
      case "addFilterField": {
        const ref = lower(message.ref);
        const having = projects.filter((project) =>
          [...this.shown.get(project)!].some((type) => {
            const fields = this.held.get(this.typeKey(project, type));
            return Array.isArray(fields) && fields.some((f) => lower(f.referenceName) === ref);
          }),
        );
        this.deps.store.add(this.org, having, message.ref);
        return;
      }
      case "removeFilterField":
        this.deps.store.remove(this.org, projects, message.ref);
    }
  }

  /** Refresh: what was read is forgotten, and answers on their way are dropped. */
  clear(): void {
    this.deps.catalogue.clear();
    this.held = new Map();
    this.reading = new Set();
  }

  private projectKey(project: string): string {
    return lower(`${this.org}/${project}`);
  }

  private typeKey(project: string, type: string): string {
    return lower(`${this.org}/${project}/${type}`);
  }

  /** Every read the drawn rows' fields take. */
  private reads(): Read[] {
    const { org } = this;
    const { catalogue } = this.deps;
    return [...this.shown].flatMap(([project, types]) => [
      { key: this.projectKey(project), run: () => catalogue.projectFields(org, project) },
      ...[...types].map((type) => ({
        key: this.typeKey(project, type),
        run: () => catalogue.typeFields(org, project, type),
      })),
    ]);
  }

  private read(reads: readonly Read[]): void {
    for (const { key, run } of reads) {
      if (this.reading.has(key)) continue;
      this.reading.add(key);
      const held = this.held;
      void run().then(
        (answer) => this.answered(held, key, answer),
        () => this.answered(held, key, "failed"),
      );
    }
  }

  private answered(held: Map<string, Answer>, key: string, answer: Answer): void {
    if (held !== this.held) return;
    this.reading.delete(key);
    held.set(key, answer);
    if (this.asked) this.post();
    this.redraw();
  }

  /** What was read, by project. */
  private sources(): ProjectFieldSource[] {
    return [...this.shown].map(([project, types]) => {
      const fields = this.held.get(this.projectKey(project));
      return {
        fields: Array.isArray(fields) ? (fields as ProjectField[]) : [],
        types: [...types].flatMap((name) => {
          const of = this.held.get(this.typeKey(project, name));
          return Array.isArray(of) ? [{ name, fields: of as TypeFieldInfo[] }] : [];
        }),
      };
    });
  }

  private state(): FilterFieldsMessage["state"] {
    const keys = this.reads().map((r) => r.key);
    if ((!keys.length && this.loading) || keys.some((k) => !this.held.has(k))) return "loading";
    return keys.some((k) => this.held.get(k) === "failed") ? "failed" : "ready";
  }

  /** The added fields the board can show; one that none of its types has is not listed (FR-002). */
  private added(refs: readonly string[]): AddedField[] {
    const all = new Map<string, FilterField>(
      filterFields(this.sources()).map((f) => [lower(f.ref), f]),
    );
    const state = this.state();
    return refs.flatMap((ref): AddedField[] => {
      const field = all.get(lower(ref));
      if (field) return [{ ...field, state: state === "loading" ? "reading" : "ready" }];
      if (state === "ready") return [];
      const unknown: FilterField = { ref, name: ref, kind: "values", types: [] };
      return [{ ...unknown, state: state === "loading" ? "reading" : "failed" }];
    });
  }

  private post(): void {
    const projects = [...this.shown.keys()];
    const message: FilterFieldsMessage = {
      type: "filterFields",
      state: this.state(),
      offered: offeredFields(
        filterFields(this.sources()),
        this.deps.store.list(this.org, projects),
      ),
    };
    const text = JSON.stringify(message);
    if (text === this.sent) return;
    this.sent = text;
    this.deps.post(message);
  }
}
