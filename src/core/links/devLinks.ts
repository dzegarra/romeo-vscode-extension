import type { DevelopmentReference } from "./model";

// ArtifactLink URLs (005/FR-007, API-DEV-1): `%2F` separates the parts and is decoded without
// case, since Azure DevOps writes `%2f` and clients may write `%2F`.

const split = (rest: string): string[] => rest.split(/%2f/i).map((p) => decodeURIComponent(p));

export function parseArtifactLink(url: string, name?: string): DevelopmentReference {
  const m = /^vstfs:\/\/\/([^/]+)\/([^/]+)\/(.+)$/i.exec(url);
  const other: DevelopmentReference = { kind: "other", url, ...(name ? { name } : {}) };
  if (!m) return other;
  const [, tool = "", kind = "", rest = ""] = m;
  try {
    if (/^git$/i.test(tool)) {
      const [projectId, repositoryId, ...tail] = split(rest);
      if (!projectId || !repositoryId || tail.length === 0) return other;
      if (/^ref$/i.test(kind)) {
        const ref = tail.join("/");
        return ref.startsWith("GB")
          ? { kind: "branch", projectId, repositoryId, branch: ref.slice(2) }
          : other;
      }
      if (/^commit$/i.test(kind))
        return { kind: "commit", projectId, repositoryId, commitId: tail.join("/") };
      if (/^pullrequestid$/i.test(kind)) {
        const id = Number(tail.join(""));
        return Number.isInteger(id)
          ? { kind: "pullRequest", projectId, repositoryId, pullRequestId: id }
          : other;
      }
    }
    if (/^build$/i.test(tool) && /^build$/i.test(kind))
      return { kind: "build", buildId: decodeURIComponent(rest) };
  } catch {
    return other; // malformed escape
  }
  return other;
}
