import { isAzdoError } from "../azdo/errors";
import { withFeature } from "../azdo/feature";
import type { CapacityAnswer } from "../core/answers";
import { diskKey, type DiskCache } from "../azdo/diskCache";
import { Emitter } from "../core/emitter";
import {
  buildDaysOff,
  expandRanges,
  NO_DAYS_OFF,
  type DayRange,
  type DaysOff,
  type DaysOffPerson,
  type TeamDaysOffRead,
} from "../core/team/daysOff";

// The days off of the current sprint of the teams read (015 US4, FR-011; API-TEAM-15, -18, -19):
// one Capacity read and one team days off read per team and sprint, kept one hour, at most 6 in
// flight, asked only for the teams a visible timeline draws: the sidebar's, in Mine and in Whole
// team alike, from one cache, logged as `sprintTimeline` (never `teamView`, SC-003; the caller
// names the feature). A team's current sprint is the sidebar's known one. An unreadable read
// gives nothing from that team, silently (constitution II); a 404 is "no days off" (API-TEAM-18).
// Cost: 2 requests per team and hour. Nothing is asked unless a
// view calls `request()`; answers that arrive after `clear()` write nothing.

const HOUR_MS = 60 * 60 * 1000;
/** Requests in flight at once (TEAM-7). */
export const DAYS_OFF_IN_FLIGHT = 6;

export type DaysOffFeature = "sprintTimeline" | "teamView";

export interface DaysOffTarget {
  id: string;
  name: string;
  projectId: string;
  /** The team's current sprint, as the sidebar knows it. */
  sprint: { id: string; start?: string; finish?: string };
  /** People known to belong to the team (for a team day off only some teams have). */
  members?: readonly DaysOffPerson[];
}

export interface DaysOffDeps {
  /** The organization of the ready connection; undefined: signed out. */
  org: () => string | undefined;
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
  /** Past sprints are final (FR-022): read once, kept on disk. Without one every read is the network's. */
  disk?: Pick<DiskCache, "readThrough">;
}

interface Held {
  at: number;
  /** A past sprint's answer: never read again. */
  final: boolean;
  read: Omit<TeamDaysOffRead, "members">;
}

const wholeDays = (ranges: readonly DayRange[], sprint?: { start: string; finish: string }) =>
  expandRanges(ranges, sprint).map((d) => ({ start: d, end: d }));

/** One team's reads of several sprints as one read: each sprint's days cut to it, then joined. */
function mergeSprints(reads: readonly Omit<TeamDaysOffRead, "members">[]): TeamDaysOffRead {
  const [first] = reads;
  if (reads.length === 1 && first) return first;
  const ok = reads.filter((r) => r.capacity !== undefined && r.teamDaysOff !== undefined);
  if (ok.length === 0) return first ?? { capacity: undefined, teamDaysOff: undefined };
  const people = new Map<string, CapacityAnswer["teamMembers"][number]>();
  for (const r of ok) {
    for (const m of r.capacity?.teamMembers ?? []) {
      const key = (m.teamMember.id || m.teamMember.uniqueName || "").toLowerCase();
      const days = wholeDays(m.daysOff ?? [], r.sprint);
      const have = people.get(key);
      people.set(
        key,
        have ? { ...have, daysOff: [...(have.daysOff ?? []), ...days] } : { ...m, daysOff: days },
      );
    }
  }
  return {
    capacity: { teamMembers: [...people.values()] },
    teamDaysOff: ok.flatMap((r) => wholeDays(r.teamDaysOff ?? [], r.sprint)),
  };
}

const isNotFound = (e: unknown): boolean =>
  isAzdoError(e) && (e.kind === "projectNotFound" || (e.kind === "http" && e.status === 404));

export class DaysOffStore {
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  private readonly held = new Map<string, Held>();
  /** Team sprints being read, by key. */
  private readonly loading = new Set<string>();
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
    return `${org}/${t.projectId}/${t.id}/${t.sprint.id}`.toLowerCase();
  }

  /** A sprint that finished before today: its days off cannot change any more (FR-022). */
  private isPast(t: DaysOffTarget): boolean {
    const finish = t.sprint.finish ? Date.parse(t.sprint.finish) : Number.NaN;
    return !Number.isNaN(finish) && finish + 86_400_000 <= this.now();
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
      const fresh = held !== undefined && (held.final || this.now() - held.at < HOUR_MS);
      if (fresh || this.loading.has(key)) continue;
      this.loading.add(key);
      void this.load(org, t, key, feature, generation);
    }
  }

  /**
   * What is held of these teams: an unreadable team gives nothing; while a team asked is still
   * loading no day is an axis day off, only the members' own.
   */
  daysOff(targets: readonly DaysOffTarget[]): DaysOff {
    const org = this.deps.org();
    if (!org) return NO_DAYS_OFF;
    const byTeam = new Map<
      string,
      { reads: Omit<TeamDaysOffRead, "members">[]; t: DaysOffTarget }
    >();
    let pending = false;
    for (const t of targets) {
      if (!t.projectId) continue;
      const held = this.held.get(this.keyOf(org, t));
      if (!held) {
        pending = true;
        continue;
      }
      const team = byTeam.get(t.id) ?? { reads: [], t };
      team.reads.push(held.read);
      byTeam.set(t.id, team);
    }
    const reads: TeamDaysOffRead[] = [...byTeam.values()].map(({ reads: r, t }) => ({
      ...mergeSprints(r),
      ...(t.members ? { members: t.members } : {}),
    }));
    return reads.length > 0 ? buildDaysOff(reads, { pending }) : NO_DAYS_OFF;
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
    this.held.set(key, { at: this.now(), final: read.final, read: read.read });
    this.changed.fire();
  }

  private async readTeam(org: string, t: DaysOffTarget): Promise<Omit<Held, "at">> {
    const sprint = t.sprint;
    const sprintId = sprint.id;
    const final = this.isPast(t);
    const disk = this.deps.disk;
    const read = () => this.readPair(org, t);
    if (!final || !disk) return { final, read: await read() };
    // A past sprint's pair is final: the disk keeps it (only when both reads answered).
    const kept = await disk.readThrough<Omit<TeamDaysOffRead, "members">>({
      key: diskKey(org, t.projectId, "daysOff", `${t.id}:${sprintId}`),
      accept: () => true,
      read,
      keep: (v) => (v.capacity !== undefined && v.teamDaysOff !== undefined ? {} : undefined),
    });
    return { final, read: kept };
  }

  private async readPair(org: string, t: DaysOffTarget): Promise<Omit<TeamDaysOffRead, "members">> {
    const sprint = t.sprint;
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
      capacity,
      teamDaysOff,
      ...(sprint.start && sprint.finish
        ? { sprint: { start: sprint.start, finish: sprint.finish } }
        : {}),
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
