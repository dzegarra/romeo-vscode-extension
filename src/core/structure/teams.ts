// Team columns of the project-structure panel (049, FR-002, FR-009, FR-010).
import type { TeamFieldValues, TeamIteration, TeamSettings } from "../answers";
import type { TeamColumn } from "./model";

/** What one team's reads gave: all of them, or the reason they failed (FR-010). */
export type TeamReads =
  | {
      ok: true;
      settings: TeamSettings;
      fieldValues: TeamFieldValues;
      iterations: readonly TeamIteration[];
    }
  | { ok: false; reason: string };

export interface TeamInput {
  id: string;
  name: string;
  /** The user is a member of the team. */
  yours: boolean;
  reads: TeamReads;
}

const UNSET_GUID = "00000000-0000-0000-0000-000000000000";

/** API-TEAM-3: a new team has no area value and no backlog iteration. */
export function isNotSetUp(settings: TeamSettings, fieldValues: TeamFieldValues): boolean {
  const backlog = settings.backlogIteration?.id;
  return fieldValues.values.length === 0 || !backlog || backlog === UNSET_GUID;
}

/** The user's teams first, then alphabetical (without case): the order the marks are computed in. */
export function orderTeams<T extends { name: string; yours: boolean }>(teams: readonly T[]): T[] {
  return [...teams].sort(
    (a, b) =>
      Number(b.yours) - Number(a.yours) ||
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

export function teamColumn(team: TeamInput): TeamColumn {
  const base = { id: team.id, name: team.name, yours: team.yours };
  const r = team.reads;
  if (!r.ok) return { ...base, status: "unreadable", reason: r.reason };
  const s = r.settings;
  const backlog = s.backlogIteration?.id === UNSET_GUID ? undefined : s.backlogIteration?.name;
  return {
    ...base,
    status: isNotSetUp(s, r.fieldValues) ? "notSetUp" : "ok",
    ...(backlog ? { backlogIteration: backlog } : {}),
    ...(s.defaultIteration?.name ? { defaultIteration: s.defaultIteration.name } : {}),
    ...(s.defaultIterationMacro ? { defaultMacro: s.defaultIterationMacro } : {}),
    ...(r.fieldValues.defaultValue ? { defaultArea: r.fieldValues.defaultValue } : {}),
  };
}

/**
 * How likely a team is still in use, from its sprints (the server's time frame, API-TEAM-12):
 * 0 a current or future sprint; 1 only past sprints; 2 no sprints, or its reads failed.
 */
function activity(team: TeamInput): { tier: number; lastFinish: string } {
  const r = team.reads;
  if (!r.ok || r.iterations.length === 0) return { tier: 2, lastFinish: "" };
  let lastFinish = "";
  let live = false;
  for (const it of r.iterations) {
    const f = it.attributes.timeFrame;
    if (f === "current" || f === "future") live = true;
    const finish = it.attributes.finishDate ?? "";
    if (finish > lastFinish) lastFinish = finish;
  }
  return { tier: live ? 0 : 1, lastFinish };
}

/**
 * The order of the columns: the user's teams first; then the teams most likely still active: those
 * with a current or future sprint (A–Z), then those with only past sprints (most recent last sprint
 * first), then those with no sprints or that couldn't be read (A–Z).
 */
export function orderByActivity(teams: readonly TeamInput[]): TeamInput[] {
  const seen = new Map(teams.map((t) => [t, activity(t)]));
  return [...teams].sort((a, b) => {
    const x = seen.get(a)!;
    const y = seen.get(b)!;
    return (
      Number(b.yours) - Number(a.yours) ||
      x.tier - y.tier ||
      (x.tier === 1 && x.lastFinish !== y.lastFinish
        ? x.lastFinish < y.lastFinish
          ? 1
          : -1
        : 0) ||
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    );
  });
}

/** The columns in order (`orderByActivity`). */
export const teamColumns = (teams: readonly TeamInput[]): TeamColumn[] =>
  orderByActivity(teams).map(teamColumn);
