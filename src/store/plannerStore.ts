import {
  outsideCards,
  peopleOf,
  sprintParticipation,
  type OutsideCard,
  type SprintParticipation,
} from "../core/planner/people/participation";
import { queryIds, queryLinks } from "../azdo/endpoints/wiql";
import {
  iterationTree,
  linksChangedSince,
  projectTags,
  typeFields,
  type IterationNode as TreeNode,
} from "../azdo/endpoints/wit";
import { areaItemPaths, areaTree } from "../azdo/endpoints/work";
import { workItemKey } from "./data/collections";
import { descriptorOf } from "../core/avatars/descriptor";
import { rowToItem } from "./data/items";
import { readerFor, watchWorkItems } from "./data/readers";
import { diskKey, type DiskCache } from "../azdo/diskCache";
import { availabilityOf, type Availability } from "../core/planner/people/availability";
import type { LoadItem } from "../core/planner/people/load";
import { inTimeUnit, velocityOf } from "../core/planner/people/conversion";
import { unitsOf, type CapacityUnits } from "../core/planner/people/units";
import {
  completedStates,
  lastPastSprints,
  nextSprintStart,
  personKey,
} from "../core/planner/people/reads";
import { activityOf, unmatchedCount, type ActivityItem } from "../core/planner/people/activities";
import { hash } from "../core/team/attempt";
import {
  readCapacitySettings,
  type ProjectCapacity,
  type ActivityRule,
  type ActivityRuleSource,
} from "../core/planner/people/settings";
import { classify } from "../core/process/stateCategory";
import { assigneeOf, filterValueOf, isOpenCategory } from "../core/planner/items";
import type { Sprint } from "../core/sprints/model";
import type { CapacityData, CapacityLoad } from "../webview/plannerProtocol";
import { CapacityStore, type CapacityRequest } from "./capacityStore";
import { currentFeature, withFeature } from "../azdo/feature";
import { isAzdoError } from "../azdo/errors";
import type { Gateway } from "../azdo/gateway";
import type { ProjectField } from "../azdo/endpoints/wit";
import { Emitter } from "../core/emitter";
import {
  filterFields,
  offeredFields,
  type AddedField,
  type FilterFieldsMessage,
} from "../core/find/filterFields";
import type { FilterField, FilterValues } from "../core/find/filters";
import type { WorkItem } from "../core/myWork/model";
import { parseRelations } from "../core/links/parseRelations";
import type { ProcessModel, TeamBacklogModel } from "../core/process/model";
import type { ParentDropTeam } from "../core/planner/parentDrop";
import type { TeamRef } from "../azdo/endpoints/teams";
import { buildCadences, teamOverlaps, type Cadence } from "../core/planner/cadences";
import type { SyncSource } from "../core/planner/sync";
import { dateFieldProblems, datesEnabled, type TypeFieldTypes } from "../core/planner/dateFields";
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
  withSprintLabels,
  type Release,
  type ReleaseNode,
  type TeamSprint,
} from "../core/planner/release";
import {
  releaseOfIteration,
  showTarget,
  taskParentOf,
  type ShowTarget,
} from "../core/planner/show";
import { editEnds, relationsAfter, type LinkEdit } from "../core/planner/linkEdits";
import { toPlanSnapshot } from "../core/planner/snapshot";
import type { ParentInput } from "../core/planner/suggestions/parent";
import type { SuggestionEdit } from "../core/planner/suggestions/types";
import type { PlanSnapshot } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import { QueryCache } from "./data/queryCache";
import { FieldCatalogue } from "./fieldCatalogue";
import type { FilterFieldsStore } from "./filterFieldsStore";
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

/**
 * What a read of the item asks for before the revision is known: the paths and the parent, which can change without
 * one (a link-only parent swap keeps the rev, API-WI-25).
 */
const FRESH_FIELDS = [
  "System.IterationPath",
  "System.AreaPath",
  "System.WorkItemType",
  "System.Parent",
];
const ITEM_FIELDS = [
  "System.Title",
  "System.WorkItemType",
  "System.State",
  "System.IterationPath",
  "System.AreaPath",
  "System.Parent",
  "System.AssignedTo",
  "System.Tags",
];

/** What the Parent suggestions read beyond the plan (043/FR-017). */
export interface SuggestionFamily {
  /** Undefined: no plan, or the children could not be read. */
  input?: ParentInput;
  reading: boolean;
  failed: boolean;
}

/** The `romeo-azdo.planner.*` settings the store reads, on every load. */
export interface PlannerSettings {
  teams: readonly string[];
  release: string;
  epicColours: Overrides;
  hideTitlePrefixes: boolean;
  refreshOnReturn: boolean;
  /** `romeo-azdo.planner.filterArrows` (042/FR-009). */
  filterArrows: "resting" | "full";
  /** `romeo-azdo.planner.dateFields` (033/FR-001): empty, the planner reads and writes no dates. */
  dateFields: DateFields;
}

/** The reference names of the start and target date fields (033/FR-001); a missing one is not used. */
export interface DateFields {
  start?: string;
  target?: string;
}

/** The page options kept per workspace (PLANNER-185); a missing one takes the setting's value. */
/** The options only the page shows (folds, open people): saving them posts nothing (056/T023). */
const UI_ONLY_OPTIONS: ReadonlySet<string> = new Set([
  "foldedActivities",
  "foldedPeople",
  "openMembers",
]);

export interface PlannerOptions {
  levels?: LevelChoice;
  colourByEpic: boolean;
  hideTitlePrefixes: boolean;
  refreshOnReturn: boolean;
  /** Draw the dotted Related lines (034); off until chosen. */
  genericLinks: boolean;
  /** The setting only: not in the options panel, never kept (042/FR-009). */
  filterArrows: "resting" | "full";
  /** The Capacity planner: By team or By person (035). */
  grouping: "team" | "person";
  /** Folded activity groups of the Capacity planner (051): `team|activity` keys. */
  foldedActivities?: string[];
  /** Folded people of the Capacity planner (051): person keys. */
  foldedPeople?: string[];
  /** People unfolded in the Members capacity view (051): person ids. */
  openMembers?: string[];
}

/** PLANNER-191: a team left out of the plan, and why. */
export interface UnreadTeam {
  team: string;
  reason: string;
}

export interface LoadedPlan {
  /** The Effort role's field of the backlog (035): the estimate field unless the capacity settings name one. */
  effortField?: string;
  /** Undefined: no release could be chosen (no planner team has a dated sprint under a node). */
  release?: Release;
  /** The menu of releases (nodes holding planner sprints). */
  releases: ReleaseNode[];
  levels: PlannerLevels;
  model: PlannerModel;
  cadences: Cadence[];
  /** Every dated sprint of the planner teams, of any release (041/FR-013). */
  sprints: TeamSprint[];
  /** The teams drawn, in order. */
  teams: string[];
  /** The teams' team fields, areas and default values: what a parent drop checks (033/FR-007). */
  owners: ParentDropTeam[];
  /** Epic ids to colours the user chose (setting). */
  epicColours: Overrides;
  /** The plan for the page. */
  snapshot: PlanSnapshot;
  /** The date fields the plan was built with (033/FR-001). */
  dateFields: DateFields;
  /**
   * Per card/group type, its fields' reference name to field type; read only when `dateFields` is set
   * (empty before that, and after a setting change until the next load).
   */
  typeFieldTypes: TypeFieldTypes;
  /** The Features and Epics with their stored dates and revision, from the load (033/FR-004, FR-012). */
  dateSources: SyncSource[];
  /** The options panel notes, `<Type> has no <field>` per card/group type (033/FR-001, T012). */
  dateFieldProblems: string[];
}

/** What the model is built from, kept so a setting change builds it again with no request. */
interface Built {
  process: ProcessModel;
  levels: PlannerLevels;
  teams: PlannerTeam[];
  effortField?: string;
  /** The Task fields of the backlog's roles (035): Remaining Work and the activity field. */
  remainingField?: string;
  activityField?: string;
  /** The planner teams' ids, working days and sprints as read, for the Capacity pages (035). */
  people: { name: string; id: string; workingDays: string[]; sprints: Sprint[] }[];
  tree: ReturnType<typeof toIterationTree>[];
  release: Release;
  releases: ReleaseNode[];
  sprints: TeamSprint[];
  items: WorkItem[];
  scope: number[];
  typeFieldTypes: TypeFieldTypes;
  /** The requirement types that have the Effort field (062/FR-007); none until asked for. */
  effortTypes?: string[];
}

/** The Features and Epics of the model with the dates stored when they were read (no request). */
function dateSourcesOf(
  b: Built,
  model: readonly { id: number; level?: string }[],
  fields: DateFields,
): SyncSource[] {
  if (!datesEnabled(fields)) return [];
  const byId = new Map(b.items.map((w) => [w.id, w]));
  return model.flatMap((m) => {
    const w = byId.get(m.id);
    if ((m.level !== "card" && m.level !== "group") || !w) return [];
    const text = (k: string): string => {
      const v = w.fields[k];
      return typeof v === "string" ? v : "";
    };
    return [
      {
        id: m.id,
        rev: w.rev ?? 0,
        title: text("System.Title"),
        type: text("System.WorkItemType"),
        start: fields.start ? w.fields[fields.start] : undefined,
        target: fields.target ? w.fields[fields.target] : undefined,
      },
    ];
  });
}

/** The date fields set, as the field names added to a batch (033/FR-012). */
export const dateFieldNames = (d: DateFields): string[] =>
  [d.start, d.target].filter((n): n is string => !!n);

export interface PlannerState {
  /** A load is running (the page shows the loading state over the last plan). */
  loading: boolean;
  plan?: LoadedPlan;
  /** The last load failed: the message, shown with the last plan kept. */
  error?: string;
  unread: UnreadTeam[];
}

export type PlannerChange =
  | { kind: "state" }
  | { kind: "options" }
  | { kind: "capacity" }
  /** The children the Suggestions read (`suggestionFamily`) started or ended (043). */
  | { kind: "family" }
  /** `filterFields` changed: what More filters… offers (062). */
  | { kind: "filterFields" }
  /** The capacity read started or ended (`capacityLoading`). */
  | { kind: "capacityLoading" };

/** Reference names of numeric system fields that are counters or ids, never an estimate. */
const NOT_ESTIMATES = /^(system\.|microsoft\.vsts\.common\.(stackrank|backlogpriority)$)/i;

/** An integer or double field, not a picklist, that is not a system counter (048). */
export function isEstimateCandidate(f: ProjectField): boolean {
  return (
    (f.type === "integer" || f.type === "double") &&
    f.isPicklist !== true &&
    !NOT_ESTIMATES.test(f.referenceName)
  );
}

export interface PlannerDeps {
  gateway: Gateway;
  teams: Pick<TeamStore, "allTeams" | "myTeams" | "team"> & Partial<Pick<TeamStore, "teamMembers">>;
  process: Pick<ProcessStore, "processModel" | "teamBacklog" | "activityValues">;
  /** The ready connection; undefined: signed out. */
  connection: () => Connection | undefined;
  settings: () => PlannerSettings;
  /** The raw `romeo-azdo.planner.capacity` (035/FR-005); absent: no mode, nothing extra is read. */
  capacity?: () => unknown;
  /** `romeo-azdo.planner.activityCapacity` (045/FR-022). */
  activityCapacity?: () => "total" | "perActivity";
  /** The project's fields (`wit/fields`), read once per project and session for the estimate field choice (048). */
  projectFields?: (org: string, project: string) => Promise<readonly ProjectField[]>;
  /** `romeo-azdo.teams.followed`: the planner teams when `planner.teams` is empty and it is set. */
  followed: () => readonly string[] | undefined;
  /** The added filter fields (062/FR-021), shared by the boards; absent: none. */
  filterFields?: Pick<FilterFieldsStore, "list" | "add" | "remove" | "onDidChange">;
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

/** What Shared capacity reads of the plan on screen (`PlannerStore.sharedBase`). */
export interface SharedBase {
  request: { org: string; project: string; projectId: string };
  today: Day;
  /** The release's team sprints still running; a projected one or one with no Capacity id carries `leftOut`. */
  sprints: {
    teamId: string;
    teamName: string;
    sprintId: string;
    name: string;
    path: string;
    start: Day;
    end: Day;
    workingDays: string[];
    leftOut?: "projected" | "noSprint";
    wholeRelease?: true;
  }[];
  /** The first sprint after the release, per team: the view runs one sprint past the release end. */
  after?: SharedBase["sprints"];
  personName: (key: string) => string;
  /** The project's units (048): time and estimate labels, the daily target. */
  units: CapacityUnits;
}

/** The team's first sprint that starts after the release's last one (the Members capacity view shows it); none for a release-long team (060/FR-001). */
export function nextSprintAfterRelease(
  release: Release,
  sprints: readonly TeamSprint[],
): TeamSprint | undefined {
  const inside = sprintsInRelease(release, sprints);
  if (inside.some((s) => s.wholeRelease)) return undefined;
  const end = release.kind === "range" ? release.end : Math.max(...inside.map((s) => s.end), -1);
  if (end < 0) return undefined;
  return [...sprints].filter((s) => s.start > end).sort((a, b) => a.start - b.start)[0];
}

export class PlannerStore {
  private readonly changed = new Emitter<PlannerChange>();
  readonly onDidChange = this.changed.event;
  private readonly tree: QueryCache<TreeNode>;
  /** The project's fields and each type's, for the date fields (033/FR-001). */
  private readonly catalogue: FieldCatalogue;
  private current: PlannerState = { loading: false, unread: [] };
  private visible = false;
  /** What More filters… offers; undefined until a page asked. */
  private offered: FilterFieldsMessage | undefined;
  /** Every field it can offer, as last read: an add or a remove changes the offer with no request. */
  private offerable: FilterField[] | undefined;
  /** The filterable fields of the drawn types (062/FR-019); undefined: not read for this plan. */
  private fieldDefs: FilterField[] | undefined;
  /** The catalogue could not be read: the added fields are "failed" until Retry (062/FR-022). */
  private fieldDefsFailed = false;
  /** Added fields (lower case) whose values are in the items held. */
  private heldFields = new Set<string>();
  /** Added fields (lower case) whose own read failed: kept out of the batch until Retry. */
  private readonly failedFields = new Set<string>();
  /** Added fields last seen, to tell a change of this project from one of another. */
  private seenAdded = "";
  private fieldReads: Promise<void> = Promise.resolve();
  private fieldsSub: { dispose(): void } | undefined;
  /** A filter list asked which types have Effort: later loads say it too. */
  private filterTypesAsked = false;
  /** A load was asked while hidden, or the release or options changed: read when shown. */
  private stale = true;
  private generation = 0;
  private watch: Watch | undefined;
  private running: Promise<void> | undefined;
  private built: Built | undefined;
  /** Feature/Epic id to its child ids, once read (033/FR-013): the flag "children read". */
  private readChildren = new Map<number, number[]>();
  /** Child ids from the relations the load read for the Features and Epics (033/FR-013). */
  private relationKids = new Map<number, number[]>();
  /** The ids the plan holds, for `childrenRead`. */
  private held = new Set<number>();
  /** Children read for the moves, beyond the plan's own items. */
  private readonly extra = new Map<number, WorkItem>();
  /** The Suggestions panel is open (043/FR-017): the children of the Features and Epics are read only while it is. */
  private familyWanted = false;
  private familyState: "idle" | "reading" | "failed" = "idle";
  private familyGeneration = 0;
  private familyVersion = 0;
  private familyHeld: { of: Built; version: number; input: ParentInput } | undefined;
  /** Capacity reads (035): used only while People or the drawer is shown and a mode is set. */
  private readonly people: CapacityStore;
  private capacityShown = false;
  /** The activity rule fields the last plan read asked for (035/FR-011). */
  private readActivityFields: string[] = [];
  /** Fields the draft activity rules read that the plan read lacked (`unmatchedFor`), by item; kept until the next read. */
  private draftFields = new Map<number, Record<string, unknown>>();
  private draftFieldNames = new Set<string>();
  private capacityGeneration = 0;
  private capacityData: CapacityData | undefined;
  /** Shared people whose Team Sprint capacities differ from the split (045/FR-014); 0 while capacity is Off. */
  /** A capacity read is running (035): the Capacity planner's footer is busy meanwhile. */
  private capacityBusy = false;
  private capacityReadFailed = false;

  constructor(private readonly deps: PlannerDeps) {
    const now = deps.now ?? Date.now;
    this.tree = new QueryCache("planner.tree", HOUR_MS, now, (name) =>
      deps.gateway.log.cacheHit(currentFeature(), now(), { source: "memory", path: name }),
    );
    this.catalogue = new FieldCatalogue(deps.gateway, now);
    this.people = new CapacityStore(deps.gateway, now);
    this.fieldsSub = deps.filterFields?.onDidChange(() => this.addedChanged());
  }

  /** What More filters… offers (062); undefined until a page asked. */
  get filterFields(): FilterFieldsMessage | undefined {
    return this.offered;
  }

  /** More filters… was opened, or Retry (062/FR-022): what failed is read again. */
  async askFilterFields(): Promise<void> {
    this.failedFields.clear();
    this.fieldDefsFailed = false;
    if (!this.fieldDefs) this.offer("loading", []);
    const defs = await this.loadFieldDefs();
    if (!defs) return;
    this.offerable = defs;
    this.offer("ready", offeredFields(defs, this.addedRefs()));
    if (this.addedRefs().length === 0) return;
    this.publish(); // what had failed reads again
    await this.readAddedFields();
  }

  /** A field picked in More filters… (062/FR-020); its values are read through the store's change. */
  async addFilterField(ref: string): Promise<void> {
    const c = this.deps.connection();
    const defs = await this.loadFieldDefs();
    const field = defs?.find((f) => f.ref.toLowerCase() === ref.toLowerCase());
    if (!c || !field) return;
    this.failedFields.delete(field.ref.toLowerCase());
    this.deps.filterFields?.add(c.org, [c.project], field.ref);
  }

  /** No request (062/FR-026): the next load leaves it out of the batch. */
  removeFilterField(ref: string): void {
    const c = this.deps.connection();
    if (c) this.deps.filterFields?.remove(c.org, [c.project], ref);
  }

  private addedRefs(): string[] {
    const c = this.deps.connection();
    return c ? (this.deps.filterFields?.list(c.org, [c.project]) ?? []) : [];
  }

  private offer(state: FilterFieldsMessage["state"], offered: FilterField[]): void {
    this.offered = { type: "filterFields", state, offered };
    this.changed.fire({ kind: "filterFields" });
  }

  /** The added fields changed, here or on another board: an open panel gets them (062/FR-021). */
  private addedChanged(): void {
    if (this.addedRefs().join("\n") === this.seenAdded) return;
    if (this.offerable) this.offer("ready", offeredFields(this.offerable, this.addedRefs()));
    this.publish();
    void this.readAddedFields();
  }

  /** The model again from what is held, with no request. */
  private publish(): void {
    if (!this.built || !this.current.plan) return;
    this.set({ ...this.current, plan: this.assemble(this.built, this.deps.settings()) });
  }

  /** The filterable fields of the drawn types, from the catalogue (kept an hour). Rejects on a failed read. */
  private async readFieldDefs(
    c: Connection,
    levels: PlannerLevels,
    effortRef: string | undefined,
  ): Promise<FilterField[]> {
    const names = [
      ...new Set([levels.requirement, levels.card, levels.group].flatMap((l) => l?.types ?? [])),
    ];
    const [fields, types] = await Promise.all([
      this.catalogue.projectFields(c.org, c.project),
      Promise.all(
        names.map(async (name) => ({
          name,
          fields: await this.catalogue.typeFields(c.org, c.project, name),
        })),
      ),
    ]);
    return filterFields([{ fields, types, effortRef }]);
  }

  /** The definitions of the plan on screen, read once; undefined: no plan, or the read failed (said so). */
  private async loadFieldDefs(): Promise<FilterField[] | undefined> {
    const c = this.deps.connection();
    const b = this.built;
    if (this.fieldDefs) return this.fieldDefs;
    if (!c || !b) {
      this.offer("failed", []);
      return undefined;
    }
    const generation = this.generation;
    try {
      const defs = await withFeature(FEATURE, () => this.readFieldDefs(c, b.levels, b.effortField));
      if (generation !== this.generation) return defs;
      this.fieldDefs = defs;
      this.fieldDefsFailed = false;
      return defs;
    } catch {
      if (generation === this.generation) {
        this.fieldDefsFailed = true;
        this.offer("failed", []);
        if (this.addedRefs().length) this.publish();
      }
      return undefined;
    }
  }

  /**
   * Reads, one field at a time, the added fields the items held lack (062/FR-026): one request per 200 items. Nothing
   * while hidden or loading (the load's batch, or the next showing, reads them).
   */
  private readAddedFields(): Promise<void> {
    this.fieldReads = this.fieldReads.then(() => this.readLacking()).catch(() => undefined);
    return this.fieldReads;
  }

  private async readLacking(): Promise<void> {
    const c = this.deps.connection();
    const generation = this.generation;
    const stale = () => generation !== this.generation;
    if (!c || !this.built || !this.visible || this.current.loading) return;
    if (this.fieldDefsFailed || this.addedRefs().length === 0) return;
    const had = this.fieldDefs;
    const defs = await this.loadFieldDefs();
    if (!defs || stale()) return;
    if (!had) this.publish();
    for (const added of this.addedRefs()) {
      const key = added.toLowerCase();
      const field = defs.find((f) => f.ref.toLowerCase() === key);
      if (!field || this.heldFields.has(key) || this.failedFields.has(key)) continue;
      let read: WorkItem[];
      try {
        const ids = this.built.items.map((w) => w.id);
        read = await withFeature(FEATURE, () => this.rows(c.org, ids, { fields: [field.ref] }));
      } catch {
        if (stale()) return;
        this.failedFields.add(key);
        this.publish();
        continue;
      }
      if (stale()) return;
      const values = new Map(read.map((w) => [w.id, w.fields[field.ref]]));
      this.built = {
        ...this.built,
        items: this.built.items.map((w) =>
          values.has(w.id) ? { ...w, fields: { ...w.fields, [field.ref]: values.get(w.id) } } : w,
        ),
      };
      this.heldFields.add(key);
      this.publish();
    }
  }

  /** The added fields of the model, each reading, ready or failed, and the values of the ready ones. */
  private addedFieldsOf(b: Built): {
    addedFields: AddedField[];
    fieldValues: Map<number, NonNullable<FilterValues["fields"]>>;
  } {
    const added = this.addedRefs();
    this.seenAdded = added.join("\n");
    const addedFields = added.flatMap((ref): AddedField[] => {
      const key = ref.toLowerCase();
      if (!this.fieldDefs) {
        const state = this.fieldDefsFailed ? ("failed" as const) : ("reading" as const);
        return [{ ref, name: ref, kind: "values", types: [], state }];
      }
      // Not listed (gone from the project, or on no drawn type): not shown, still remembered.
      const field = this.fieldDefs.find((f) => f.ref.toLowerCase() === key);
      if (!field) return [];
      const state = this.failedFields.has(key)
        ? "failed"
        : this.heldFields.has(key)
          ? "ready"
          : "reading";
      return [{ ...field, state }];
    });
    const ready = addedFields.filter((f) => f.state === "ready");
    const fieldValues = new Map<number, NonNullable<FilterValues["fields"]>>();
    if (ready.length === 0) return { addedFields, fieldValues };
    for (const w of b.items) {
      const values = ready.flatMap((f) => {
        const value = filterValueOf(w.fields[f.ref], f.kind);
        return value === undefined ? [] : [[f.ref, value] as const];
      });
      if (values.length) fieldValues.set(w.id, Object.fromEntries(values));
    }
    return { addedFields, fieldValues };
  }

  /** The last capacity read in estimate units failed: nothing newer than what was held (043). */
  get capacityFailed(): boolean {
    return this.capacityReadFailed;
  }

  /** The capacity read is running. */
  get capacityLoading(): boolean {
    return this.capacityBusy;
  }

  private setCapacityBusy(busy: boolean): void {
    if (this.capacityBusy === busy) return;
    this.capacityBusy = busy;
    this.changed.fire({ kind: "capacityLoading" });
  }

  /** The capacity reads (045): the same store the capacity build uses, so held pages are shared. */
  get capacityStore(): CapacityStore {
    return this.people;
  }

  /**
   * What Shared capacity needs of the plan (045): the connection's scope, the release's team sprints with their
   * Capacity ids, the past ones (the last 3 per team) and the work by team sprint, from the loads already built for
   * the meters. Undefined: not connected, no plan, or the mode is Off (no loads: an equal split is still possible).
   */
  sharedBase(): SharedBase | undefined {
    const c = this.deps.connection();
    const b = this.built;
    if (!c || !b) return undefined;
    const today = (this.deps.today ?? (() => dayOfDate(new Date())))();
    const labelled = withSprintLabels(
      b.teams.flatMap((t) => sprintsInRelease(b.release, t.sprints)),
    );
    const labelOf = (s: TeamSprint): string =>
      labelled.find((x) => x.team === s.team && x.path.toLowerCase() === s.path.toLowerCase())
        ?.label ?? s.name;
    const sprints: SharedBase["sprints"] = [];
    const after: SharedBase["sprints"] = [];
    for (const t of b.teams) {
      const info = b.people.find((p) => p.name === t.name);
      if (!info) continue;
      const idOf = (path: string) =>
        info.sprints.find((x) => x.path.toLowerCase() === path.toLowerCase())?.id;
      const row = (s: TeamSprint, id: string) => ({
        teamId: info.id,
        teamName: t.name,
        sprintId: id,
        name: labelOf(s),
        path: s.path,
        start: s.start,
        end: s.end,
        workingDays: info.workingDays,
        ...(s.wholeRelease ? { wholeRelease: true as const } : {}),
      });
      for (const s of sprintsInRelease(b.release, t.sprints)) {
        const id = idOf(s.path);
        if (s.projected) sprints.push({ ...row(s, id ?? ""), leftOut: "projected" });
        else if (!id) sprints.push({ ...row(s, ""), leftOut: "noSprint" });
        else if (s.end >= today) sprints.push(row(s, id));
      }
      const next = nextSprintAfterRelease(b.release, t.sprints);
      if (next) after.push(row(next, idOf(next.path) ?? ""));
    }
    // The plan's assignees too: one with no entry and no membership can be given hours (060/FR-008).
    const names = new Map([
      ...(this.current.plan?.model.items ?? []).flatMap((i) =>
        i.assignee ? [[i.assignee.key, i.assignee.name] as const] : [],
      ),
      ...(this.capacityData?.people ?? []).map((p) => [p.key, p.name] as const),
    ]);
    const cfg = readCapacitySettings(this.deps.capacity?.(), `${c.org}/${c.project}`);
    return {
      request: { org: c.org, project: c.project, projectId: c.projectId },
      today,
      sprints,
      after,
      personName: (key) => names.get(key) ?? key,
      units: unitsOf(cfg, this.nameOfField(c, cfg.estimateField ?? b.effortField)),
    };
  }

  /** What People and the drawer draw; undefined until asked for (`setCapacityNeeded`). */
  get capacity(): CapacityData | undefined {
    return this.capacityData;
  }

  /**
   * People or the drawer is shown (or not), 035/FR-023: the capacity is read only while it is, and only when the
   * project's mode asks for it (no mode: no request).
   */
  setCapacityNeeded(shown: boolean): void {
    this.capacityShown = shown;
    if (shown) void this.loadCapacity();
  }

  /**
   * `romeo-azdo.planner.capacity` changed (035/FR-005): the capacity is built again from what is held, with only the
   * reads the new values need (a hand edit of a number asks for nothing).
   */
  rebuildCapacity(): void {
    const c = this.deps.connection();
    // A rule now reads a field the last plan read lacked: read the plan again, as Refresh does.
    if (
      c &&
      this.built &&
      this.activityRuleFields(c).some((f) => !this.readActivityFields.includes(f))
    ) {
      void this.refresh();
      return;
    }
    void this.loadCapacity();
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
      genericLinks: saved.genericLinks ?? false,
      filterArrows: s.filterArrows,
      grouping: saved.grouping ?? "team",
      ...(saved.foldedActivities ? { foldedActivities: saved.foldedActivities } : {}),
      ...(saved.foldedPeople ? { foldedPeople: saved.foldedPeople } : {}),
      ...(saved.openMembers ? { openMembers: saved.openMembers } : {}),
    };
  }

  /** The release of the menu an iteration is planned in (042/FR-015); none: undefined. */
  releaseFor(iteration: string): Release | undefined {
    return releaseOfIteration(this.current.plan?.releases ?? [], iteration);
  }

  /**
   * An item asked for that the plan may not hold (042/FR-014 to FR-016): read once, a Task replaced by its parent.
   * Undefined: it could not be read, no plan was built, or a Task has no parent.
   */
  async readTarget(id: number): Promise<ShowTarget | undefined> {
    const c = this.deps.connection();
    const b = this.built;
    if (!c || !b) return undefined;
    const one = async (of: number): Promise<WorkItem | undefined> =>
      (await this.rows(c.org, [of], { expand: "relations" }))[0];
    try {
      return await withFeature(FEATURE, async () => {
        let item = await one(id);
        const parent = item ? taskParentOf(b.levels, item) : null;
        if (parent !== null) item = parent === undefined ? undefined : await one(parent);
        return item && showTarget(item, b);
      });
    } catch {
      return undefined; // constitution II: no reason is made up
    }
  }

  /** The release the user chose (kept), if any. */
  get chosenRelease(): Release | undefined {
    return this.deps.storage.get<Release>(RELEASE_KEY);
  }

  /** The panel shows or hides: nothing is read while hidden; showing reads what waits. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible) this.capacityShown = false; // a hidden page is destroyed: it asks again when shown
    if (!visible) this.setSuggestionsOpen(false);
    if (visible && this.stale) void this.load();
    else if (visible) void this.readAddedFields(); // one added on another board while hidden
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
    // Folds and open people only live on the page (056/T023): saved for the next plan, nothing is posted.
    const keys = Object.keys(change);
    if (keys.length > 0 && keys.every((k) => UI_ONLY_OPTIONS.has(k))) return;
    this.changed.fire({ kind: "options" });
    if (change.levels) {
      this.stale = true;
      if (this.visible) await this.load();
    } else if (this.current.plan) {
      this.changed.fire({ kind: "state" });
    }
  }

  /**
   * `romeo-azdo.planner.dateFields` changed (033/FR-001): the model is built again from what was
   * read, with no request. The new fields' values arrive with the next load.
   */
  rebuild(): void {
    const plan = this.current.plan;
    if (!this.built || !plan) return;
    this.set({ ...this.current, plan: this.assemble(this.built, this.deps.settings()) });
  }

  /** The Suggestions panel opened or closed (043/FR-017). */
  setSuggestionsOpen(open: boolean): void {
    if (this.familyWanted === open) return;
    this.familyWanted = open;
    if (open) {
      void this.readSuggestionFamily();
      return;
    }
    this.familyGeneration++;
    this.familyState = "idle";
  }

  /** The items the Parent suggestions look at: those of the plan and the children read for it. No request. */
  get suggestionFamily(): SuggestionFamily {
    const b = this.built;
    const reading = this.familyState === "reading";
    const failed = this.familyState === "failed";
    if (!b || failed) return { reading, failed };
    let held = this.familyHeld;
    if (!held || held.of !== b || held.version !== this.familyVersion) {
      const { process, levels, teams, release, tree } = b;
      const items = [...b.items, ...this.extra.values()];
      held = this.familyHeld = {
        of: b,
        version: this.familyVersion,
        input: { process, levels, teams, release, tree, items },
      };
    }
    return { input: held.input, reading, failed };
  }

  /** The children of the plan's Features and Epics that the load left out (043/FR-006, FR-017). */
  private async readSuggestionFamily(): Promise<void> {
    const plan = this.current.plan;
    if (!this.familyWanted || !this.built || !plan) return;
    const generation = ++this.familyGeneration;
    const ids = plan.model.items.flatMap((i) =>
      i.level === "card" || i.level === "group" ? [i.id] : [],
    );
    if (ids.every((id) => this.childrenRead(id))) {
      this.familyState = "idle";
      return;
    }
    this.familyState = "reading";
    this.changed.fire({ kind: "family" });
    let state: "idle" | "failed" = "idle";
    try {
      await withFeature(FEATURE, () => this.readMissingChildren(ids, { byRevision: true }));
    } catch {
      state = "failed"; // no Parent card rather than one from half the children (II)
    }
    if (generation !== this.familyGeneration) return;
    this.familyState = state;
    this.familyVersion++;
    this.changed.fire({ kind: "family" });
  }

  /**
   * The plan as the page would get it with these edits (043/FR-013): the model assembled again on copies of the
   * items held. No request, nothing kept. Undefined: no plan, or an edit that cannot be previewed yet.
   */
  preview(edits: readonly SuggestionEdit[]): PlanSnapshot | undefined {
    const b = this.built;
    if (!b || !this.current.plan) return undefined;
    const changed = new Map<number, Record<string, unknown>>();
    const change = (id: number, field: string, value: unknown): void => {
      changed.set(id, { ...changed.get(id), [field]: value });
    };
    const held = new Map([...this.extra.values(), ...b.items].map((w) => [w.id, w]));
    /** The ids that join the plan's scope, and those that leave it. */
    const joins = new Set<number>();
    const leaves = new Set<number>();
    for (const edit of edits) {
      switch (edit.type) {
        case "move":
          change(edit.id, "System.IterationPath", edit.sprint);
          break;
        case "assign":
          change(edit.id, "System.AssignedTo", this.identityFor(b.items, edit.person));
          break;
        case "teamValue": {
          const field = b.teams[0]?.field ?? "System.AreaPath";
          const value = held.get(edit.parentId)?.fields[field];
          if (value === undefined) return undefined;
          for (const id of edit.ids) {
            change(id, field, value);
            joins.add(id);
          }
          break;
        }
        case "toParentIteration": {
          const path = held.get(edit.parentId)?.fields["System.IterationPath"];
          if (path === undefined) return undefined;
          for (const id of edit.ids) {
            change(id, "System.IterationPath", path);
            leaves.add(id);
          }
          break;
        }
        case "reparent":
          for (const id of edit.ids) {
            change(id, "System.Parent", edit.partId);
            joins.add(id);
          }
          break;
      }
    }
    // A child read only for the card is drawn too.
    const read = [...joins].flatMap((id) => {
      const w = this.extra.get(id);
      return w && !b.items.some((i) => i.id === id) ? [w] : [];
    });
    const items = [...b.items, ...read].map((w) => {
      const fields = changed.get(w.id);
      return fields ? { ...w, fields: { ...w.fields, ...fields } } : w;
    });
    const scope = [...new Set([...b.scope, ...joins])].filter((id) => !leaves.has(id));
    return this.assemble({ ...b, items, scope }, this.deps.settings()).snapshot;
  }

  /** `System.AssignedTo` of a person by key: as an item read already holds it (photo included), else made. */
  private identityFor(items: readonly WorkItem[], key: string): unknown {
    const held = items.find((w) => assigneeOf(w.fields["System.AssignedTo"])?.key === key);
    if (held) return held.fields["System.AssignedTo"];
    const who = this.personOf(key);
    const signIn = who?.signIn;
    return {
      ...(signIn?.toLowerCase() === key ? {} : { id: key }),
      ...(signIn ? { uniqueName: signIn } : {}),
      displayName: who?.name ?? key,
    };
  }

  /**
   * A link edit went through (034, FR-007): both ends' relations are patched in what was read, the model is built
   * again from it (links, lateness, badges) with no request, and the state changes so the page gets `plan` again.
   */
  applyLinkEdit(edit: LinkEdit): void {
    const c = this.deps.connection();
    const plan = this.current.plan;
    if (!c || !this.built || !plan) return;
    const url = (id: number): string =>
      `https://dev.azure.com/${encodeURIComponent(c.org)}/_apis/wit/workItems/${String(id)}`;
    const ends = new Set(editEnds(edit));
    const patch = (w: WorkItem): WorkItem =>
      ends.has(w.id) ? { ...w, relations: relationsAfter(w.relations ?? [], w.id, edit, url) } : w;
    this.built = { ...this.built, items: this.built.items.map(patch) };
    for (const [id, w] of this.extra) if (ends.has(id)) this.extra.set(id, patch(w));
    this.set({ ...this.current, plan: this.assemble(this.built, this.deps.settings()) });
  }

  /**
   * The items of these ids through the shared reader (036): the rows land in the layer for every
   * store. `force`: read again whatever the layer holds (a load, as before the change feed exists).
   * A fields read gives the item without relations, as the batch read did.
   */
  private async rows(
    org: string,
    ids: readonly number[],
    shape: { fields: readonly string[] } | { expand: "relations" },
    force = true,
  ): Promise<WorkItem[]> {
    const reader = readerFor(org, this.deps.gateway);
    const relations = "expand" in shape;
    await reader.want(ids, relations ? [] : shape.fields, { relations, feature: FEATURE, force });
    reader.layer.use("planner", [...this.held, ...this.extra.keys(), ...ids]);
    this.usedIn = reader.layer;
    return ids.flatMap((id) => {
      const row = reader.collections.workItems.get(workItemKey(org, id));
      if (!row) return [];
      const item = rowToItem(row);
      if (relations) return [item];
      const { relations: _r, ...plain } = item;
      return [plain];
    });
  }

  private rowSub: { org: string; dispose(): void } | undefined;

  /**
   * The plan follows the rows (036): an item of the plan that another store wrote or read at a
   * higher revision (a state moved in Details) takes the row's fields, and the model is built
   * again once per microtask, with no request. Relations stay as the load read them.
   */
  private watchRows(org: string): void {
    if (this.rowSub?.org === org) return;
    this.rowSub?.dispose();
    const sub = watchWorkItems(
      readerFor(org, this.deps.gateway),
      (ids) => this.followRows(org, ids),
      () => new Set([...this.held, ...this.extra.keys()]),
    );
    this.rowSub = { org, dispose: () => sub.dispose() };
  }

  private followRows(org: string, ids: ReadonlySet<number>): void {
    const b = this.built;
    const plan = this.current.plan;
    if (!b || !plan || this.current.loading) return;
    const rows = readerFor(org, this.deps.gateway).collections.workItems;
    let changed = false;
    const take = (w: WorkItem): WorkItem => {
      const row = ids.has(w.id) ? rows.get(workItemKey(org, w.id)) : undefined;
      if (!row || row.rev <= (w.rev ?? 0)) return w;
      changed = true;
      return { ...w, rev: row.rev, fields: { ...w.fields, ...row.fields } };
    };
    const items = b.items.map(take);
    for (const [id, w] of this.extra) this.extra.set(id, take(w));
    if (!changed) return;
    this.built = { ...b, items };
    this.set({ ...this.current, plan: this.assemble(this.built, this.deps.settings()) });
  }

  private usedIn: { release(owner: string): void } | undefined;

  dispose(): void {
    this.usedIn?.release("planner");
    this.rowSub?.dispose();
    this.rowSub = undefined;
    this.fieldsSub?.dispose();
    this.changed.dispose();
  }

  /** True when every child of the Feature or Epic was read (033/FR-012, FR-013). */
  childrenRead(id: number): boolean {
    if (this.readChildren.has(id)) return true;
    const kids = this.relationKids.get(id);
    return kids !== undefined && kids.every((k) => this.held.has(k) || this.extra.has(k));
  }

  /**
   * Reads the children of the Features and Epics whose children are not yet read: their relations in
   * batches of 200, then the children the plan does not hold in batches of 200 (033/FR-013). Returns
   * each one's children (the plan's and the read ones).
   */
  async readMissingChildren(
    ids: readonly number[],
    opts: { byRevision?: boolean } = {},
  ): Promise<Map<number, WorkItem[]>> {
    const c = this.deps.connection();
    const out = new Map<number, WorkItem[]>();
    const b = this.built;
    if (!c || !b) return out;
    /** Replaced by a load, which reads the items again: an older answer is then dropped. */
    const loadOf = this.readChildren;
    const missing = [...new Set(ids)].filter((id) => !this.childrenRead(id));
    if (missing.length > 0) {
      // Relations only for what the load did not read them for.
      const unknown = missing.filter((id) => !this.relationKids.has(id));
      for (const p of await this.rows(c.org, unknown, { expand: "relations" }))
        this.relationKids.set(p.id, parseRelations(p.relations).children);
      const known = new Set([...this.held, ...this.extra.keys()]);
      const need = [...new Set(missing.flatMap((id) => this.relationKids.get(id) ?? []))].filter(
        (id) => !known.has(id),
      );
      // The teams' fields are not always the area (043/FR-006).
      const fields = [
        ...new Set([
          ...ITEM_FIELDS,
          ...b.teams.map((t) => t.field),
          ...dateFieldNames(this.deps.settings().dateFields),
        ]),
      ];
      // By revision: what the disk keeps at this one is not read again (043/FR-017).
      const children = opts.byRevision
        ? await this.readRevisions(c, need, fields, b.levels)
        : await this.rows(c.org, need, { fields });
      if (loadOf !== this.readChildren) return out;
      for (const w of children) this.extra.set(w.id, w);
      for (const id of missing) this.readChildren.set(id, this.relationKids.get(id) ?? []);
    }
    const byId = new Map(
      [...(this.built ?? b).items, ...this.extra.values()].map((w) => [w.id, w]),
    );
    for (const id of ids) {
      const kids = this.readChildren.get(id) ?? this.relationKids.get(id);
      if (kids)
        out.set(
          id,
          kids.flatMap((k) => (byId.has(k) ? [byId.get(k) as WorkItem] : [])),
        );
    }
    return out;
  }

  /** The planner teams of the plan on screen, with their ids and dated sprints (040); no request. */
  get sprintTeams(): { name: string; id: string; workingDays: string[]; sprints: TeamSprint[] }[] {
    const b = this.built;
    if (!b) return [];
    return b.people.map(({ name, id, workingDays }) => ({
      name,
      id,
      workingDays,
      sprints: b.sprints.filter((s) => s.team === name),
    }));
  }

  /** Iterations were created or deleted (040): the next load reads the iteration tree again. */
  forgetIterations(): void {
    this.tree.clear();
  }

  /** The Refresh button: forgets the metadata kept in memory and reads again. */
  async refresh(): Promise<void> {
    this.tree.clear();
    this.catalogue.clear();
    this.people.clear();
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
      if (plan && this.capacityShown) void this.loadCapacity();
      if (plan) void this.readSuggestionFamily();
      if (plan) void this.readAddedFields(); // one added meanwhile, or one the batch could not carry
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
      ...(l.team.defaultValue ? { defaultValue: l.team.defaultValue } : {}),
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

    const root = await this.tree.get(c.org, `${c.org}/${c.project}`.toLowerCase(), () =>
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

    const activityFields = this.activityRuleFields(c);
    // The added fields join the batch (062/FR-026): only listed ones, and none whose own read failed. No added
    // field, no read of the catalogue.
    const added = this.addedRefs();
    let fieldDefs: FilterField[] | undefined;
    let fieldDefsFailed = false;
    if (added.length) {
      try {
        fieldDefs = await this.readFieldDefs(c, levels, backlog.fieldRoles.effort);
      } catch {
        fieldDefsFailed = true;
      }
    }
    const addedKeys = new Set(added.map((ref) => ref.toLowerCase()));
    let batched = (fieldDefs ?? [])
      .filter((f) => {
        const key = f.ref.toLowerCase();
        return addedKeys.has(key) && !this.failedFields.has(key);
      })
      .map((f) => f.ref);
    const fields = [
      ...new Set([
        ...ITEM_FIELDS,
        ...teams.map((t) => t.field),
        ...(backlog.fieldRoles.effort ? [backlog.fieldRoles.effort] : []),
        ...dateFieldNames(settings.dateFields),
        ...activityFields,
      ]),
    ];
    this.readActivityFields = activityFields;
    this.draftFields = new Map();
    this.draftFieldNames = new Set();
    this.readChildren = new Map(); // the items are read again: the move reads the children the plan lacks
    this.relationKids = new Map();
    this.extra.clear();
    let items: WorkItem[];
    try {
      items = await this.readItems(c, wiql.ids, levels, [...new Set([...fields, ...batched])]);
    } catch (e) {
      // Only a refusal: offline or throttled, the same batch again would only cost more.
      if (batched.length === 0 || !isAzdoError(e, "http") || e.status !== 400) throw e;
      // A field Azure DevOps refuses must not break the plan: read without them, then each alone.
      batched = [];
      items = await this.readItems(c, wiql.ids, levels, fields);
    }
    this.held = new Set(items.map((i) => i.id));
    const typeFieldTypes = datesEnabled(settings.dateFields)
      ? await this.readTypeFieldTypes(c, [
          ...(levels.card?.types ?? []),
          ...(levels.group?.types ?? []),
        ])
      : new Map<string, Map<string, string>>();
    const built: Built = {
      process,
      levels,
      teams,
      ...(backlog.fieldRoles.effort ? { effortField: backlog.fieldRoles.effort } : {}),
      ...(backlog.fieldRoles.remainingWork
        ? { remainingField: backlog.fieldRoles.remainingWork }
        : {}),
      ...(backlog.fieldRoles.activity ? { activityField: backlog.fieldRoles.activity } : {}),
      people: teamsLoaded.map(({ ref, loaded: l }) => ({
        name: ref.name,
        id: ref.id,
        workingDays: l.team.workingDays,
        sprints: l.team.sprints,
      })),
      tree,
      release,
      releases,
      sprints,
      items,
      scope: wiql.ids,
      typeFieldTypes,
    };
    if (this.filterTypesAsked) built.effortTypes = await this.readEffortTypes(c, built);
    this.built = built;
    this.fieldDefs = fieldDefs;
    this.fieldDefsFailed = fieldDefsFailed;
    this.heldFields = new Set(batched.map((ref) => ref.toLowerCase()));
    this.watchRows(c.org);
    const plan = this.assemble(built, settings);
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
   * Which types have the Effort field, for "None" (062/FR-007, FR-026): read when a filter list first needs it,
   * never by a load before that. It joins the snapshot.
   */
  async readFilterTypes(): Promise<void> {
    const c = this.deps.connection();
    const b = this.built;
    if (!c || !b) return;
    this.filterTypesAsked = true;
    const effortTypes = await withFeature(FEATURE, () => this.readEffortTypes(c, b));
    const now = this.built;
    const other = this.deps.connection();
    if (!now || other?.org !== c.org || other.project !== c.project) return;
    this.built = { ...now, effortTypes };
    this.set({ ...this.current, plan: this.assemble(this.built, this.deps.settings()) });
  }

  /** The requirement types with the Effort field; a type whose fields cannot be read is left out (unknown). */
  private async readEffortTypes(c: Connection, b: Built): Promise<string[]> {
    const ref = b.effortField?.toLowerCase();
    if (!ref) return [];
    const types = b.levels.requirement?.types ?? [];
    const has = await Promise.all(
      types.map((t) =>
        this.catalogue.typeFields(c.org, c.project, t).then(
          (list) => list.some((f) => f.referenceName.toLowerCase() === ref),
          () => false,
        ),
      ),
    );
    return types.filter((_, i) => has[i]);
  }

  /**
   * A person by key (identity id) or sign-in name (035/FR-015): the sign-in name an assignee write takes and the name
   * the dialog shows, from the Capacity pages, else from the plan's assignees. None: not known.
   */
  personOf(key: string): { signIn?: string; name?: string } | undefined {
    const k = key.toLowerCase();
    const member = this.capacityData?.people?.find(
      (p) => p.key === k || p.signIn?.toLowerCase() === k,
    );
    if (member) return { ...(member.signIn ? { signIn: member.signIn } : {}), name: member.name };
    const item = this.current.plan?.model.items.find(
      (i) => i.assignee && (i.assignee.key === k || i.assignee.signIn?.toLowerCase() === k),
    )?.assignee;
    return item ? { ...(item.signIn ? { signIn: item.signIn } : {}), name: item.name } : undefined;
  }

  /** The requirements and bugs of the release as the activity rules see them (FR-011). */
  private activityItems(b: Built): { id: number; item: ActivityItem }[] {
    const raw = new Map(b.items.map((w) => [w.id, w.fields]));
    return (this.current.plan?.model.items ?? [])
      .filter((i) => (i.level === "requirement" || i.level === "bug") && !i.outside)
      .map((i) => {
        const fields = { ...raw.get(i.id), ...this.draftFields.get(i.id) };
        const tagText = fields["System.Tags"];
        const tags =
          typeof tagText === "string"
            ? tagText
                .split(";")
                .map((t) => t.trim())
                .filter(Boolean)
            : (i.tags ?? []);
        return {
          id: i.id,
          item: { tags, ...(i.areaPath ? { areaPath: i.areaPath } : {}), title: i.title, fields },
        };
      });
  }

  /**
   * How many requirements and bugs of the release the activity rules being edited give no activity (035/FR-011): the
   * dialog's count before Save. A field the plan read lacked is read once for them. None: no plan or no Activities.
   */
  async unmatchedFor(rules: readonly ActivityRule[]): Promise<number | undefined> {
    const c = this.deps.connection();
    const b = this.built;
    const activities = this.capacityData?.activities;
    if (!c || !b || !activities?.length) return undefined;
    const wanted = [
      ...new Set(rules.flatMap((r) => (r.source === "field" && r.field ? [r.field] : []))),
    ].filter(
      (f) =>
        !ITEM_FIELDS.includes(f) &&
        !this.readActivityFields.includes(f) &&
        !this.draftFieldNames.has(f),
    );
    const ids = this.activityItems(b).map((s) => s.id);
    if (wanted.length && ids.length) {
      for (const w of await this.rows(c.org, ids, { fields: wanted }, false))
        this.draftFields.set(w.id, { ...this.draftFields.get(w.id), ...w.fields });
      for (const f of wanted) this.draftFieldNames.add(f);
    }
    return unmatchedCount(
      this.activityItems(b).map((s) => s.item),
      rules,
      activities,
    );
  }

  /**
   * The known values for an activity rule of one source (035/FR-020), read only when the dialog asks (a rule of that
   * source is being edited). Tag: the project's tags (API-WI-13); tag prefix: the prefixes before a `:`; area: the
   * area paths (API-TEAM-22); field: the picklist fields of the requirement types, then one field's values
   * (API-PROCX-26); title: the starts of the loaded titles, as patterns. Throws when a read fails.
   */
  async ruleValues(source: ActivityRuleSource, field?: string): Promise<string[]> {
    const c = this.deps.connection();
    if (!c) return [];
    const { gateway } = this.deps;
    const sort = (v: Iterable<string>) => [...new Set(v)].sort((a, b) => a.localeCompare(b));
    switch (source) {
      case "tag":
        return sort(await projectTags(gateway, c.org, c.project));
      case "tagPrefix": {
        const tags = await projectTags(gateway, c.org, c.project);
        return sort(tags.flatMap((t) => (t.includes(":") ? [t.slice(0, t.indexOf(":") + 1)] : [])));
      }
      case "area":
        return areaItemPaths(await areaTree(gateway, c.org, c.project));
      case "title": {
        const out: string[] = [];
        for (const i of this.current.plan?.model.items ?? []) {
          if (i.level !== "requirement" && i.level !== "bug") continue;
          const m = /^\[([^\]]{1,30})\]/.exec(i.title) ?? /^([^:]{1,30}):/.exec(i.title);
          if (m?.[1]) out.push(i.title.startsWith("[") ? `^\\[${m[1]}\\]` : `^${m[1]}:`);
        }
        return sort(out);
      }
      case "field": {
        const types = this.built?.levels.requirement?.types ?? [];
        const ref = { org: c.org, project: c.project, templateTypeId: c.templateTypeId };
        if (field) {
          const lists = await Promise.all(
            types.map((t) => this.deps.process.activityValues(ref, t, field)),
          );
          return sort(lists.flat());
        }
        const lists = await Promise.all(types.map((t) => typeFields(gateway, c.org, c.project, t)));
        return sort(
          lists.flat().flatMap((f) => (f.allowedValues.length > 0 ? [f.referenceName] : [])),
        );
      }
    }
  }

  /**
   * Why the settings cannot be saved (035/FR-005, FR-009), or undefined: the estimate field must be a number field
   * of the requirement level's types, and Task hours needs the Activity and Remaining Work roles.
   */
  async checkCapacity(cfg: ProjectCapacity): Promise<string | undefined> {
    const b = this.built;
    const c = this.deps.connection();
    if (!b || !c) return undefined; // nothing loaded to check against
    if (cfg.mode === "taskHours" && !(b.remainingField && b.activityField))
      return "Task hours needs the Activity and Remaining Work fields, and this process does not have both.";
    if (cfg.estimateField) {
      const types = b.levels.requirement?.types ?? [];
      const fields = await this.readTypeFieldTypes(c, types);
      const ref = cfg.estimateField.toLowerCase();
      const ok =
        types.length > 0 &&
        types.every((t) => {
          for (const [name, members] of fields) {
            if (name.toLowerCase() !== t.toLowerCase()) continue;
            for (const [f, kind] of members)
              if (f.toLowerCase() === ref) return kind === "double" || kind === "integer";
          }
          return false;
        });
      if (!ok)
        return `${cfg.estimateField} is not a number field of every ${b.levels.requirement?.name ?? "requirement"} type.`;
    }
    return undefined;
  }

  /** The fields the activity rules read (035/FR-011): none unless a capacity mode is set and a rule uses them. */
  private activityRuleFields(c: Connection): string[] {
    const cfg = readCapacitySettings(this.deps.capacity?.(), `${c.org}/${c.project}`);
    if (!cfg.mode) return [];
    return cfg.activityRules.flatMap((r) => (r.source === "field" && r.field ? [r.field] : []));
  }

  private setCapacity(data: CapacityData): void {
    this.capacityData = data;
    this.capacityReadFailed = false;
    this.changed.fire({ kind: "capacity" });
  }

  private async loadCapacity(): Promise<void> {
    const c = this.deps.connection();
    const b = this.built;
    if (!c || !b || !this.capacityShown) return;
    const generation = ++this.capacityGeneration;
    const cfg = readCapacitySettings(this.deps.capacity?.(), `${c.org}/${c.project}`);
    if (!cfg.mode) {
      this.setCapacityBusy(false);
      this.setCapacity({
        availability: [],
        loads: [],
        velocity: [],
        activities: [],
        ...(await this.flags(b, cfg)),
      });
      return;
    }
    this.setCapacityBusy(true);
    try {
      const data = await withFeature(FEATURE, () => this.buildCapacity(c, b, cfg));
      if (generation === this.capacityGeneration) this.setCapacity(data);
    } catch {
      // A failed read keeps what is drawn: load only, never a false warning (II).
      if (generation === this.capacityGeneration)
        this.capacityReadFailed = cfg.mode === "pbiEstimates";
    } finally {
      if (generation === this.capacityGeneration) this.setCapacityBusy(false);
    }
  }

  /** The reads of the mode (held ones are free), then availability, loads and velocity from the pure modules. */
  private async buildCapacity(
    c: Connection,
    b: Built,
    cfg: ProjectCapacity,
  ): Promise<CapacityData> {
    const mode = cfg.mode;
    const today = (this.deps.today ?? (() => dayOfDate(new Date())))();
    const taskHours = mode === "taskHours";
    const taskTypes = b.levels.task?.types ?? [];
    const requirementTypes = b.levels.requirement?.types ?? [];
    const estimateField = cfg.estimateField ?? b.effortField;
    const velocitySprints = cfg.conversion.kind === "velocity" ? cfg.conversion.sprints : 0;

    const teams = b.teams.flatMap((t) => {
      const info = b.people.find((p) => p.name === t.name);
      if (!info) return [];
      const inRelease = sprintsInRelease(b.release, t.sprints);
      // The Capacity pages: from the team's current sprint to the release's end, by iteration id.
      const sprints = inRelease.map((s) => ({
        s,
        id: info.sprints.find((x) => x.path.toLowerCase() === s.path.toLowerCase())?.id,
      }));
      const pages = sprints.flatMap(({ s, id }) => (s.end >= today && id ? [{ id }] : []));
      const past = velocitySprints > 0 ? lastPastSprints(t.sprints, today, velocitySprints) : [];
      const next = nextSprintStart(t.sprints, today);
      return [
        {
          sprints,
          working: info.workingDays,
          team: {
            id: info.id,
            name: t.name,
            areas: t.areas.map((a) => ({
              field: t.field,
              value: a.value,
              includeChildren: a.includeChildren,
            })),
            pages,
            taskPaths: inRelease.map((s) => s.path),
            pastPaths: past.map((s) => s.path),
            ...(next === undefined ? {} : { velocityUntil: next * 86_400_000 }),
          },
        },
      ];
    });

    const planItems = (this.current.plan?.model.items ?? []).filter(
      (i) => (i.level === "requirement" || i.level === "bug") && !i.outside && i.team,
    );
    const request: CapacityRequest = {
      org: c.org,
      project: c.project,
      projectId: c.projectId,
      teams: teams.map((t) => t.team),
      ...(taskHours && taskTypes.length > 0
        ? {
            tasks: {
              types: taskTypes,
              removedStates: removedStates(b.process),
              ...(b.remainingField ? { remainingField: b.remainingField } : {}),
              ...(b.activityField ? { activityField: b.activityField } : {}),
            },
          }
        : {}),
      ...(!taskHours && velocitySprints > 0 && estimateField && requirementTypes.length > 0
        ? {
            velocity: {
              types: requirementTypes,
              completedStates: completedStates(b.process, requirementTypes),
              estimateField,
            },
          }
        : {}),
      // The assignee comes with the plan; only an estimate field other than the plan's effort needs a read.
      ...(!taskHours && cfg.estimateField && cfg.estimateField !== b.effortField
        ? { items: { ids: planItems.map((i) => i.id), estimateField: cfg.estimateField } }
        : {}),
    };
    const taskType = taskTypes[0];
    const [read, activities] = await Promise.all([
      this.people.read(request),
      taskType && b.activityField
        ? this.deps.process
            .activityValues(
              { org: c.org, project: c.project, templateTypeId: c.templateTypeId },
              taskType,
              b.activityField,
            )
            .catch(() => [] as string[])
        : Promise.resolve([] as string[]),
    ]);

    const availability: Availability[] = [];
    const people = new Map<string, string>();
    const signIns = new Map<string, string>();
    const photos = new Map<string, string>();
    const loads: CapacityLoad[] = [];
    const velocity: CapacityData["velocity"] = [];
    for (const { team, sprints, working } of teams) {
      for (const { s, id } of sprints) {
        const page = id && s.end >= today ? read.pages.get(`${team.id}/${id}`) : undefined;
        for (const m of page?.capacity?.teamMembers ?? []) {
          const person = personKey(m.teamMember);
          if (!person) continue;
          if (m.teamMember.displayName) people.set(person, m.teamMember.displayName);
          if (m.teamMember.uniqueName) signIns.set(person, m.teamMember.uniqueName);
          const photo = descriptorOf(m.teamMember);
          if (photo) photos.set(person, photo);
          availability.push(
            availabilityOf({
              team: team.name,
              member: { person, activities: m.activities ?? [], daysOff: m.daysOff ?? [] },
              sprint: { path: s.path, start: s.start, finish: s.end },
              ...(working.length > 0 ? { workingDays: working } : {}),
              teamDaysOff: page?.teamDaysOff ?? [],
              ...(taskHours && s.start <= today ? { fromToday: today } : {}),
            }),
          );
        }
      }
      for (const row of read.tasks.get(team.id) ?? []) {
        const category = classify(b.process, row.type, row.state);
        const amount = row.remaining ?? (category === "Completed" ? 0 : undefined);
        const item: LoadItem = {
          id: row.id,
          category,
          ...(row.assignee ? { assignee: row.assignee } : {}),
          ...(row.activity ? { activity: row.activity } : {}),
          ...(amount === undefined ? {} : { amount }),
        };
        loads.push({ team: team.name, sprint: row.sprint, item });
      }
      if (!taskHours && cfg.conversion.kind === "velocity") {
        const totals = read.velocity.get(team.id);
        const value = totals ? velocityOf(totals, cfg.conversion.sprints) : undefined;
        velocity.push({ team: team.name, ...(value === undefined ? {} : { value }) });
      }
    }
    if (!taskHours) {
      for (const i of planItems) {
        const held = read.items.get(i.id);
        const amount =
          cfg.estimateField && cfg.estimateField !== b.effortField ? held?.amount : i.effort;
        const item: LoadItem = {
          id: i.id,
          category: classify(b.process, i.type, i.state),
          ...(i.assignee ? { assignee: i.assignee.key } : {}),
          ...(amount === undefined ? {} : { amount }),
        };
        loads.push({ team: i.team ?? "", sprint: i.iterationPath, item });
      }
    }
    // Who takes part and the items assigned outside (045/FR-004, FR-019): from the reads just made; the members
    // (cached by the team store) only tell "not a member" from "no capacity" and fill the "Not taking part" list.
    const members = await this.membersOf(
      c,
      teams.map((t) => t.team.id),
    );
    const participation: SprintParticipation[] = [];
    const outside: Record<string, OutsideCard> = {};
    for (const { team, sprints } of teams) {
      for (const { s, id } of sprints) {
        const page = id && s.end >= today ? read.pages.get(`${team.id}/${id}`) : undefined;
        if (!id || !page?.capacity) continue;
        const people = peopleOf(page.capacity);
        const memberKeys = members[team.id];
        participation.push(
          sprintParticipation({
            teamId: team.id,
            team: team.name,
            sprintId: id,
            sprint: s.name,
            people,
            ...(memberKeys ? { members: memberKeys } : {}),
          }),
        );
        Object.assign(
          outside,
          outsideCards({
            items: loads
              .filter(
                (l) => l.team === team.name && l.sprint.toLowerCase() === s.path.toLowerCase(),
              )
              .map((l) => l.item)
              // Work finished in the release iteration may be months old: not "outside" (060/FR-005).
              .filter((i) => !s.wholeRelease || isOpenCategory(i.category)),
            people,
            ...(memberKeys ? { members: memberKeys } : {}),
            team: team.name,
            sprint: s.name,
          }),
        );
      }
    }
    // The activity of each requirement and bug (FR-011): the first rule that names an allowed Activity.
    const itemActivities: Record<string, string> = {};
    let unmatched = 0;
    for (const { id, item } of this.activityItems(b)) {
      const activity = activityOf(item, cfg.activityRules, activities);
      if (activity === undefined) unmatched++;
      else itemActivities[String(id)] = activity;
    }
    await this.numericFieldsOf(c); // the estimate field's display name, for the unit default
    const data: CapacityData = {
      ...(mode ? { mode } : {}),
      conversion: inTimeUnit(cfg.conversion, cfg.timeUnit),
      units: unitsOf(cfg, this.nameOfField(c, estimateField)),
      itemActivities,
      unmatched,
      availability,
      loads,
      velocity,
      activities,
      participation,
      outside,
      assignedOutside: Object.keys(outside).length,
      people: [...people].map(([key, name]) => ({
        key,
        name,
        ...(signIns.has(key) ? { signIn: signIns.get(key) } : {}),
        ...(photos.has(key) ? { photo: photos.get(key) } : {}),
      })),
      ...(this.deps.activityCapacity?.() === "perActivity"
        ? { activityCapacity: "perActivity" as const }
        : {}),
      ...(await this.flags(b, cfg)),
    };
    return data;
  }

  /** The members of the planner teams by team id (cached reads); {} when they cannot be read. */
  private async membersOf(
    c: { org: string; project: string; projectId: string },
    teamIds: string[],
  ): Promise<Record<string, string[]>> {
    const read = this.deps.teams.teamMembers;
    if (!read) return {};
    const out: Record<string, string[]> = {};
    await Promise.all(
      teamIds.map(async (id) => {
        try {
          const list = await read.call(this.deps.teams, c, { id, name: id });
          out[id] = list.flatMap(({ identity }) => {
            const key = personKey(identity);
            return key ? [key] : [];
          });
        } catch {
          // Unknown members: every assignee counts as a member.
        }
      }),
    );
    return out;
  }

  /** The project's numeric fields by project key, read once per session; undefined: not read or the read failed. */
  private readonly numericFields = new Map<string, Promise<readonly ProjectField[] | undefined>>();
  private readonly fieldNames = new Map<string, Map<string, string>>();

  /** The estimate candidates of the project (048): integer and double fields, no picklists, no system counters. */
  private async numericFieldsOf(c: Connection): Promise<readonly ProjectField[] | undefined> {
    const read = this.deps.projectFields;
    if (!read) return undefined;
    const key = `${c.org}/${c.project}`;
    let p = this.numericFields.get(key);
    if (!p) {
      p = read(c.org, c.project).then(
        (all) => {
          const fields = all.filter(isEstimateCandidate);
          this.fieldNames.set(
            key,
            new Map(fields.map((f) => [f.referenceName.toLowerCase(), f.name])),
          );
          return fields;
        },
        () => undefined, // constitution II: silent, today's list
      );
      this.numericFields.set(key, p);
    }
    return p;
  }

  /** The display name of an estimate field when the project's fields are known; else its reference name. */
  private nameOfField(c: Connection, ref: string | undefined): string | undefined {
    if (!ref) return ref;
    return this.fieldNames.get(`${c.org}/${c.project}`)?.get(ref.toLowerCase()) ?? ref;
  }

  /** What the dialog needs: the settings as saved, Task hours available, the requirement level's own name, the fields. */
  private async flags(
    b: Built,
    cfg: ProjectCapacity,
  ): Promise<
    Pick<
      CapacityData,
      "taskHoursAvailable" | "requirementType" | "settings" | "projectKey" | "estimateFields"
    >
  > {
    // The level's default type, not its first one (a process may list another type first).
    const name = b.levels.requirement?.defaultType ?? b.levels.requirement?.types[0];
    const c = this.deps.connection();
    const known = c ? await this.numericFieldsOf(c) : undefined;
    const nameOf = (ref: string) =>
      known?.find((f) => f.referenceName.toLowerCase() === ref.toLowerCase())?.name ??
      ref.split(".").pop() ??
      ref;
    // The role's field first, the chosen one always there, then the project's numeric fields by name.
    const refs = [
      b.effortField,
      cfg.estimateField,
      ...[...(known ?? [])]
        .sort((x, y) => x.name.localeCompare(y.name))
        .map((f) => f.referenceName),
    ].filter(
      (r, i, all): r is string =>
        !!r && all.findIndex((o) => o?.toLowerCase() === r.toLowerCase()) === i,
    );
    return {
      taskHoursAvailable: !!(b.remainingField && b.activityField),
      ...(name ? { requirementType: name } : {}),
      settings: cfg,
      ...(c ? { projectKey: `${c.org}/${c.project}` } : {}),
      estimateFields: refs.map((ref) => ({
        ref,
        name: nameOf(ref),
        ...(ref === b.effortField ? { role: true } : {}),
      })),
    };
  }

  private assemble(b: Built, settings: PlannerSettings): LoadedPlan {
    const model = buildPlannerModel({
      process: b.process,
      levels: b.levels,
      teams: b.teams,
      ...(b.effortField ? { effortField: b.effortField } : {}),
      tree: b.tree,
      release: b.release,
      items: b.items,
      scopeIds: b.scope,
      epicColours: settings.epicColours,
    });
    const inRelease = sprintsInRelease(b.release, b.sprints);
    const overlaps = b.teams.flatMap((t) => teamOverlaps(t.name, inRelease));
    const cadences = buildCadences(
      inRelease,
      b.teams.map((t) => t.name),
      model.range?.end ?? 0,
    );
    return {
      ...(b.effortField ? { effortField: b.effortField } : {}),
      release: b.release,
      releases: b.releases,
      levels: b.levels,
      model,
      cadences,
      sprints: b.sprints,
      teams: b.teams.map((t) => t.name),
      owners: b.teams.map(({ name, field, areas, defaultValue }) => ({
        name,
        field,
        areas,
        ...(defaultValue ? { defaultValue } : {}),
      })),
      epicColours: settings.epicColours,
      snapshot: toPlanSnapshot({
        types: b.process.types,
        release: b.release,
        levels: b.levels,
        cadences,
        overlaps,
        model,
        ...this.addedFieldsOf(b),
        ...(b.effortTypes ? { typesWith: { effort: b.effortTypes } } : {}),
      }),
      dateFields: settings.dateFields,
      dateSources: dateSourcesOf(b, model.items, settings.dateFields),
      typeFieldTypes: b.typeFieldTypes,
      dateFieldProblems:
        b.typeFieldTypes.size === 0
          ? []
          : [...b.typeFieldTypes.keys()].flatMap((type) =>
              dateFieldProblems(b.typeFieldTypes, type, settings.dateFields),
            ),
    };
  }

  /**
   * The card and group types' fields with their types, for the named date fields (033/FR-001):
   * the project's fields (the field's type) and each type's field list, from the catalogue;
   * read only when the setting names a field.
   */
  private async readTypeFieldTypes(
    c: Connection,
    types: readonly string[],
  ): Promise<TypeFieldTypes> {
    const all = await this.catalogue.projectFields(c.org, c.project);
    const kinds = new Map(all.map((f) => [f.referenceName, f.type]));
    const out = new Map<string, Map<string, string>>();
    for (const type of new Set(types)) {
      const list = await this.catalogue.typeFields(c.org, c.project, type);
      out.set(type, new Map(list.map((f) => [f.referenceName, kinds.get(f.referenceName) ?? ""])));
    }
    return out;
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
      const read = await this.readRevisions(c, wanted, fields, levels);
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
    levels: PlannerLevels,
  ): Promise<WorkItem[]> {
    const { gateway, disk } = this.deps;
    // The kept copy holds the fields it was read with: the field list is part of its key (a field added since,
    // such as the assignee, is read again).
    const fieldSig = `+${hash([...fields].sort().join(","))}`;
    // The links between items are read fresh with the revisions: adding one raises no `rev` (API-WI-5).
    const [head, links] = await Promise.all([
      this.rows(c.org, ids, { fields: FRESH_FIELDS }),
      queryLinks(gateway, c.org, c.project, ids),
    ]);
    const heads = new Map(head.map((h) => [h.id, h]));
    const readable = ids.filter((id) => heads.has(id));
    // The Features and Epics (card and group levels) come with their relations, not with `fields`
    // (the API takes both together never); the child ids give `childrenRead` (033/FR-013). Their
    // links can change with no new revision (API-WI-25), so they are not kept on disk.
    const rich = new Set(
      [...(levels.card?.types ?? []), ...(levels.group?.types ?? [])].map((t) => t.toLowerCase()),
    );
    const isRich = (id: number): boolean => {
      const t = heads.get(id)?.fields["System.WorkItemType"];
      return typeof t === "string" && rich.has(t.toLowerCase());
    };
    const withRelations = readable.filter(isRich);
    const plain = readable.filter((id) => !isRich(id));
    const relations = new Map(
      (await this.rows(c.org, withRelations, { expand: "relations" })).map(
        (f) => [f.id, f] as const,
      ),
    );
    for (const [id, f] of relations)
      this.relationKids.set(id, parseRelations(f.relations).children);
    const read = (missing: number[]) =>
      this.rows(c.org, missing, { fields }).then((full) => new Map(full.map((f) => [f.id, f])));
    const kept = disk
      ? await disk.readManyThrough({
          ids: plain,
          perRequest: 200,
          key: (id) =>
            diskKey(c.org, c.project, "plannerItem", `${id}@${heads.get(id)?.rev ?? 0}${fieldSig}`),
          read,
          keep: () => ({ final: true }),
        })
      : await read(plain);
    return readable.flatMap((id) => {
      const full = relations.get(id) ?? kept.get(id);
      const h = heads.get(id);
      if (!full || !h) return [];
      const fields = { ...full.fields, ...h.fields };
      // No parent now: the kept copy's parent is stale (the swap kept the rev).
      if (!("System.Parent" in h.fields)) delete fields["System.Parent"];
      // A Feature or Epic keeps all its relations (children too); the others get their links.
      const rels = relations.get(id)?.relations ?? links.get(id) ?? [];
      return [{ id, rev: h.rev, fields, relations: rels } as WorkItem];
    });
  }
}
