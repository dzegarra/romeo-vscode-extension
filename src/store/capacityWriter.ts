import type { Gateway } from "../azdo/gateway";
import { isNoTeamWritePermission, updateMemberCapacity } from "../azdo/endpoints/work";
import { newGroup, failGroup, withLine } from "../core/planner/changes";
import {
  participantsWithEdits,
  peopleOf,
  type MembershipEdits,
} from "../core/planner/people/participation";
import {
  capacityDiff,
  type CapacityDiff,
  type CapacityPerson,
  type SplitSprint,
} from "../core/planner/people/sharedSplit";
import type { Period } from "../core/planner/people/sharedSplit";
import { daysOffBeyond } from "../core/planner/people/sharedDaysOff";
import type { DayRange } from "../core/team/daysOff";
import type { Day } from "../core/planner/dates";
import type { ChangeGroup, ChangeLine } from "../webview/plannerProtocol";
import { CAPACITY_IN_FLIGHT, type CapacityRequest, type CapacityStore } from "./capacityStore";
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
  /** What the demand was by (the project's mode), as given. */
  demandKind: string | undefined;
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

export interface UndoResult {
  restored: ChangeLine[];
  conflicts: ChangeLine[];
  failed: { line: ChangeLine; message: string }[];
  group: ChangeGroup;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const rangeKey = (r: { start: string; end: string }): string => `${r.start}..${r.end}`;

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

const summary = (p: CapacityPerson): string =>
  Object.entries(p.activities)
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

export class CapacityWriter {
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

  /** Step 1 (FR-011): fresh reads, then the diffs. Nothing is written. */
  async preview(input: {
    request: CapacityScope;
    sprints: readonly SplitSprint[];
    periods: Readonly<Record<string, readonly Period[]>>;
    /** Days off typed per person (FR-010). */
    daysOff?: Readonly<Record<string, readonly DayRange[]>>;
    today: Day;
    to: Day;
    demandKind?: string;
    /** Joins and leaves of the screen (FR-018): who takes part on top of the fresh read; a joined person starts at 0 h. */
    membership?: { edits: MembershipEdits; sprintIds: (teamId: string) => readonly string[] };
  }): Promise<Preview> {
    const sprints = await Promise.all(
      input.sprints.map(async (s): Promise<SplitSprint> => {
        if (s.leftOut) return s;
        const page = await this.store.readFresh(input.request, s.teamId, s.sprintId);
        // A capacity that cannot be read is not written (II).
        if (!page.capacity) return { ...s, leftOut: "noSprint" };
        const read = peopleOf(page.capacity);
        const m = input.membership;
        const people = m
          ? Object.fromEntries(
              participantsWithEdits({
                read,
                edits: m.edits,
                teamId: s.teamId,
                sprintId: s.sprintId,
                teamSprintIds: m.sprintIds(s.teamId),
              }).map((id) => [id, read[id] ?? { activities: { "": 0 }, daysOff: [] }]),
            )
          : read;
        return {
          ...s,
          people,
          ...(page.teamDaysOff ? { teamDaysOff: page.teamDaysOff } : {}),
        };
      }),
    );
    const all = capacityDiff({
      sprints,
      periods: input.periods,
      ...(input.daysOff ? { daysOff: input.daysOff } : {}),
      today: input.today,
      to: input.to,
    });
    const entries = sprints.reduce(
      (n, s) => n + Object.keys(s.people).filter((p) => takesPartIn(s.people, p)).length,
      0,
    );
    return {
      diffs: all,
      leftOut: all.filter((d) => d.leftOut),
      upToDate: entries - all.length,
      daysOffBeyond: daysOffBeyond(sprints, input.daysOff ?? {}),
      demandKind: input.demandKind,
    };
  }

  /** Step 2 (FR-012, FR-013): writes the changed diffs, one Changes group. */
  async confirm(input: {
    request: CapacityScope;
    diffs: readonly CapacityDiff[];
    title?: string;
    labels?: Labels;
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
    await pool(todo, CAPACITY_IN_FLIGHT, async (d) => {
      try {
        const cur = await this.current(r, d.teamId, d.sprintId, d.personId);
        if (!cur || !samePerson(cur, d.old)) {
          result.conflicts.push(d);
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
      } catch (e) {
        if (isNoTeamWritePermission(e)) result.leftOut.push({ ...d, leftOut: "forbidden" });
        else result.failed.push({ diff: d, message: messageOf(e) });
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
    const out: UndoResult = { restored: [], conflicts: [], failed: [], group };
    const mine = group.lines.filter((l) => l.capacity);
    if (group.state === "undone") return out;
    await pool(mine, CAPACITY_IN_FLIGHT, async (line) => {
      const c = line.capacity;
      if (!c) return;
      try {
        const cur = await this.current(request, c.team, c.sprintId, c.person);
        if (!cur || !samePerson(cur, c.after)) {
          out.conflicts.push(line);
          return;
        }
        await updateMemberCapacity(
          this.gateway,
          request.org,
          request.projectId,
          c.team,
          c.sprintId,
          c.person,
          bodyOf(c.before),
        );
        out.restored.push(line);
      } catch (e) {
        out.failed.push({ line, message: messageOf(e) });
      }
    });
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
