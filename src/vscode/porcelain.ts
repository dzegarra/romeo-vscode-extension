// `git worktree list --porcelain` (git documentation): blocks separated by blank lines, each with
// `worktree <path>`, then `HEAD <sha>` and `branch refs/heads/<name>` or `detached`, or `bare`.
// Pure: no vscode import, so it is unit-tested (007 T011).

export interface WorktreeEntry {
  path: string;
  /** Absent when detached. */
  branch?: string;
}

export function parsePorcelain(text: string): WorktreeEntry[] {
  const out: WorktreeEntry[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const lines = block.split(/\r?\n/).filter(Boolean);
    const path = lines.find((l) => l.startsWith("worktree "))?.slice("worktree ".length);
    if (!path || lines.includes("bare")) continue;
    const ref = lines.find((l) => l.startsWith("branch "))?.slice("branch ".length);
    const branch = ref?.startsWith("refs/heads/") ? ref.slice("refs/heads/".length) : undefined;
    out.push(branch ? { path, branch } : { path });
  }
  return out;
}
