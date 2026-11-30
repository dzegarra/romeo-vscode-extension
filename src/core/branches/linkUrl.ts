// The ArtifactLink URL of a branch (API-DEV-1), the inverse of `parseArtifactLink` (005). The
// branch is escaped as a whole, so its slashes become `%2F` like the ones Azure DevOps writes.

export const branchLinkUrl = (projectId: string, repoId: string, branch: string): string =>
  `vstfs:///Git/Ref/${projectId}%2F${repoId}%2FGB${encodeURIComponent(branch)}`;

/** The ArtifactLink URL of a pull request (API-DEV-1): `%2f` separates the parts, like Azure DevOps writes it. */
export const pullRequestLinkUrl = (projectId: string, repoId: string, id: number): string =>
  `vstfs:///Git/PullRequestId/${projectId}%2f${repoId}%2f${String(id)}`;
