import type { Gateway } from "../gateway";

// Organization and project endpoints (no logic).

export interface ConnectionData {
  authenticatedUser: {
    id: string;
    /** The graph descriptor: the key of the user's photo (API-PPL-2). */
    subjectDescriptor?: string;
    providerDisplayName?: string;
    customDisplayName?: string;
    properties?: { Account?: { $value?: string } };
  };
}

export interface Project {
  id: string;
  name: string;
  defaultTeam?: { id: string; name: string };
  capabilities?: { processTemplate?: { templateName?: string; templateTypeId?: string } };
}

const enc = encodeURIComponent;

export function connectionData(gateway: Gateway, org: string): Promise<ConnectionData> {
  return gateway.json<ConnectionData>({
    org,
    method: "GET",
    path: "/_apis/connectionData",
    apiVersion: "7.1-preview",
  });
}

export function project(gateway: Gateway, org: string, name: string): Promise<Project> {
  return gateway.json<Project>({
    org,
    method: "GET",
    path: `/_apis/projects/${enc(name)}`,
    query: { includeCapabilities: true },
    apiVersion: "7.1",
  });
}

export async function projects(gateway: Gateway, org: string): Promise<Project[]> {
  const answer = await gateway.json<{ value: Project[] }>({
    org,
    method: "GET",
    path: "/_apis/projects",
    query: { $top: 500 },
    apiVersion: "7.1",
  });
  return answer.value;
}
