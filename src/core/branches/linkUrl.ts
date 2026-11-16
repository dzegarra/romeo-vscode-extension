// The ArtifactLink URL of a branch (API-DEV-1), the inverse of `parseArtifactLink` (005). The
// branch is escaped as a whole, so its slashes become `%2F` like the ones Azure DevOps writes.

export const branchLinkUrl = (projectId: string, repoId: string, branch: string): string =>
  `vstfs:///Git/Ref/${projectId}%2F${repoId}%2FGB${encodeURIComponent(branch)}`;
