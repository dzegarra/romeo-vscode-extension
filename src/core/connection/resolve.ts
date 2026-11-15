import { parseRemoteUrl, type RemoteTarget } from "./remoteUrl";

// Which organization and project the window works with (001/FR-002): settings win over the
// remote; among remotes `origin` first, then the first Azure DevOps one.

export interface GitRemote {
  name: string;
  fetchUrl?: string;
  pushUrl?: string;
}

export interface ConnectionSettings {
  organization?: string;
  project?: string;
}

export type ResolvedConnection =
  | { kind: "found"; org: string; project: string; source: "settings" | "remote"; repo?: string }
  | { kind: "none" };

/** Both settings set: git need not be waited for (FR-002). */
export function settingsAreComplete(s: ConnectionSettings): boolean {
  return Boolean(s.organization?.trim() && s.project?.trim());
}

export function remoteTarget(remotes: readonly GitRemote[]): RemoteTarget | undefined {
  const ordered = [
    ...remotes.filter((r) => r.name === "origin"),
    ...remotes.filter((r) => r.name !== "origin"),
  ];
  for (const r of ordered) {
    for (const url of [r.fetchUrl, r.pushUrl]) {
      const t = url ? parseRemoteUrl(url) : undefined;
      if (t) return t;
    }
  }
  return undefined;
}

export function resolveConnection(
  settings: ConnectionSettings,
  remotes: readonly GitRemote[],
): ResolvedConnection {
  const org = settings.organization?.trim();
  const project = settings.project?.trim();
  if (org && project) return { kind: "found", org, project, source: "settings" };
  const t = remoteTarget(remotes);
  if (t) {
    // A setting that names only the organization still wins for that part only when it matches;
    // a different organization with no project is not a connection yet.
    if (org && org.toLowerCase() !== t.org.toLowerCase()) return { kind: "none" };
    return {
      kind: "found",
      org: t.org,
      project: project || t.project,
      source: "remote",
      repo: t.repo,
    };
  }
  return { kind: "none" };
}
