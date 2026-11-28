import { isAzdoError } from "../azdo/errors";
import { withFeature } from "../azdo/feature";
import type { CapacityAnswer, TeamIteration } from "../core/answers";
import { Emitter } from "../core/emitter";
import {
  buildDaysOff,
  NO_DAYS_OFF,
  type DayRange,
  type DaysOff,
  type DaysOffPerson,
  type TeamDaysOffRead,
} from "../core/team/daysOff";

// The days off of the current sprint of the teams read (015 US4, FR-011; API-TEAM-15, -18, -19):
// one Capacity read and one team days off read per team and sprint, kept one hour, at most 6 in
// flight, asked only for the teams a visible timeline draws. It tells which feature asks: Mine
// reads the user's own teams as `sprintTimeline` (never `teamView`, SC-003), Whole team the
// teams read there as `teamView`. A team's current sprint is its known one (the sidebar's) or,
// for a ticked team, one read of its sprints (API-TEAM-7). An unreadable read gives nothing from
// that team, silently (constitution II); a 404 is "no days off" (API-TEAM-18). Cost: 2 requests
// per team and hour (3 for a ticked team the sidebar does not follow). Nothing is asked unless a
// view calls `request()`; answers that arrive after `clear()` write nothing.

const HOUR_MS = 60 * 60 * 1000;
/** Requests in flight at once (TEAM-7). */
export const DAYS_OFF_IN_FLIGHT = 6;

export type DaysOffFeature = "sprintTimeline" | "teamView";

export interface DaysOffTarget {
  id: string;
  name: string;
  projectId: string;
  /** The current sprint when the host knows it (the sidebar's teams); else it is read. */
  sprint?: { id: string; start?: string; finish?: string };
  /** People known to belong to the team (for a team day off only some teams have). */
  members?: readonly DaysOffPerson[];
}

export interface DaysOffDeps {
  /** The organization of the ready connection; undefined: signed out. */
  org: () => string | undefined;
  /** API-TEAM-7: the team's sprints, with `timeFrame`. */
  iterations: (org: string, projectId: string, teamId: string) => Promise<TeamIteration[]>;
  /** API-TEAM-19. */
  capacity: (
    org: string,
    projectId: string,
    teamId: string,
    sprintId: string,
  ) => Promise<CapacityAnswer>;
  /** API-TEAM-18. */
  teamDaysOff: (
    org: string,
    projectId: string,
    teamId: string,
    sprintId: string,
  ) => Promise<{ daysOff: DayRange[] }>;
  now?: () => number;
}

interface Held {
  at: number;
  sprintId: string | undefined;
  read: Omit<TeamDaysOffRead, "members">;
}

const isNotFound = (e: unknown): boolean =>
  isAzdoError(e) && (e.kind === "projectNotFound" || (e.kind === "http" && e.status === 404));

export class DaysOffStore {
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  private readonly held = new Map<string, Held>();
  /** Teams being read, by key, with the sprint they were asked for. */
  private readonly loading = new Map<string, string | undefined>();
  /** Bumped by `clear()`: an older answer sets and fires nothing. */
  private generation = 0;
  private scope: string | undefined;
  private inFlight = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly deps: DaysOffDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private keyOf(org: string, t: DaysOffTarget): string {
    return `${org}/${t.projectId}/${t.id}`.toLowerCase();
  }

  /**
   * Asks for the days off of these teams, if they are not held (or older than an hour, or for
   * another sprint): cheap and safe on every draw. `scope` is the connection's organization and
   * project: another one drops what is held and any answer on its way. Fires when something arrives.
   */
  request(targets: readonly DaysOffTarget[], feature: DaysOffFeature, scope: string): void {
    const org = this.deps.org();
    if (!org) return;
    if (this.scope !== undefined && this.scope !== scope) this.clear();
    this.scope = scope;
    const generation = this.generation;
    for (const t of targets) {
      if (!t.projectId) continue;
      const key = this.keyOf(org, t);
      const held = this.held.get(key);
      const fresh =
        held !== undefined &&
        this.now() - held.at < HOUR_MS &&
        (t.sprint === undefined || held.sprintId === t.sprint.id);
      if (fresh || this.loading.has(key)) continue;
      this.loading.set(key, t.sprint?.id);
      void this.load(org, t, key, feature, generation);
    }
  }

  /** What is held of these teams: a team not read yet, or unreadable, gives nothing. */
  daysOff(targets: readonly DaysOffTarget[]): DaysOff {
    const org = this.deps.org();
    if (!org) return NO_DAYS_OFF;
    const reads: TeamDaysOffRead[] = [];
    for (const t of targets) {
      const held = this.held.get(this.keyOf(org, t));
      if (!held) continue;
      reads.push({ ...held.read, ...(t.members ? { members: t.members } : {}) });
    }
    return reads.length > 0 ? buildDaysOff(reads) : NO_DAYS_OFF;
  }

  /** Refresh, another organization or project, signed out: forget everything; the next request reads again. */
  clear(): void {
    this.generation++;
    this.held.clear();
    this.loading.clear();
    this.scope = undefined;
  }

  private async load(
    org: string,
    t: DaysOffTarget,
    key: string,
    feature: DaysOffFeature,
    generation: number,
  ): Promise<void> {
    const read = await withFeature(feature, () => this.readTeam(org, t));
    if (generation !== this.generation) return;
    this.loading.delete(key);
    this.held.set(key, { at: this.now(), sprintId: read.sprintId, read: read.read });
    this.changed.fire();
  }

  private async readTeam(org: string, t: DaysOffTarget): Promise<Omit<Held, "at">> {
    const unreadable: Omit<Held, "at"> = {
      sprintId: t.sprint?.id,
      read: { capacity: undefined, teamDaysOff: undefined },
    };
    let sprint = t.sprint;
    if (!sprint) {
      try {
        const all = await this.limited(() => this.deps.iterations(org, t.projectId, t.id));
        const current = all.find((i) => i.attributes.timeFrame === "current");
        if (!current) return unreadable;
        sprint = {
          id: current.id,
          ...(current.attributes.startDate ? { start: current.attributes.startDate } : {}),
          ...(current.attributes.finishDate ? { finish: current.attributes.finishDate } : {}),
        };
      } catch {
        return unreadable;
      }
    }
    const sprintId = sprint.id;
    const [capacity, teamDaysOff] = await Promise.all([
      this.attempt<CapacityAnswer>({ teamMembers: [] }, () =>
        this.deps.capacity(org, t.projectId, t.id, sprintId),
      ),
      this.attempt<DayRange[]>(
        [],
        async () => (await this.deps.teamDaysOff(org, t.projectId, t.id, sprintId)).daysOff,
      ),
    ]);
    return {
      sprintId,
      read: {
        capacity,
        teamDaysOff,
        ...(sprint.start && sprint.finish
          ? { sprint: { start: sprint.start, finish: sprint.finish } }
          : {}),
      },
    };
  }

  /** The answer; a 404 is "none" (API-TEAM-18); anything else is unreadable: undefined, silently. */
  private async attempt<T>(none: T, read: () => Promise<T>): Promise<T | undefined> {
    try {
      return await this.limited(read);
    } catch (e) {
      return isNotFound(e) ? none : undefined;
    }
  }

  private async limited<T>(task: () => Promise<T>): Promise<T> {
    while (this.inFlight >= DAYS_OFF_IN_FLIGHT) {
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
