import type { CapacityDiff } from "../../../core/planner/people/memberEdits.ts";
import type { CapacityApplyLabels, TargetNote } from "./CapacityApplyDialog.tsx";

export interface DaysOffLine {
  sign: "+" | "−";
  /** "Dec 22 – Jan 6". */
  text: string;
  /** "all teams", or the names of the teams the range changes in. */
  scope: string;
}
export interface SprintLine {
  teamId: string;
  sprintId: string;
  /** Undefined: not set in Azure DevOps. */
  old: number | undefined;
  /** Undefined: removed. */
  now: number | undefined;
}
export interface ActivityGroup {
  key: string;
  name: string;
  colour: number | undefined;
  teams: { teamId: string; sprints: SprintLine[] }[];
}
export interface PersonGroup {
  personId: string;
  name: string;
  /** The diffs of the person (a team sprint each). */
  changes: number;
  daysOff: DaysOffLine[];
  activities: ActivityGroup[];
  /** "2 days over target in Team A · Sprint 1", one per note. */
  notes: string[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: string) =>
  `${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ""} ${Number(iso.slice(8, 10))}`;
/** "Dec 22 – Jan 6", or "Dec 22" for one day. */
export const rangeText = (r: { start: string; end: string }) =>
  r.start === r.end ? day(r.start) : `${day(r.start)} – ${day(r.end)}`;

/** Azure DevOps sends "2026-12-22T00:00:00Z", typed ranges are "2026-12-22": the day part of either. */
const dayOf = (iso: string) => iso.slice(0, 10);
const nextDay = (iso: string) => {
  const d = new Date(`${dayOf(iso)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/**
 * Days-off parts are cut per team sprint (FR-012): parts of one sign that overlap or touch are one range again,
 * with the teams of all its parts.
 */
function mergeParts<T extends { sign: "+" | "−"; start: string; end: string; teams: Set<string> }>(
  parts: readonly T[],
): T[] {
  const out: T[] = [];
  for (const sign of ["+", "−"] as const) {
    const sorted = parts
      .filter((p) => p.sign === sign)
      .map((p) => ({ ...p, start: dayOf(p.start), end: dayOf(p.end) }))
      .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    let cur: T | undefined;
    for (const p of sorted) {
      if (cur && p.start <= nextDay(cur.end)) {
        if (p.end > cur.end) cur.end = p.end;
        for (const t of p.teams) cur.teams.add(t);
      } else {
        cur = { ...p, teams: new Set(p.teams) };
        out.push(cur);
      }
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.sign.localeCompare(b.sign));
}

/** The diffs by person (sorted by name): days off merged across teams, then activities in planner order. */
export function groupByPerson(
  diffs: readonly CapacityDiff[],
  labels: CapacityApplyLabels,
  targetNotes: readonly TargetNote[] = [],
): PersonGroup[] {
  const order = labels.activities ?? [];
  const rank = (key: string) => {
    if (key === "") return Number.MAX_SAFE_INTEGER;
    const i = order.findIndex((a) => a.key === key);
    return i < 0 ? order.length : i;
  };
  const ids = [...new Set(diffs.map((d) => d.personId))];
  const people = ids.map((personId): PersonGroup => {
    const mine = diffs.filter((d) => d.personId === personId);
    const teams = new Set(mine.map((d) => d.teamId));
    // days off: one line per sign and range, with the teams it changes in
    const off = new Map<
      string,
      { sign: "+" | "−"; start: string; end: string; teams: Set<string> }
    >();
    const activities = new Map<string, ActivityGroup>();
    for (const d of mine) {
      // by day: a range read from Azure DevOps (timestamps) and written back as typed is unchanged
      const text = (r: { start: string; end: string }) => `${dayOf(r.start)}/${dayOf(r.end)}`;
      const before = new Set(d.old.daysOff.map(text));
      const after = new Set(d.new.daysOff.map(text));
      const changes = [
        ...d.new.daysOff.filter((r) => !before.has(text(r))).map((r) => ["+", r] as const),
        ...d.old.daysOff.filter((r) => !after.has(text(r))).map((r) => ["−", r] as const),
      ];
      for (const [sign, r] of changes) {
        const k = `${sign}${text(r)}`;
        const line = off.get(k) ?? { sign, start: r.start, end: r.end, teams: new Set<string>() };
        line.teams.add(d.teamId);
        off.set(k, line);
      }
      const keys = new Set([...Object.keys(d.old.activities), ...Object.keys(d.new.activities)]);
      for (const key of keys) {
        const was = d.old.activities[key];
        const now = d.new.activities[key];
        if (was === now) continue;
        const group = activities.get(key) ?? {
          key,
          name: key === "" ? "No activity" : (order.find((a) => a.key === key)?.label ?? key),
          colour: order.find((a) => a.key === key)?.colour,
          teams: [],
        };
        let team = group.teams.find((t) => t.teamId === d.teamId);
        if (!team) group.teams.push((team = { teamId: d.teamId, sprints: [] }));
        team.sprints.push({ teamId: d.teamId, sprintId: d.sprintId, old: was, now });
        activities.set(key, group);
      }
    }
    return {
      personId,
      name: labels.person(personId),
      changes: mine.length,
      daysOff: mergeParts([...off.values()]).map((l) => ({
        sign: l.sign,
        text: rangeText(l),
        scope:
          l.teams.size === teams.size
            ? "all teams"
            : [...l.teams].map((t) => labels.team(t)).join(", "),
      })),
      activities: [...activities.values()].sort((a, b) => rank(a.key) - rank(b.key)),
      notes: targetNotes
        .filter((n) => n.personId === personId)
        .map(
          (n) =>
            `${n.days} ${n.days === 1 ? "day" : "days"} ${n.kind} target in ${labels.team(n.teamId)} · ${labels.sprint(n.teamId, n.sprintId)}`,
        ),
    };
  });
  return people.sort((a, b) => a.name.localeCompare(b.name));
}
