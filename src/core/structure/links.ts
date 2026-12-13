import type { StructureLinkTarget } from "../../webview/structureProtocol";

// Browser addresses of the iteration and area settings pages (049 FR-014, API-WEB-1). The project
// name is a path segment; the team is its id, always passed (without it the page shows the team
// last picked). Pure: the host supplies the organization URL and opens the result.

/** The address of the page, or `undefined` for a team page without a team id. */
export function structureLinkUrl(
  orgUrl: string,
  project: string,
  target: StructureLinkTarget,
  teamId?: string,
): string | undefined {
  const base = `${orgUrl.replace(/\/+$/, "")}/${encodeURIComponent(project)}/_settings`;
  const tab = target.endsWith("Iterations") ? "iterations" : "areas";
  if (target.startsWith("project")) return `${base}/work?_a=${tab}`;
  if (!teamId) return undefined;
  return `${base}/work-team?teamId=${encodeURIComponent(teamId)}&_a=${tab}`;
}
