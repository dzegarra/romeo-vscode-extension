// The git remote URL forms of Azure Repos (API-ORG-3) → organization, project, repository,
// with URL-encoded names decoded. Anything else → undefined (constitution II: unknown is silent).

export interface RemoteTarget {
  org: string;
  project: string;
  repo: string;
}

function decode(part: string): string | undefined {
  try {
    return decodeURIComponent(part);
  } catch {
    return undefined;
  }
}

function target(
  org: string | undefined,
  project: string | undefined,
  repo: string | undefined,
): RemoteTarget | undefined {
  if (!org || !project || !repo) return undefined;
  const o = decode(org);
  const p = decode(project);
  const r = decode(repo.replace(/\.git$/i, ""));
  return o && p && r ? { org: o, project: p, repo: r } : undefined;
}

const PATTERNS: { re: RegExp; groups: [number, number, number] }[] = [
  // https://[user@]dev.azure.com/{org}/{project}/_git/{repo}
  {
    re: /^https?:\/\/(?:[^@/]+@)?dev\.azure\.com\/([^/]+)\/([^/]+)\/_git\/([^/?#]+)\/?$/i,
    groups: [1, 2, 3],
  },
  // https://{org}.visualstudio.com/[DefaultCollection/]{project}/_git/{repo}
  {
    re: /^https?:\/\/(?:[^@/]+@)?([^./]+)\.visualstudio\.com\/(?:DefaultCollection\/)?([^/]+)\/_git\/([^/?#]+)\/?$/i,
    groups: [1, 2, 3],
  },
  // git@ssh.dev.azure.com:v3/{org}/{project}/{repo}, ssh://git@ssh.dev.azure.com/v3/…
  {
    re: /^(?:ssh:\/\/)?[^@]+@ssh\.dev\.azure\.com[:/]v3\/([^/]+)\/([^/]+)\/([^/]+?)\/?$/i,
    groups: [1, 2, 3],
  },
  // {org}@vs-ssh.visualstudio.com:v3/{org}/{project}/{repo}
  {
    re: /^(?:ssh:\/\/)?[^@]+@vs-ssh\.visualstudio\.com[:/]v3\/([^/]+)\/([^/]+)\/([^/]+?)\/?$/i,
    groups: [1, 2, 3],
  },
];

export function parseRemoteUrl(url: string): RemoteTarget | undefined {
  const u = url.trim();
  for (const { re, groups } of PATTERNS) {
    const m = re.exec(u);
    if (m) return target(m[groups[0]], m[groups[1]], m[groups[2]]);
  }
  return undefined;
}
