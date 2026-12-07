import { isAzdoError } from "../azdo/errors";
import { withFeature } from "../azdo/feature";
import type { GitRef, GitRepository, PolicyConfiguration } from "../core/answers";
import { deletableBranches } from "../core/branches/deletable";
import { headsName } from "../core/branches/key";
import { existence, type RepoRefs } from "../core/branches/refs";
import { Emitter } from "../core/emitter";
import type { DataLayer } from "./data/dataLayer";
import { HeldMap, StoreLayer } from "./data/held";
import type { WorkItemCard } from "../core/myWork/model";
import {
  known,
  NO_BRANCH_FACTS,
  type BranchFacts,
  type FailReason,
  type Known,
  type BranchRef,
  type PullRequestFact,
} from "../core/sidebar/inputs";
import type { GitWindowState } from "../vscode/gitState";

// The read slice of 007 (BranchFacts of specs/010-sidebar/contracts/inputs.md): existence of
// linked branches (refs of each repository, 10 minutes, SC-002), this window's branch and the
// other worktrees, and the branches that can go. The store reads only what the inputs point at;
// with no linked branch, no git repository and no pull requests it makes no request.

const FEATURE = "branches";
const REFS_TTL_MS = 10 * 60_000;
const PROJECT_TTL_MS = 60 * 60_000;

export interface BranchStoreDeps {
  refs: (org: string, repoId: string) => Promise<{ refs: GitRef[]; complete: boolean }>;
  repositories: (org: string, project: string) => Promise<GitRepository[]>;
  policies: (org: string, project: string) => Promise<PolicyConfiguration[]>;
  now?: () => number;
  /** The data layer of an organization (036/FR-012); absent: the store holds its own (tests). */
  layer?: (org: string) => DataLayer;
}

export interface BranchStoreInput {
  connection: { org: string; project: string } | undefined;
  /** 004's cards (their `branchRefs`, 010 T007). */
  cards: readonly Pick<WorkItemCard, "branchRefs">[];
  /** 008: my pull requests. */
  mine: Known<PullRequestFact[]>;
  /**
   * Source branches of the active PRs the sidebar draws (mine and reviews): their existence is
   * read with the linked branches, from the same refs lists, so a PR card can offer Check out.
   */
  prBranches?: readonly BranchRef[];
  git: GitWindowState;
}

interface Entry<T> {
  at: number;
  value: Known<T>;
}

/** Failures that are worth remembering (a repository the user cannot read); others are retried. */
const lasting = (e: unknown) =>
  isAzdoError(e) &&
  (e.kind === "projectNotFound" || (e.kind === "http" && (e.status === 403 || e.status === 404)));

export function failReason(e: unknown): FailReason {
  if (!isAzdoError(e)) return "server";
  switch (e.kind) {
    case "signInRequired":
    case "identityNotAccepted":
      return "auth";
    case "throttled":
      return "throttled";
    case "offline":
      return "network";
    case "projectNotFound":
      return "forbidden";
    case "http":
      return e.status === 403 || e.status === 404 ? "forbidden" : "server";
  }
}

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export class BranchStore {
  private current: BranchFacts = NO_BRANCH_FACTS;
  private readonly changed = new Emitter<BranchFacts>();
  readonly onDidChange = this.changed.event;
  // Held answers as rows of the organization's data layer (036/FR-012), with their age (`at`).
  private readonly layer: StoreLayer;
  private readonly refsCache: HeldMap<Entry<RepoRefs>>;
  private readonly repoCache: HeldMap<Entry<GitRepository[]>>;
  private readonly policyCache: HeldMap<Entry<PolicyConfiguration[]>>;

  constructor(private readonly deps: BranchStoreDeps) {
    this.layer = new StoreLayer(deps.layer);
    const at = (e: { at: number }) => ({ readAt: e.at });
    this.refsCache = new HeldMap<Entry<RepoRefs>>(this.layer.current, "repos", "refs", at);
    this.repoCache = new HeldMap<Entry<GitRepository[]>>(
      this.layer.current,
      "repos",
      "repositories",
      at,
    );
    this.policyCache = new HeldMap<Entry<PolicyConfiguration[]>>(
      this.layer.current,
      "policies",
      "configurations",
      at,
    );
  }

  get facts(): BranchFacts {
    return this.current;
  }

  /** Forgets every cached answer (Refresh, 006 story 1). */
  clear(): void {
    this.refsCache.clear();
    this.repoCache.clear();
    this.policyCache.clear();
  }

  /** Forgets what is cached of one repository, after a write (007 T027); the next update reads it again. */
  forgetRepository(repoId: string): void {
    this.refsCache.delete(repoId.toLowerCase());
  }

  /**
   * Forgets only the refs answers that FAILED (a cached 403/404), so the next update asks again.
   * Called only by a Retry click (019 FR-011), never by a cycle or a git change: those keep the
   * 10 minutes of a refused repository.
   */
  forgetFailedRefs(): void {
    for (const id of this.refsCache.keys())
      if (this.refsCache.get(id)?.value.status === "failed") this.refsCache.delete(id);
  }

  /**
   * This window's branch with its repository id, for the status bar (011 R9): the repository of
   * the git remote by name, from the project's repositories (cached an hour, shared with `update`).
   * null: no repository of this project or no branch; undefined: not known (unread, or failed).
   */
  async currentBranch(
    connection: { org: string; project: string } | undefined,
    git: GitWindowState,
  ): Promise<BranchRef | null | undefined> {
    if (connection) this.layer.use(connection.org);
    if (git.kind === "unknown") return undefined;
    if (
      !connection ||
      git.kind === "none" ||
      !git.remote ||
      !git.branch ||
      !sameText(git.remote.org, connection.org) ||
      !sameText(git.remote.project, connection.project)
    )
      return null;
    const remote = git.remote;
    const repositories = await this.project(
      this.repoCache,
      connection.org,
      connection.project,
      this.deps.repositories,
    );
    if (repositories.status !== "known") return undefined;
    const repo = repositories.value.find((r) => sameText(r.name, remote.repo));
    return repo ? { repoId: repo.id, branch: git.branch } : null;
  }

  async update(input: BranchStoreInput): Promise<BranchFacts> {
    const { connection } = input;
    if (!connection) return this.set(NO_BRANCH_FACTS);
    const asOf = new Date(this.now()).toISOString();
    const { org, project } = connection;
    this.layer.use(org);

    // 1. Existence of the linked branches (story 1).
    const linked = [...input.cards.flatMap((c) => c.branchRefs), ...(input.prBranches ?? [])];
    const mine = input.mine.status === "known" ? input.mine.value : [];
    const completedRepos = mine
      .filter((p) => p.mine && p.status === "completed")
      .map((p) => p.repoId);
    const repoIds = [
      ...new Set([...linked.map((b) => b.repoId), ...completedRepos].map((r) => r.toLowerCase())),
    ];
    const refs = new Map<string, Known<RepoRefs>>();
    await Promise.all(repoIds.map(async (id) => refs.set(id, await this.refsOf(org, id))));
    const linkedRepos = [...new Set(linked.map((b) => b.repoId.toLowerCase()))];
    const linkedRefs = linkedRepos.map((id) => refs.get(id)!);
    const allFailed = linkedRefs.length > 0 && linkedRefs.every((r) => r.status === "failed");
    const exists: BranchFacts["exists"] = allFailed
      ? (linkedRefs[0] as Extract<Known<RepoRefs>, { status: "failed" }>)
      : known(existence(linked, refs), asOf);

    // 2. This window's branch and the other worktrees (story 3).
    const git = input.git;
    const needRepos = (git.kind === "repository" && git.remote) || completedRepos.length > 0;
    const repositories = needRepos
      ? await this.project(this.repoCache, org, project, this.deps.repositories)
      : ({ status: "unknown" } as const);
    let current: BranchFacts["current"];
    let worktrees: BranchFacts["worktrees"];
    if (git.kind === "unknown") {
      current = { status: "unknown" };
      worktrees = { status: "unknown" };
    } else if (
      git.kind === "none" ||
      !git.remote ||
      !sameText(git.remote.org, org) ||
      !sameText(git.remote.project, project)
    ) {
      current = known(null, asOf);
      worktrees = known([], asOf);
    } else if (repositories.status !== "known") {
      current = repositories.status === "failed" ? repositories : { status: "unknown" };
      worktrees = current.status === "failed" ? current : { status: "unknown" };
    } else {
      const remote = git.remote;
      const repo = repositories.value.find((r) => sameText(r.name, remote.repo));
      current = known(repo && git.branch ? { repoId: repo.id, branch: git.branch } : null, asOf);
      worktrees = known(
        repo ? git.worktrees.map((w) => ({ repoId: repo.id, branch: w.branch, path: w.path })) : [],
        asOf,
      );
    }

    // 3. Branches that can go (story 4, detection).
    let deletable: BranchFacts["deletable"];
    if (input.mine.status !== "known") deletable = input.mine;
    else {
      const policies =
        completedRepos.length > 0
          ? await this.project(this.policyCache, org, project, this.deps.policies)
          : known<PolicyConfiguration[]>([], asOf);
      const protectedRefs: Known<Map<string, Set<string>>> =
        policies.status === "known"
          ? known(protectedRefsOf(policies.value), policies.asOf)
          : policies;
      deletable = deletableBranches({ mine: input.mine, refs, repositories, protectedRefs });
    }

    return this.set({ exists, current, worktrees, deletable });
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private async refsOf(org: string, repoId: string): Promise<Known<RepoRefs>> {
    const hit = this.refsCache.get(repoId);
    if (hit && this.now() - hit.at < REFS_TTL_MS) return hit.value;
    try {
      const answer = await withFeature(FEATURE, () => this.deps.refs(org, repoId));
      const names = new Set(
        answer.refs.map((r) => headsName(r.name)).filter((n) => n !== undefined),
      );
      const value = known<RepoRefs>(
        { names, complete: answer.complete },
        new Date(this.now()).toISOString(),
      );
      this.refsCache.set(repoId, { at: this.now(), value });
      return value;
    } catch (e) {
      const value: Known<RepoRefs> = { status: "failed", reason: failReason(e) };
      if (lasting(e)) this.refsCache.set(repoId, { at: this.now(), value });
      return value;
    }
  }

  private async project<T>(
    cache: HeldMap<Entry<T>>,
    org: string,
    project: string,
    read: (org: string, project: string) => Promise<T>,
  ): Promise<Known<T>> {
    const key = `${org}/${project}`.toLowerCase();
    const hit = cache.get(key);
    if (hit && this.now() - hit.at < PROJECT_TTL_MS) return hit.value;
    try {
      const value = known(
        await withFeature(FEATURE, () => read(org, project)),
        new Date(this.now()).toISOString(),
      );
      cache.set(key, { at: this.now(), value });
      return value;
    } catch (e) {
      return { status: "failed", reason: failReason(e) };
    }
  }

  private set(next: BranchFacts): BranchFacts {
    if (JSON.stringify(next) !== JSON.stringify(this.current)) {
      this.current = next;
      this.changed.fire(next);
    }
    return this.current;
  }

  dispose(): void {
    this.changed.dispose();
  }
}

/** The refs each enabled branch policy is scoped to, per repository id in lower case (API-PR-8). */
export function protectedRefsOf(
  policies: readonly PolicyConfiguration[],
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const p of policies) {
    if (!p.isEnabled) continue;
    for (const s of p.settings.scope ?? []) {
      if (!s.repositoryId || !s.refName) continue;
      const key = s.repositoryId.toLowerCase();
      const set = out.get(key) ?? new Set<string>();
      set.add(s.refName);
      out.set(key, set);
    }
  }
  return out;
}
