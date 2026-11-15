import type { ListAnswer } from "../../core/answers";
import type { Gateway } from "../gateway";

export interface TeamRef {
  id: string;
  name: string;
  projectId?: string;
  projectName?: string;
}

/** The user's teams of every project, in one request (API-TEAM-1). */
export async function myTeams(gateway: Gateway, org: string): Promise<TeamRef[]> {
  const a = await gateway.json<ListAnswer<TeamRef>>({
    org,
    method: "GET",
    path: "/_apis/teams",
    query: { $mine: true, $top: 1000 },
    apiVersion: "7.1-preview.3",
  });
  return a.value;
}

/** Every team of a project (Choose teams…, 004 board visibility). */
export async function projectTeams(
  gateway: Gateway,
  org: string,
  project: string,
): Promise<TeamRef[]> {
  const a = await gateway.json<ListAnswer<TeamRef>>({
    org,
    method: "GET",
    path: `/_apis/projects/${encodeURIComponent(project)}/teams`,
    query: { $top: 1000 },
    apiVersion: "7.1",
  });
  return a.value;
}
