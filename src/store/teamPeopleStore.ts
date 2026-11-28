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
import { TtlCache } from "./cache";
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
  /** The raw values of `ado.team.people` and `ado.team.teams`. */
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
  private readonly cache: TtlCache<Person[]>;
  private readonly states = new Map<string, MembersState>();
  private inFlight = 0;
  private readonly waiting: (() => void)[] = [];
  private chosenPeople: Person[];
  private chosenTeams: TeamChoice[];

  constructor(private readonly deps: TeamPeopleDeps) {
    this.cache = new TtlCache(HOUR_MS, deps.now ?? Date.now);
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

  /** The settings were edited by hand (or by another window): read them again. */
  settingsChanged(): void {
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
   * Reads the members of these teams (the ticked ones, and the offered ones when the picker
   * opens): kept one hour, one read per team, a failed team stays failed until `retry`.
   */
  async loadMembers(teams: readonly TeamChoice[], retry = false): Promise<void> {
    const org = this.deps.org();
    if (!org) return;
    const todo = teams.filter((t) => {
      if (!t.projectId) return false;
      const s = this.states.get(t.id);
      return retry ? s?.state !== "loading" : s === undefined || s.state === "ready";
    });
    if (todo.length === 0) return;
    for (const t of todo) {
      if (this.states.get(t.id)?.state !== "ready") this.states.set(t.id, { state: "loading" });
    }
    this.changed.fire();
    if (retry) for (const t of todo) this.cache.clearKey(this.keyOf(org, t));
    await Promise.all(todo.map((t) => this.read(org, t)));
    this.changed.fire();
  }

  /** Refresh: forget the members; the next `loadMembers` reads them again. */
  clear(): void {
    this.cache.clear();
    this.states.clear();
  }

  private keyOf(org: string, t: TeamChoice): string {
    return `${org}/${t.projectId}/${t.id}`.toLowerCase();
  }

  private async read(org: string, t: TeamChoice): Promise<void> {
    try {
      const people = await this.cache.get(this.keyOf(org, t), () =>
        this.limited(() =>
          withFeature(FEATURE, async () =>
            membersToPeople(await this.deps.readMembers(org, t.projectId, t.id)),
          ),
        ),
      );
      this.states.set(t.id, { state: "ready", people });
    } catch {
      this.states.set(t.id, { state: "failed" });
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
    await this.deps.settings.write(change);
  }
}

const same = <T>(a: readonly T[], b: readonly T[]): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
