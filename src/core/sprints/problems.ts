import type { Team, TeamProblem } from "./model";

// "Not set up" teams in the team list (003 FR-007): said in words, never as an error.

const WORDS: Record<TeamProblem, string> = {
  noSprints: "no sprints",
  noArea: "no area",
  noBacklogIteration: "no backlog iteration",
};

/** What is missing in a team, or undefined when it is set up or unknown (constitution II). */
export function notSetUp(team: Team | undefined): string | undefined {
  if (!team) return undefined;
  const missing = team.problems.map((p) => WORDS[p]);
  if (team.sprints.length > 0 && !team.current) missing.push("no current sprint");
  return missing.length > 0 ? `not set up: ${missing.join(", ")}` : undefined;
}
