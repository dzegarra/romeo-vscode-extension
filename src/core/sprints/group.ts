import type { SprintGroup, Team } from "./model";

// One group per current sprint, with every followed team that selected it (003/FR-004).
// Dated sprints by start date, then undated ones, then by name.

export function groupCurrentSprints(teams: readonly Team[]): SprintGroup[] {
  const groups = new Map<string, SprintGroup>();
  for (const team of teams) {
    if (!team.current) continue;
    const key = team.current.path.toLowerCase();
    const g = groups.get(key);
    if (g) g.teams.push(team);
    else groups.set(key, { sprint: team.current, teams: [team] });
  }
  return [...groups.values()].sort(
    (a, b) =>
      Number(a.sprint.start === undefined) - Number(b.sprint.start === undefined) ||
      (a.sprint.start ?? "").localeCompare(b.sprint.start ?? "") ||
      a.sprint.name.localeCompare(b.sprint.name),
  );
}
