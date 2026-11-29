import type { TeamMemberAnswer } from "../answers";
import { descriptorOf, type PersonKey } from "../avatars/descriptor";

// The people and teams of the whole-team views (015 US1, FR-002): the two user settings, the
// candidates the picker offers, and who is shown. Pure: no vscode, nothing of the timeline.

export interface Person {
  id: string;
  name: string;
  /** The sign-in name. */
  uniqueName?: string;
  /** The photo key of the identity the members read gave; the settings keep none (016 FR-003). */
  personKey?: PersonKey;
}

/** A team whose members follow it (FR-002): stored as the team, never as its member list. */
export interface TeamChoice {
  id: string;
  name: string;
  projectId: string;
}

/** The signed-in user: never a candidate, always in the view. */
export interface UserRef {
  id?: string;
  uniqueName?: string;
}

const key = (id: string): string => id.toLowerCase();
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const byName = (a: Person, b: Person): number =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id);

function unique<T extends { id: string }>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  return list.filter((x) => !seen.has(key(x.id)) && !!seen.add(key(x.id)));
}

/** `romeo-azdo.team.people`: entries without id or name, and repeated ids, are ignored (FR-002, TEAM-1). */
export function parsePeople(raw: unknown): Person[] {
  if (!Array.isArray(raw)) return [];
  const out: Person[] = [];
  for (const e of raw as unknown[]) {
    const o = typeof e === "object" && e !== null ? (e as Record<string, unknown>) : {};
    const id = text(o["id"]);
    const name = text(o["name"]);
    const uniqueName = text(o["uniqueName"]);
    if (id && name) out.push(uniqueName ? { id, name, uniqueName } : { id, name });
  }
  return unique(out);
}

/** `romeo-azdo.team.teams`: the same rules; a missing `projectId` is kept empty (that team reads no members). */
export function parseTeams(raw: unknown): TeamChoice[] {
  if (!Array.isArray(raw)) return [];
  const out: TeamChoice[] = [];
  for (const e of raw as unknown[]) {
    const o = typeof e === "object" && e !== null ? (e as Record<string, unknown>) : {};
    const id = text(o["id"]);
    const name = text(o["name"]);
    if (id && name) out.push({ id, name, projectId: text(o["projectId"]) });
  }
  return unique(out);
}

/** The shape of the setting (015): id, name and sign-in name; a photo key is never written (016). */
const forSetting = (p: Person): Person => ({
  id: p.id,
  name: p.name,
  ...(p.uniqueName ? { uniqueName: p.uniqueName } : {}),
});

export function togglePerson(people: readonly Person[], person: Person): Person[] {
  return people.some((p) => key(p.id) === key(person.id))
    ? people.filter((p) => key(p.id) !== key(person.id))
    : [...people, forSetting(person)];
}

export function toggleTeam(teams: readonly TeamChoice[], team: TeamChoice): TeamChoice[] {
  return teams.some((t) => key(t.id) === key(team.id))
    ? teams.filter((t) => key(t.id) !== key(team.id))
    : [...teams, team];
}

/** The people of a team's member list (API-PPL-1); an identity without id or name is skipped. */
export function membersToPeople(answers: readonly TeamMemberAnswer[]): Person[] {
  const out: Person[] = [];
  for (const a of answers) {
    const id = text(a?.identity?.id);
    const name = text(a?.identity?.displayName);
    const uniqueName = text(a?.identity?.uniqueName);
    const personKey = descriptorOf(a?.identity);
    if (id && name)
      out.push({
        id,
        name,
        ...(uniqueName ? { uniqueName } : {}),
        ...(personKey ? { personKey } : {}),
      });
  }
  return unique(out);
}

const isUser = (p: Person, user: UserRef): boolean =>
  (!!user.id && key(p.id) === key(user.id)) ||
  (!!user.uniqueName && !!p.uniqueName && key(p.uniqueName) === key(user.uniqueName));

/** A person shown; `via` is the ticked team that brings them (the row is locked then). */
export interface Entry {
  person: Person;
  via?: string;
}

export interface PeopleInput {
  user: UserRef;
  /** Hand-picked. */
  people: readonly Person[];
  /** Ticked. */
  teams: readonly TeamChoice[];
  /** Members per team id; a team not here is unknown (loading or unreadable): offers nobody. */
  members: ReadonlyMap<string, readonly Person[]>;
}

/** The photo key of a person in any member list read (the settings keep none, 016). */
export function memberKeyOf(
  members: ReadonlyMap<string, readonly Person[]>,
  id: string,
): PersonKey | undefined {
  for (const list of members.values())
    for (const m of list) if (key(m.id) === key(id) && m.personKey) return m.personKey;
  return undefined;
}

/** Hand-picked people with no key from the members read: the ones a descriptor read may serve. */
export function peopleWithoutKey(
  people: readonly Person[],
  members: ReadonlyMap<string, readonly Person[]>,
): Person[] {
  return people.filter((p) => !p.personKey && !memberKeyOf(members, p.id));
}

/** Who the view shows: hand-picked people and the members of ticked teams, once each, by name. */
export function effectivePeople(input: PeopleInput): Entry[] {
  const out = new Map<string, Entry>();
  for (const p of unique(input.people)) {
    if (isUser(p, input.user)) continue;
    // A hand-picked person is in a team's members read: that identity gives the key.
    const personKey = p.personKey ?? memberKeyOf(input.members, p.id);
    out.set(key(p.id), { person: personKey ? { ...p, personKey } : p });
  }
  for (const team of input.teams) {
    for (const m of input.members.get(team.id) ?? []) {
      if (isUser(m, input.user)) continue;
      const known = out.get(key(m.id));
      if (known?.via !== undefined) continue;
      out.set(key(m.id), { person: m, via: team.name });
    }
  }
  return [...out.values()].sort((a, b) => byName(a.person, b.person));
}

export interface TeamRow {
  team: TeamChoice;
  ticked: boolean;
}

/** The picker's Teams list: ticked first, then the others, each by name. A ticked team stays listed when not offered. */
export function teamList(input: {
  available: readonly TeamChoice[];
  ticked: readonly TeamChoice[];
}): TeamRow[] {
  const ticked = new Set(input.ticked.map((t) => key(t.id)));
  const all = unique([...input.ticked, ...input.available]);
  const row = (t: TeamChoice): TeamRow => ({
    team: t,
    ticked: ticked.has(key(t.id)),
  });
  const sort = (l: TeamChoice[]) =>
    l.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  return [
    ...sort(all.filter((t) => ticked.has(key(t.id)))),
    ...sort(all.filter((t) => !ticked.has(key(t.id)))),
  ].map(row);
}

export interface Candidate extends Entry {
  chosen: boolean;
}

/** The picker's People list: the chosen first, then the members of the offered teams; never the user. */
export function candidates(input: PeopleInput & { available: readonly TeamChoice[] }): Candidate[] {
  const chosen = effectivePeople(input);
  const seen = new Set(chosen.map((e) => key(e.person.id)));
  const others = new Map<string, Person>();
  for (const team of input.available) {
    for (const m of input.members.get(team.id) ?? []) {
      if (isUser(m, input.user) || seen.has(key(m.id)) || others.has(key(m.id))) continue;
      others.set(key(m.id), m);
    }
  }
  return [
    ...chosen.map((e) => ({ ...e, chosen: true })),
    ...[...others.values()].sort(byName).map((person) => ({ person, chosen: false })),
  ];
}

/** Every typed word must be in the name or the sign-in name (US1). */
export function filterPeople<T extends { person: Person }>(list: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...list];
  return list.filter(({ person }) => {
    const hay = `${person.name} ${person.uniqueName ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** The same rule for the Teams list: every typed word must be in the team's name. */
export function filterTeams<T extends { name: string }>(list: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((t) => words.every((w) => t.name.toLowerCase().includes(w)));
}

/** The words of a filter query, lower case: what the picker marks in the names. */
export function filterWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}
