import { isAzdoError } from "../azdo/errors";
import { queryIds } from "../azdo/endpoints/wiql";
import { teamCapacity, teamDaysOff } from "../azdo/endpoints/work";
import type { Gateway } from "../azdo/gateway";
import type { CapacityAnswer } from "../core/answers";
import type { DayRange } from "../core/team/daysOff";
import { completedQuery, personKey, tasksQuery } from "../core/planner/people/reads";
import type { TeamFieldArea } from "../core/planner/query";
import type { WorkItemRow } from "../core/data/types";
import { workItemKey } from "./data/collections";
import { readerFor } from "./data/readers";

// The reads behind the planner's People and drawer (035/FR-023), asked only for the teams, sprints and mode the
// caller names, so no mode set means no request. Per team and sprint from the current one to the release's end:
// the Capacity page and the team days off (2 requests, kept 1 hour, at most 6 in flight, as `DaysOffStore`).
// Task hours: one WIQL per team, then batches of 200. PBI estimates: velocity, one WIQL per team then batches of
// 200 for the Completed PBIs of its last sprints, kept until the next sprint starts; the assignees (and the
// estimate when overridden) of the plan's PBIs, batches of 200 for the ids not held. Refresh calls `clear()`.
// An unreadable page or team gives nothing, silently (constitution II).

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Requests in flight at once (TEAM-7). */
export const CAPACITY_IN_FLIGHT = 6;
/** Past sprints read per team for a proposal (045/FR-016). */
export const PAST_SPRINTS = 3;

export interface PageRead {
  capacity?: CapacityAnswer;
  teamDaysOff?: DayRange[];
}

export interface TaskRow {
  id: number;
  type: string;
  state: string;
  sprint: string;
  /** Person key (identity id, else sign-in name); none: unassigned. */
  assignee?: string;
  /** The Activity; none: the unassigned activity. */
  activity?: string;
  /** Remaining Work; absent on Done tasks (API-WI-27). */
  remaining?: number;
}

export interface CapacityTeam {
  id: string;
  name: string;
  areas: readonly TeamFieldArea[];
  /** Sprints whose Capacity page is read: the team's current sprint to the release's end. */
  pages: readonly { id: string }[];
  /** The release's sprints (paths): where the Tasks are read. */
  taskPaths: readonly string[];
  /** The last past sprints (paths), for the velocity. */
  pastPaths: readonly string[];
  /** Until when the velocity holds (ms): the next sprint's start. */
  velocityUntil?: number;
}

export interface CapacityRequest {
  org: string;
  project: string;
  projectId: string;
  teams: readonly CapacityTeam[];
  /** Task hours: the Task types, the Removed states and the fields. */
  tasks?: {
    types: readonly string[];
    removedStates: readonly string[];
    remainingField?: string;
    activityField?: string;
  };
  /** PBI estimates, velocity share: the requirement types, Completed states and estimate field. */
  velocity?: {
    types: readonly string[];
    completedStates: readonly string[];
    estimateField: string;
  };
  /** PBI estimates: the plan's PBIs, for their assignee (and the estimate field when it is not the plan's). */
  items?: { ids: readonly number[]; estimateField?: string };
}

export interface CapacityRead {
  /** By `${team id}/${sprint id}`. */
  pages: Map<string, PageRead>;
  /** By team id. A team that could not be read is absent. */
  tasks: Map<string, TaskRow[]>;
  /** Estimate totals of the last past sprints, oldest first, by team id. */
  velocity: Map<string, number[]>;
  items: Map<number, { assignee?: string; amount?: number }>;
}

const isNotFound = (e: unknown): boolean =>
  isAzdoError(e) && (e.kind === "projectNotFound" || (e.kind === "http" && e.status === 404));

const text = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined);
const identity = (v: unknown): string | undefined =>
  typeof v === "object" && v !== null
    ? personKey(v as { id?: string; uniqueName?: string })
    : undefined;

export class CapacityStore {
  private readonly held = new Map<string, { until: number; value: Promise<unknown> }>();
  private inFlight = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly gateway: Gateway,
    private readonly now: () => number = Date.now,
  ) {}

  /** Refresh: forget everything; the next read asks again. */
  clear(): void {
    this.held.clear();
  }

  /** Reads what the request names (held answers are free). */
  async read(r: CapacityRequest): Promise<CapacityRead> {
    const out: CapacityRead = {
      pages: new Map(),
      tasks: new Map(),
      velocity: new Map(),
      items: new Map(),
    };
    const base = `${r.org}/${r.project}`.toLowerCase();
    const jobs: Promise<void>[] = [];
    for (const t of r.teams) {
      for (const s of t.pages)
        jobs.push(
          this.keep(`${base}/page/${t.id}/${s.id}`, HOUR_MS, () => this.page(r, t, s.id)).then(
            (p) => {
              out.pages.set(`${t.id}/${s.id}`, p);
            },
          ),
        );
      const tasks = r.tasks;
      if (tasks)
        jobs.push(
          this.keep(`${base}/tasks/${t.id}/${t.taskPaths.join("|")}`, HOUR_MS, () =>
            this.tasks(r, t, tasks),
          ).then(
            (rows) => {
              if (rows) out.tasks.set(t.id, rows);
            },
            () => undefined,
          ),
        );
      const velocity = r.velocity;
      if (velocity)
        jobs.push(
          this.keep(
            `${base}/velocity/${t.id}/${velocity.estimateField}/${t.pastPaths.join("|")}`,
            t.velocityUntil === undefined ? DAY_MS : Math.max(0, t.velocityUntil - this.now()),
            () => this.velocity(r, t, velocity),
          ).then(
            (totals) => {
              if (totals) out.velocity.set(t.id, totals);
            },
            () => undefined,
          ),
        );
    }
    if (r.items) jobs.push(this.readItems(r, base, r.items, out));
    await Promise.all(jobs);
    return out;
  }

  /**
   * Past sprints' Team Sprint capacities (045/FR-016): the last 3 of `sprintIds` (oldest first), 1 request
   * each, kept a day, only when called. A sprint that could not be read is absent (II).
   */
  async readPast(
    r: Pick<CapacityRequest, "org" | "project" | "projectId">,
    teamId: string,
    sprintIds: readonly string[],
  ): Promise<Map<string, CapacityAnswer>> {
    const out = new Map<string, CapacityAnswer>();
    const base = `${r.org}/${r.project}`.toLowerCase();
    await Promise.all(
      sprintIds.slice(-PAST_SPRINTS).map(async (id) => {
        try {
          const c = await this.keep(`${base}/past/${teamId}/${id}`, DAY_MS, () =>
            this.limited(() => teamCapacity(this.gateway, r.org, r.projectId, teamId, id)),
          );
          out.set(id, c);
        } catch (e) {
          if (isNotFound(e)) out.set(id, { teamMembers: [] });
        }
      }),
    );
    return out;
  }

  /**
   * One Team Sprint capacity and its team days off, read again now, bypassing (and not feeding) the cache
   * (045/FR-012). A part that could not be read is absent.
   */
  readFresh(
    r: Pick<CapacityRequest, "org" | "project" | "projectId">,
    teamId: string,
    sprintId: string,
  ): Promise<PageRead> {
    return this.page(r as CapacityRequest, { id: teamId } as CapacityTeam, sprintId);
  }

  /** Puts a page just written into the cache, no request (051/FR-016): the next `read` of it is free. */
  hold(
    r: Pick<CapacityRequest, "org" | "project">,
    teamId: string,
    sprintId: string,
    page: PageRead,
  ): void {
    const key = `${`${r.org}/${r.project}`.toLowerCase()}/page/${teamId}/${sprintId}`;
    this.held.set(key, { until: this.now() + HOUR_MS, value: Promise.resolve(page) });
  }

  /** A held answer, or `load()`; a failure is not held. */
  private keep<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const e = this.held.get(key);
    if (e && e.until > this.now()) return e.value as Promise<T>;
    const value = load();
    this.held.set(key, { until: this.now() + ttl, value });
    value.catch(() => this.held.delete(key));
    return value;
  }

  private async page(r: CapacityRequest, t: CapacityTeam, sprintId: string): Promise<PageRead> {
    const attempt = async <T>(none: T, read: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await this.limited(read);
      } catch (e) {
        return isNotFound(e) ? none : undefined;
      }
    };
    const [capacity, days] = await Promise.all([
      attempt<CapacityAnswer>({ teamMembers: [] }, () =>
        teamCapacity(this.gateway, r.org, r.projectId, t.id, sprintId),
      ),
      attempt<DayRange[]>(
        [],
        async () => (await teamDaysOff(this.gateway, r.org, r.projectId, t.id, sprintId)).daysOff,
      ),
    ]);
    return { ...(capacity ? { capacity } : {}), ...(days ? { teamDaysOff: days } : {}) };
  }

  private async tasks(
    r: CapacityRequest,
    t: CapacityTeam,
    q: NonNullable<CapacityRequest["tasks"]>,
  ): Promise<TaskRow[] | undefined> {
    const wiql = tasksQuery({
      types: q.types,
      removedStates: q.removedStates,
      paths: t.taskPaths,
      areas: t.areas,
    });
    if (!wiql) return undefined;
    const fields = [
      "System.WorkItemType",
      "System.State",
      "System.IterationPath",
      "System.AssignedTo",
      ...(q.remainingField ? [q.remainingField] : []),
      ...(q.activityField ? [q.activityField] : []),
    ];
    const batch = await this.limited(async () => {
      const ids = (await queryIds(this.gateway, r.org, r.project, wiql)).ids;
      return this.rows(r.org, ids, fields);
    });
    return batch.map((w) => {
      const f = w.fields;
      const assignee = identity(f["System.AssignedTo"]);
      const activity = q.activityField ? f[q.activityField] : undefined;
      const remaining = q.remainingField ? num(f[q.remainingField]) : undefined;
      return {
        id: w.id,
        type: text(f["System.WorkItemType"]),
        state: text(f["System.State"]),
        sprint: text(f["System.IterationPath"]),
        ...(assignee ? { assignee } : {}),
        ...(typeof activity === "string" && activity !== "" ? { activity } : {}),
        ...(remaining === undefined ? {} : { remaining }),
      };
    });
  }

  private async velocity(
    r: CapacityRequest,
    t: CapacityTeam,
    q: NonNullable<CapacityRequest["velocity"]>,
  ): Promise<number[] | undefined> {
    const wiql = completedQuery({
      types: q.types,
      completedStates: q.completedStates,
      paths: t.pastPaths,
      areas: t.areas,
    });
    if (!wiql) return undefined;
    const batch = await this.limited(async () => {
      const ids = (await queryIds(this.gateway, r.org, r.project, wiql)).ids;
      return this.rows(r.org, ids, ["System.IterationPath", q.estimateField]);
    });
    const totals = new Map<string, number>(t.pastPaths.map((p) => [p.toLowerCase(), 0]));
    for (const w of batch) {
      const key = text(w.fields["System.IterationPath"]).toLowerCase();
      if (totals.has(key))
        totals.set(key, (totals.get(key) ?? 0) + (num(w.fields[q.estimateField]) ?? 0));
    }
    return t.pastPaths.map((p) => totals.get(p.toLowerCase()) ?? 0);
  }

  private async readItems(
    r: CapacityRequest,
    base: string,
    q: NonNullable<CapacityRequest["items"]>,
    out: CapacityRead,
  ): Promise<void> {
    const field = q.estimateField ?? "";
    const known = (id: number) => `${base}/item/${field}/${String(id)}`;
    const missing = q.ids.filter((id) => {
      const e = this.held.get(known(id));
      return !(e && e.until > this.now());
    });
    if (missing.length > 0) {
      try {
        const read = await this.limited(() =>
          this.rows(r.org, missing, [
            "System.AssignedTo",
            ...(q.estimateField ? [q.estimateField] : []),
          ]),
        );
        for (const w of read) {
          const assignee = identity(w.fields["System.AssignedTo"]);
          const amount = q.estimateField ? num(w.fields[q.estimateField]) : undefined;
          this.held.set(known(w.id), {
            until: this.now() + HOUR_MS,
            value: Promise.resolve({
              ...(assignee ? { assignee } : {}),
              ...(amount === undefined ? {} : { amount }),
            }),
          });
        }
      } catch {
        // An unreadable batch leaves its PBIs without an assignee: load only for the others (II).
      }
    }
    for (const id of q.ids) {
      const e = this.held.get(known(id));
      if (e) out.items.set(id, (await e.value) as { assignee?: string; amount?: number });
    }
  }

  /**
   * The rows of these ids through the shared reader (036): held rows are kept current by the
   * change feed, so only what is missing is read.
   */
  private async rows(org: string, ids: readonly number[], fields: readonly string[]) {
    const reader = readerFor(org, this.gateway);
    await reader.want(ids, fields, { feature: "planner" });
    reader.layer.touch(ids);
    return ids.flatMap((id): WorkItemRow[] => {
      const row = reader.collections.workItems.get(workItemKey(org, id));
      return row ? [row] : [];
    });
  }

  private async limited<T>(task: () => Promise<T>): Promise<T> {
    while (this.inFlight >= CAPACITY_IN_FLIGHT) {
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
    this.inFlight++;
    try {
      return await task();
    } finally {
      this.inFlight--;
      this.waiting.shift()?.();
    }
  }
}
