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

/** The user's teams first, then alphabetical (without case); the order of the columns. */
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

/** The columns in order. */
export const teamColumns = (teams: readonly TeamInput[]): TeamColumn[] =>
  orderTeams(teams).map(teamColumn);
