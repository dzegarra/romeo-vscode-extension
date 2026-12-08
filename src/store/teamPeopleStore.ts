import { withFeature } from "../azdo/feature";
import type { TeamMemberAnswer } from "../core/answers";
import { Emitter } from "../core/emitter";
import {
  membersToPeople,
  parsePeople,
  parseTeams,
  togglePerson,
  toggleTeam,
  type Person,
  type TeamChoice,
} from "../core/team/people";
import { SCOPE_KEY, parseScope, type Scope } from "../core/team/scope";
import { QueryCache } from "./data/queryCache";
import type { Storage } from "./timelineStore";

// The people of the whole-team views (015 US1, FR-001..003): the two user settings (written at
// once, followed when edited by hand), the scope (`globalState`) and the members of the ticked
// teams: one read per team, at most 6 in flight, kept one hour. An unreadable team offers no
// members, silently (constitution II), and the chosen people stay. Shared by the timeline and,
// later, the Track board: it knows nothing of either.

const FEATURE = "teamView";
const HOUR_MS = 60 * 60 * 1000;
export const MEMBERS_IN_FLIGHT = 6;

export interface TeamPeopleSettings {
  /** The raw values of `romeo-azdo.team.people` and `romeo-azdo.team.teams`. */
  read(): { people: unknown; teams: unknown };
  /** Writes what changed (user level). */
  write(change: { people?: Person[]; teams?: TeamChoice[] }): PromiseLike<void> | void;
}

export interface TeamPeopleDeps {
  settings: TeamPeopleSettings;
  /** `globalState`. */
  storage: Storage;
  /** The organization of the ready connection; undefined: signed out. */
  org: () => string | undefined;
  /** API-PPL-1: one read of one team. */
  readMembers: (org: string, projectId: string, teamId: string) => Promise<TeamMemberAnswer[]>;
  now?: () => number;
}

export type MembersState =
  | { state: "loading" }
  | { state: "ready"; people: readonly Person[] }
  | { state: "failed" };

export class TeamPeopleStore {
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  private readonly cache: QueryCache<Person[]>;
  private readonly states = new Map<string, MembersState>();
  /** When each ready team's members were read (epoch ms), for `membersDue`. */
  private readonly readAt = new Map<string, number>();
  /** Teams being read again past their hour: not due again until the read ends. */
  private readonly rereading = new Set<string>();
  /** Bumped by `clear()`: a read started before it neither sets a state nor fires. */
  private generation = 0;
  private inFlight = 0;
  private readonly waiting: (() => void)[] = [];
  private chosenPeople: Person[];
  private chosenTeams: TeamChoice[];
  /** Writes in order: the last one wins, and the settings are never written twice at once. */
  private queue: Promise<void> = Promise.resolve();
  /** Writes of ours that have not ended: their config events are our own echo (see `settingsChanged`). */
  private writing = 0;
  private writeFailed = false;

  constructor(private readonly deps: TeamPeopleDeps) {
    this.cache = new QueryCache("teamPeople", HOUR_MS, deps.now ?? Date.now);
    const raw = deps.settings.read();
    this.chosenPeople = parsePeople(raw.people);
    this.chosenTeams = parseTeams(raw.teams);
  }

  scope(): Scope {
    return parseScope(this.deps.storage.get(SCOPE_KEY));
  }

  people(): Person[] {
    return [...this.chosenPeople];
  }

  teams(): TeamChoice[] {
    return [...this.chosenTeams];
  }

  async setScope(scope: Scope): Promise<void> {
    if (scope === this.scope()) return;
    await this.deps.storage.update(SCOPE_KEY, scope);
    this.changed.fire();
  }

  async togglePerson(person: Person): Promise<void> {
    await this.save({ people: togglePerson(this.chosenPeople, person) });
  }

  async toggleTeam(team: TeamChoice): Promise<void> {
    await this.save({ teams: toggleTeam(this.chosenTeams, team) });
  }

  async clearPeople(): Promise<void> {
    await this.save({ people: [], teams: [] });
  }

  /**
   * The settings were edited by hand (or by another window): read them again. While a write of
   * ours has not ended the event is its echo (a write of two settings fires one event per
   * setting, and the first would bring back the old other one): ignored, the choice in memory is
   * newer than the settings.
   */
  settingsChanged(): void {
    if (this.writing > 0) return;
    this.reload();
  }

  private reload(): void {
    const raw = this.deps.settings.read();
    const people = parsePeople(raw.people);
    const teams = parseTeams(raw.teams);
    if (same(people, this.chosenPeople) && same(teams, this.chosenTeams)) return;
    this.chosenPeople = people;
    this.chosenTeams = teams;
    this.changed.fire();
  }

  /** Members read so far, per team id (ready ones only). */
  members(): Map<string, readonly Person[]> {
    const out = new Map<string, readonly Person[]>();
    for (const [id, s] of this.states) if (s.state === "ready") out.set(id, s.people);
    return out;
  }

  membersState(teamId: string): MembersState | undefined {
    return this.states.get(teamId);
  }

  /**
   * The members of this ready team are older than their hour: the next request reads them once
   * more (the state stays ready meanwhile; no timer, a view asks).
   */
  membersDue(teamId: string): boolean {
    const at = this.readAt.get(teamId);
    return (
      !this.rereading.has(teamId) &&
      this.states.get(teamId)?.state === "ready" &&
      at !== undefined &&
      (this.deps.now ?? Date.now)() - at >= HOUR_MS
    );
  }

  /**
   * Reads the members of these teams (the ticked ones, and the offered ones when the picker
   * opens): kept one hour, one read per team, a failed team stays failed until `retry`.
   */
  async loadMembers(teams: readonly TeamChoice[], retry = false): Promise<void> {
    const org = this.deps.org();
    if (!org) return;
    const generation = this.generation;
    const todo = teams.filter((t) => {
      if (!t.projectId) return false;
      const s = this.states.get(t.id);
      return retry ? s?.state !== "loading" : s === undefined || s.state === "ready";
    });
    if (todo.length === 0) return;
    for (const t of todo) this.rereading.add(t.id);
    for (const t of todo) {
      if (this.states.get(t.id)?.state !== "ready") this.states.set(t.id, { state: "loading" });
    }
    this.changed.fire();
    if (retry) for (const t of todo) this.cache.clearKey(org, this.keyOf(org, t));
    await Promise.all(todo.map((t) => this.read(org, t, generation)));
    for (const t of todo) this.rereading.delete(t.id);
    if (generation === this.generation) this.changed.fire();
  }

  /** Refresh: forget the members; the next `loadMembers` reads them again. */
  clear(): void {
    this.generation++;
    this.cache.clear();
    this.states.clear();
    this.readAt.clear();
    this.rereading.clear();
  }

  private keyOf(org: string, t: TeamChoice): string {
    return `${org}/${t.projectId}/${t.id}`.toLowerCase();
  }

  private async read(org: string, t: TeamChoice, generation: number): Promise<void> {
    try {
      const people = await this.cache.get(org, this.keyOf(org, t), () =>
        this.limited(() =>
          withFeature(FEATURE, async () =>
            membersToPeople(await this.deps.readMembers(org, t.projectId, t.id)),
          ),
        ),
      );
      if (generation === this.generation) {
        this.states.set(t.id, { state: "ready", people });
        this.readAt.set(t.id, (this.deps.now ?? Date.now)());
      }
    } catch {
      if (generation === this.generation) this.states.set(t.id, { state: "failed" });
    }
  }

  private async limited<T>(task: () => Promise<T>): Promise<T> {
    while (this.inFlight >= MEMBERS_IN_FLIGHT) {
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

  private async save(change: { people?: Person[]; teams?: TeamChoice[] }): Promise<void> {
    if (change.people) this.chosenPeople = change.people;
    if (change.teams) this.chosenTeams = change.teams;
    this.changed.fire();
    this.writing++;
    const run = async (): Promise<void> => {
      try {
        await this.deps.settings.write(change);
      } catch {
        this.writeFailed = true;
      }
    };
    this.queue = this.queue.then(run, run);
    await this.queue;
    if (--this.writing > 0) return;
    // The last write ended. A failed one leaves the settings as they are: go back to them.
    if (this.writeFailed) {
      this.writeFailed = false;
      this.reload();
    }
  }
}

const same = <T>(a: readonly T[], b: readonly T[]): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
