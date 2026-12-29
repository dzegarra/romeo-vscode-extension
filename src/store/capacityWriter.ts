import type { Gateway } from "../azdo/gateway";
import {
  isNoTeamWritePermission,
  type MemberCapacity,
  replaceCapacities,
  updateMemberCapacity,
} from "../azdo/endpoints/work";
import { newGroup, failGroup, withLine } from "../core/planner/changes";
import {
  participantsWithEdits,
  peopleOf,
  type SprintPeople,
  type MembershipEdits,
} from "../core/planner/people/participation";
import {
  capacityDiff,
  type CapacityDiff,
  type CapacityPerson,
  type EditSprint,
  type SharedEdits,
} from "../core/planner/people/memberEdits";
import { daysOffBeyond } from "../core/planner/people/sharedDaysOff";
import type { DayRange } from "../core/team/daysOff";
import type { Day } from "../core/planner/dates";
import type { ChangeGroup, ChangeLine } from "../webview/plannerProtocol";
import {
  CAPACITY_IN_FLIGHT,
  type CapacityRequest,
  type CapacityStore,
  type PageRead,
} from "./capacityStore";
import {
  baseConflicts,
  touchedSprints,
  type SharedBase,
  type WriteKey,
} from "../core/planner/people/sharedWrite";
import { sprintKey } from "../core/planner/people/memberEdits";
import { personKey } from "../core/planner/people/reads";
import { takesPartIn } from "../core/planner/people/participation";

// Apply of Shared capacity (045/FR-011–FR-013): the preview reads the Team Sprint capacities fresh and builds the
// diffs; the confirm writes one PATCH per changed person and sprint, each after a fresh read that must still show
// the preview's "old" (these capacities have no revision), and builds one Changes group. Undo writes `before` back
// with the same test against `after`. No `vscode` import.

export type CapacityScope = Pick<CapacityRequest, "org" | "project" | "projectId">;

export const CHANGED_MEANWHILE = "changed in Azure DevOps meanwhile";

export interface Preview {
  /** Every changed diff, and those left out (with their reason). */
  diffs: CapacityDiff[];
  leftOut: CapacityDiff[];
  /** Persons-in-sprints that already hold the wanted values. */
  upToDate: number;
  /** Typed days-off parts beyond a team's last sprint: not written, named (FR-010). */
  daysOffBeyond: { personId: string; teamId: string; range: DayRange }[];
}

export interface Labels {
  team?: (teamId: string) => string;
  sprint?: (teamId: string, sprintId: string) => string;
  person?: (personId: string) => string;
}

export interface ApplyResult {
  written: CapacityDiff[];
  conflicts: CapacityDiff[];
  failed: { diff: CapacityDiff; message: string }[];
  /** Refused for lack of team write permission (left out: "forbidden"). */
  leftOut: CapacityDiff[];
  group: ChangeGroup;
}

/** What one write (051/FR-010) did to a person in a Team Sprint capacity, by `person|teamId|sprintId`. */
export type WriteOutcome =
  | { status: "written"; now: CapacityPerson }
  | { status: "conflict"; now: CapacityPerson }
  | { status: "failed"; message: string };

export interface WriteResult {
  results: Record<WriteKey, WriteOutcome>;
  /** The fresh pages with what was written in them, for `CapacityStore.hold()`. */
  pages: { teamId: string; sprintId: string; page: PageRead }[];
  /** One group for the write; no lines when nothing was written. */
  group: ChangeGroup;
}

export interface UndoResult {
  restored: ChangeLine[];
  conflicts: ChangeLine[];
  failed: { line: ChangeLine; message: string }[];
  group: ChangeGroup;
  /** The pages read for the conflict test with the restored entries applied, for `CapacityStore.hold()`. */
  pages: { teamId: string; sprintId: string; page: PageRead }[];
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const rangeKey = (r: { start: string; end: string }): string =>
  `${r.start.slice(0, 10)}..${r.end.slice(0, 10)}`;

/** The same activities (hours by name) and the same days off, in any order. */
export function samePerson(a: CapacityPerson, b: CapacityPerson): boolean {
  const names = new Set([...Object.keys(a.activities), ...Object.keys(b.activities)]);
  for (const n of names) {
    if (!(n in a.activities) || !(n in b.activities) || a.activities[n] !== b.activities[n])
      return false;
  }
  const x = a.daysOff.map(rangeKey).sort();
  const y = b.daysOff.map(rangeKey).sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

const bodyOf = (p: CapacityPerson) => ({
  activities: Object.entries(p.activities).map(([name, capacityPerDay]) => ({
    name,
    capacityPerDay,
  })),
  daysOff: p.daysOff.map((r) => ({ start: r.start, end: r.end })),
});

const entryOf = (m: MemberCapacity): CapacityPerson => ({
  activities: Object.fromEntries((m.activities ?? []).map((a) => [a.name ?? "", a.capacityPerDay])),
  daysOff: (m.daysOff ?? []).map((d) => ({ start: d.start, end: d.end })),
});

/**
 * The identity for a person the page did not hold: the one the PATCH answered (name, sign-in, photo). Without it the
 * name stays empty, never the id: readers skip an empty name and use the team member's.
 */
const identityOf = (
  saved: MemberCapacity | undefined,
  personId: string,
): MemberCapacity["teamMember"] => ({ displayName: "", ...saved?.teamMember, id: personId });

const summary = (p: CapacityPerson): string =>
  Object.keys(p.activities).length === 0
    ? "(not taking part)"
    : Object.entries(p.activities)
        .map(([a, h]) => `${a === "" ? "(none)" : a} ${String(h)}`)
        .join(", ");

/** Runs `jobs` with at most `limit` at a time. */
async function pool<T>(items: readonly T[], limit: number, run: (item: T) => Promise<void>) {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) await run(items[next++] as T);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

function lineOf(d: CapacityDiff, l: Labels): ChangeLine {
  return {
    id: 0,
    rev: 0,
    field: "capacity",
    old: summary(d.old),
    new: summary(d.new),
    capacity: {
      team: d.teamId,
      sprintId: d.sprintId,
      sprintName: l.sprint?.(d.teamId, d.sprintId) ?? d.sprintId,
      person: d.personId,
      ...(l.team ? { teamName: l.team(d.teamId) } : {}),
      ...(l.person ? { personName: l.person(d.personId) } : {}),
      before: structuredClone(d.old),
      after: structuredClone(d.new),
    },
  };
}

export class CapacityWriter {
  private readonly chains = new Map<string, Promise<void>>();

  constructor(
    private readonly gateway: Gateway,
    private readonly store: CapacityStore,
    private readonly opts: { now?: () => number; newId?: () => string } = {},
  ) {}

  /** The current entry of a person in a team sprint, read fresh; undefined: the page could not be read. */
  private async current(
    r: CapacityScope,
    team: string,
    sprint: string,
    person: string,
  ): Promise<CapacityPerson | undefined> {
    const page = await this.store.readFresh(r, team, sprint);
    if (!page.capacity) return undefined;
    const e = peopleOf(page.capacity)[person];
    return e ? { activities: e.activities, daysOff: e.daysOff } : { activities: {}, daysOff: [] };
  }

  /**
   * Takes people off a sprint's page (a leave, FR-018): the page is read fresh and put back without them, every
   * other entry as read (API-TEAM-23 f, g). Throws when a person has no identity id to put back.
   */
  private removeFrom(
    r: CapacityScope,
    team: string,
    sprint: string,
    persons: ReadonlySet<string>,
    known?: PageRead | (() => PageRead | undefined),
  ): Promise<void> {
    // One page PUT at a time per team sprint: each reads the page after the previous one wrote.
    const key = `${team}/${sprint}`;
    const run = (this.chains.get(key) ?? Promise.resolve()).then(() =>
      this.putWithout(r, team, sprint, persons, known),
    );
    const tail = run.catch(() => undefined);
    this.chains.set(key, tail);
    void tail.then(() => {
      if (this.chains.get(key) === tail) this.chains.delete(key);
    });
    return run;
  }

  private async putWithout(
    r: CapacityScope,
    team: string,
    sprint: string,
    persons: ReadonlySet<string>,
    known?: PageRead | (() => PageRead | undefined),
  ): Promise<void> {
    const given = typeof known === "function" ? known() : known;
    const page = given ?? (await this.store.readFresh(r, team, sprint));
    if (!page.capacity) throw new Error("The Capacity page could not be read.");
    const keep: Parameters<typeof replaceCapacities>[5] = [];
    for (const m of page.capacity.teamMembers) {
      if (persons.has(personKey(m.teamMember) ?? "")) continue;
      if (!m.teamMember.id) throw new Error("A person on the Capacity page has no identity id.");
      keep.push({ id: m.teamMember.id, ...bodyOf(entryOf(m)) });
    }
    await replaceCapacities(this.gateway, r.org, r.projectId, team, sprint, keep);
  }

  /**
   * One write of the screen (051/FR-010, FR-011, FR-016): one fresh read per touched Team Sprint capacity, the
   * people whose fresh values differ from `base` are not written (conflict, with the values read), the rest are
   * written (PATCH, or a page PUT for a leave) with no second read. One Changes group.
   */
  async write(input: {
    request: CapacityScope;
    sprints: readonly EditSprint[];
    edits: SharedEdits;
    /** What the screen held, for the conflict test. */
    base: SharedBase;
    membership?: { edits: MembershipEdits; sprintIds: (teamId: string) => readonly string[] };
    labels?: Labels;
    today: Day;
    title?: string;
  }): Promise<WriteResult> {
    const now = this.opts.now ?? Date.now;
    const r = input.request;
    const l = input.labels ?? {};
    const results: Record<WriteKey, WriteOutcome> = {};
    const keyOf = (person: string, s: { teamId: string; sprintId: string }): WriteKey =>
      `${person}|${s.teamId}|${s.sprintId}`;
    const touched = touchedSprints(input.edits, input.sprints, input.base);
    const fresh = new Map<string, PageRead>();
    const read: EditSprint[] = [];
    await pool(touched, CAPACITY_IN_FLIGHT, async (s) => {
      const k = sprintKey(s);
      const page = await this.store.readFresh(r, s.teamId, s.sprintId);
      fresh.set(k, page);
      const m = input.membership;
      if (!page.capacity || s.leftOut) {
        read.push({ ...s, leftOut: s.leftOut ?? "noSprint" });
        return;
      }
      const people = peopleOf(page.capacity);
      const conflicts = baseConflicts(people, input.base, k);
      for (const p of conflicts)
        results[keyOf(p, s)] = {
          status: "conflict",
          now: structuredClone(people[p] ?? { activities: {}, daysOff: [] }),
        };
      const dropped = new Set(conflicts);
      const days = page.teamDaysOff ? { teamDaysOff: page.teamDaysOff } : {};
      if (m && s.end >= input.today) {
        const taking = participantsWithEdits({
          read: people,
          edits: m.edits,
          teamId: s.teamId,
          sprintId: s.sprintId,
          teamSprintIds: m.sprintIds(s.teamId),
        }).filter((id) => !dropped.has(id));
        read.push({
          ...s,
          people: Object.fromEntries(
            taking.map((id) => [id, people[id] ?? { activities: { "": 0 }, daysOff: [] }]),
          ),
          joined: taking.filter((id) => !takesPartIn(people, id)),
          left: Object.fromEntries(
            Object.entries(people).filter(
              ([id]) => takesPartIn(people, id) && !taking.includes(id) && !dropped.has(id),
            ),
          ),
          ...days,
        });
        return;
      }
      read.push({
        ...s,
        people: Object.fromEntries(Object.entries(people).filter(([id]) => !dropped.has(id))),
        ...days,
      });
    });
    const order = new Map(touched.map((s, i) => [sprintKey(s), i]));
    read.sort((a, b) => (order.get(sprintKey(a)) ?? 0) - (order.get(sprintKey(b)) ?? 0));
    const diffs = capacityDiff({ sprints: read, edits: input.edits, today: input.today });
    const todo = diffs.filter((d) => !d.leftOut && !samePerson(d.old, d.new));
    const done: CapacityDiff[] = [];
    const saved = new Map<CapacityDiff, MemberCapacity>();
    const removals: CapacityDiff[] = [];
    const fail = (d: CapacityDiff, e: unknown): void => {
      results[keyOf(d.personId, d)] = {
        status: "failed",
        message: isNoTeamWritePermission(e) ? "no team write permission" : messageOf(e),
      };
    };
    for (const d of diffs)
      if (d.leftOut)
        results[keyOf(d.personId, d)] = { status: "failed", message: `not written (${d.leftOut})` };
    // Hours for a person who is not on the sprint (and does not join it here) have no entry to go on: say so.
    for (const [person, bySprint] of Object.entries(input.edits.hours)) {
      for (const k of Object.keys(bySprint)) {
        const s = read.find((x) => sprintKey(x) === k);
        if (!s || s.leftOut || s.end < input.today || takesPartIn(s.people, person)) continue;
        const key = keyOf(person, s);
        if (!(key in results))
          results[key] = {
            status: "failed",
            message: "not written: not taking part in this sprint",
          };
      }
    }
    await pool(todo, CAPACITY_IN_FLIGHT, async (d) => {
      if (d.remove) {
        removals.push(d);
        return;
      }
      try {
        const answer = await updateMemberCapacity(
          this.gateway,
          r.org,
          r.projectId,
          d.teamId,
          d.sprintId,
          d.personId,
          bodyOf(d.new),
        );
        saved.set(d, answer);
        done.push(d);
      } catch (e) {
        fail(d, e);
      }
    });
    const bySprint = new Map<string, CapacityDiff[]>();
    for (const d of removals) {
      const k = `${d.teamId}/${d.sprintId}`;
      bySprint.set(k, [...(bySprint.get(k) ?? []), d]);
    }
    await pool([...bySprint.entries()], CAPACITY_IN_FLIGHT, async ([k, group]) => {
      const first = group[0];
      if (!first) return;
      try {
        await this.removeFrom(
          r,
          first.teamId,
          first.sprintId,
          new Set(group.map((d) => d.personId)),
          fresh.get(k),
        );
        done.push(...group);
      } catch (e) {
        for (const d of group) fail(d, e);
      }
    });
    for (const d of done)
      results[keyOf(d.personId, d)] = { status: "written", now: structuredClone(d.new) };
    // The fresh pages with the written entries in them.
    const pages: WriteResult["pages"] = [];
    for (const [k, page] of fresh) {
      const mine = done.filter((d) => `${d.teamId}/${d.sprintId}` === k);
      if (!page.capacity || mine.length === 0) continue;
      const members = page.capacity.teamMembers.filter(
        (m) => !mine.some((d) => d.remove && d.personId === personKey(m.teamMember)),
      );
      for (const d of mine) {
        if (d.remove) continue;
        const entry = {
          activities: Object.entries(d.new.activities).map(([name, capacityPerDay]) => ({
            name,
            capacityPerDay,
          })),
          daysOff: d.new.daysOff.map((x) => ({ start: x.start, end: x.end })),
        };
        const at = members.findIndex((m) => personKey(m.teamMember) === d.personId);
        const cur = members[at];
        if (cur) members[at] = { ...cur, ...entry };
        else members.push({ teamMember: identityOf(saved.get(d), d.personId), ...entry });
      }
      const [teamId = "", sprintId = ""] = k.split("/");
      pages.push({
        teamId,
        sprintId,
        page: { ...page, capacity: { ...page.capacity, teamMembers: members } },
      });
    }
    let group = newGroup(
      this.opts.newId?.() ?? `capacity-${String(now())}`,
      now(),
      input.title ?? "Apply capacity",
    );
    for (const d of todo) {
      if (!done.includes(d)) continue;
      group = withLine(group, lineOf(d, l));
    }
    const problems = Object.entries(results).flatMap(([k, o]) =>
      o.status === "failed" ? [`${k.replaceAll("|", " · ")}: ${o.message}`] : [],
    );
    if (problems.length > 0) group = failGroup(group, problems.join("\n"));
    return { results, pages, group };
  }

  /** Step 1 (FR-011): fresh reads, then the diffs. Nothing is written. */
  async preview(input: {
    request: CapacityScope;
    sprints: readonly EditSprint[];
    /** The typed hours and days off per person (FR-010, FR-013). */
    edits: Pick<SharedEdits, "hours" | "daysOff">;
    today: Day;
    /** Joins and leaves of the screen (FR-018): who takes part on top of the fresh read; a joined person starts at 0 h. */
    membership?: { edits: MembershipEdits; sprintIds: (teamId: string) => readonly string[] };
  }): Promise<Preview> {
    const sprints = await Promise.all(
      input.sprints.map(async (s): Promise<EditSprint> => {
        if (s.leftOut) return s;
        const page = await this.store.readFresh(input.request, s.teamId, s.sprintId);
        // A capacity that cannot be read is not written (II).
        if (!page.capacity) return { ...s, leftOut: "noSprint" };
        const read = peopleOf(page.capacity);
        const m = input.membership;
        // Joins and leaves reach sprints still running only (a past sprint is not touched).
        if (m && s.end >= input.today) {
          const taking = participantsWithEdits({
            read,
            edits: m.edits,
            teamId: s.teamId,
            sprintId: s.sprintId,
            teamSprintIds: m.sprintIds(s.teamId),
          });
          const people: SprintPeople = Object.fromEntries(
            taking.map((id) => [id, read[id] ?? { activities: { "": 0 }, daysOff: [] }]),
          );
          const left: SprintPeople = Object.fromEntries(
            Object.entries(read).filter(([id]) => takesPartIn(read, id) && !taking.includes(id)),
          );
          return {
            ...s,
            people,
            joined: taking.filter((id) => !takesPartIn(read, id)),
            left,
            ...(page.teamDaysOff ? { teamDaysOff: page.teamDaysOff } : {}),
          };
        }
        const people = read;
        return {
          ...s,
          people,
          ...(page.teamDaysOff ? { teamDaysOff: page.teamDaysOff } : {}),
        };
      }),
    );
    const all = capacityDiff({
      sprints,
      edits: input.edits,
      today: input.today,
    });
    const entries = sprints.reduce(
      (n, s) => n + Object.keys(s.people).filter((p) => takesPartIn(s.people, p)).length,
      0,
    );
    return {
      diffs: all,
      leftOut: all.filter((d) => d.leftOut),
      upToDate: entries - all.length,
      daysOffBeyond: daysOffBeyond(sprints, input.edits.daysOff),
    };
  }

  /** Step 2 (FR-012, FR-013): writes the changed diffs, one Changes group. */
  async confirm(input: {
    request: CapacityScope;
    diffs: readonly CapacityDiff[];
    title?: string;
    labels?: Labels;
    /** Called once per diff when it is settled (written, conflict, failed or forbidden). */
    onProgress?: (d: CapacityDiff) => void;
  }): Promise<ApplyResult> {
    const now = this.opts.now ?? Date.now;
    const r = input.request;
    const l = input.labels ?? {};
    const result: ApplyResult = {
      written: [],
      conflicts: [],
      failed: [],
      leftOut: [],
      group: newGroup(
        this.opts.newId?.() ?? `capacity-${String(now())}`,
        now(),
        input.title ?? "Apply capacity",
      ),
    };
    const lines = new Map<CapacityDiff, ChangeLine>();
    const todo = input.diffs.filter((d) => !d.leftOut && !samePerson(d.old, d.new));
    const removals: CapacityDiff[] = [];
    const written = (d: CapacityDiff): void => {
      result.written.push(d);
      lines.set(d, {
        id: 0,
        rev: 0,
        field: "capacity",
        old: summary(d.old),
        new: summary(d.new),
        capacity: {
          team: d.teamId,
          sprintId: d.sprintId,
          sprintName: l.sprint?.(d.teamId, d.sprintId) ?? d.sprintId,
          person: d.personId,
          ...(l.team ? { teamName: l.team(d.teamId) } : {}),
          ...(l.person ? { personName: l.person(d.personId) } : {}),
          before: structuredClone(d.old),
          after: structuredClone(d.new),
        },
      });
    };
    await pool(todo, CAPACITY_IN_FLIGHT, async (d) => {
      try {
        const cur = await this.current(r, d.teamId, d.sprintId, d.personId);
        if (!cur || !samePerson(cur, d.old)) {
          result.conflicts.push(d);
          input.onProgress?.(d);
          return;
        }
        // A leave is a page PUT, one per sprint after the other writes (it would undo them otherwise).
        if (d.remove) {
          removals.push(d);
          return;
        }
        await updateMemberCapacity(
          this.gateway,
          r.org,
          r.projectId,
          d.teamId,
          d.sprintId,
          d.personId,
          bodyOf(d.new),
        );
        written(d);
        input.onProgress?.(d);
      } catch (e) {
        if (isNoTeamWritePermission(e)) result.leftOut.push({ ...d, leftOut: "forbidden" });
        else result.failed.push({ diff: d, message: messageOf(e) });
        input.onProgress?.(d);
      }
    });
    const bySprint = new Map<string, CapacityDiff[]>();
    for (const d of removals) {
      const k = `${d.teamId}/${d.sprintId}`;
      bySprint.set(k, [...(bySprint.get(k) ?? []), d]);
    }
    await pool([...bySprint.values()], CAPACITY_IN_FLIGHT, async (group) => {
      const first = group[0];
      if (!first) return;
      try {
        await this.removeFrom(
          r,
          first.teamId,
          first.sprintId,
          new Set(group.map((d) => d.personId)),
        );
        for (const d of group) {
          written(d);
          input.onProgress?.(d);
        }
      } catch (e) {
        for (const d of group) {
          if (isNoTeamWritePermission(e)) result.leftOut.push({ ...d, leftOut: "forbidden" });
          else result.failed.push({ diff: d, message: messageOf(e) });
          input.onProgress?.(d);
        }
      }
    });
    // The lines in the order the diffs came.
    let group = result.group;
    for (const d of todo) {
      const line = lines.get(d);
      if (line) group = withLine(group, line);
    }
    const problems = [
      ...result.conflicts.map((d) => `${d.personId} · ${d.sprintId}: ${CHANGED_MEANWHILE}`),
      ...result.leftOut.map((d) => `${d.personId} · ${d.sprintId}: no team write permission`),
      ...result.failed.map((f) => `${f.diff.personId} · ${f.diff.sprintId}: ${f.message}`),
    ];
    result.group = problems.length > 0 ? failGroup(group, problems.join("\n")) : group;
    return result;
  }

  /** Undo (FR-013): `before` written back where the capacity still is `after`; else a conflict. */
  async undo(request: CapacityScope, group: ChangeGroup): Promise<UndoResult> {
    const out: UndoResult = { restored: [], conflicts: [], failed: [], group, pages: [] };
    const held = new Map<string, PageRead>();
    const mine = group.lines.filter((l) => l.capacity);
    if (group.state === "undone") return out;
    await pool(mine, CAPACITY_IN_FLIGHT, async (line) => {
      const c = line.capacity;
      if (!c) return;
      try {
        const page = await this.store.readFresh(request, c.team, c.sprintId);
        const cap = page.capacity;
        const e = cap ? peopleOf(cap)[c.person] : undefined;
        const cur = cap
          ? e
            ? { activities: e.activities, daysOff: e.daysOff }
            : { activities: {}, daysOff: [] }
          : undefined;
        if (!cap || !cur || !samePerson(cur, c.after)) {
          out.conflicts.push(line);
          return;
        }
        const k = `${c.team}/${c.sprintId}`;
        const joined = Object.keys(c.before.activities).length === 0;
        let saved: MemberCapacity | undefined;
        // A join had no entry before: undone, the person goes off the page again.
        if (joined)
          await this.removeFrom(
            request,
            c.team,
            c.sprintId,
            new Set([c.person]),
            () => held.get(`${c.team}/${c.sprintId}`) ?? page,
          );
        else
          saved = await updateMemberCapacity(
            this.gateway,
            request.org,
            request.projectId,
            c.team,
            c.sprintId,
            c.person,
            bodyOf(c.before),
          );
        // The page as it is now: the restored entry in the running copy of this sprint.
        const run = held.get(k)?.capacity ?? cap;
        const members = run.teamMembers.filter((m) => personKey(m.teamMember) !== c.person);
        const at = run.teamMembers.find((m) => personKey(m.teamMember) === c.person);
        if (!joined)
          members.push({
            ...(at ?? { teamMember: identityOf(saved, c.person) }),
            activities: Object.entries(c.before.activities).map(([name, capacityPerDay]) => ({
              name,
              capacityPerDay,
            })),
            daysOff: c.before.daysOff.map((x) => ({ start: x.start, end: x.end })),
          });
        held.set(k, { ...page, capacity: { ...run, teamMembers: members } });
        out.restored.push(line);
      } catch (e) {
        out.failed.push({ line, message: messageOf(e) });
      }
    });
    for (const [k, page] of held) {
      const [teamId = "", sprintId = ""] = k.split("/");
      out.pages.push({ teamId, sprintId, page });
    }
    const left = group.lines.filter((l) => !out.restored.includes(l));
    const problems = [
      ...out.conflicts.map(
        (l) =>
          `${l.capacity?.personName ?? l.capacity?.person} · ${l.capacity?.sprintName}: ${CHANGED_MEANWHILE}`,
      ),
      ...out.failed.map((f) => `${f.line.capacity?.sprintName}: ${f.message}`),
    ];
    if (problems.length === 0) {
      const { error: _error, ...rest } = group;
      out.group = { ...rest, state: "undone" };
    } else {
      out.group = {
        ...group,
        lines: left,
        state: left.length === group.lines.length ? group.state : "partly",
        error: problems.join("\n"),
      };
    }
    return out;
  }
}
