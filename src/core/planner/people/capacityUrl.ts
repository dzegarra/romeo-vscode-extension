// The web address of a team's Capacity page for a sprint (035/FR-014), as Azure DevOps builds it:
// `https://dev.azure.com/{org}/{project}/_sprints/capacity/{team}/{iteration path with "/"}`. Pure.

/** `sprint` is an iteration path (`Project\Sprint 1`, with or without a leading `\`) or just the sprint's name. */
export function capacityPageUrl(
  c: { org: string; project: string },
  team: string,
  sprint: string,
): string {
  const parts = sprint.split("\\").filter((p) => p !== "");
  const path = parts.length > 1 ? parts : [c.project, ...parts];
  return `https://dev.azure.com/${encodeURIComponent(c.org)}/${encodeURIComponent(c.project)}/_sprints/capacity/${encodeURIComponent(team)}/${path.map(encodeURIComponent).join("/")}`;
}
