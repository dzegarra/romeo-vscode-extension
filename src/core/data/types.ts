import type { Relation } from "../links/model";

// Rows of the shared data layer (036, plan "Data"). Pure shapes: no vscode, no azdo.

export interface WorkItemRow {
  key: string; // `${org}:${id}`
  id: number;
  project: string;
  rev: number;
  fields: Record<string, unknown>;
  fieldsRead: Record<string, number>; // field ref → epoch ms read
  relations?: Relation[];
  relationsAt?: number;
}

export interface LinkRow {
  key: string; // `${org}:${source}:${type}:${target}`
  source: number;
  target: number;
  type: string;
}

export interface QueryRow {
  key: string;
  /** The project the query ran in: the change feed re-runs it when that project changes (036/FR-009). */
  project: string;
  ids: number[];
  asOf: string;
}

/**
 * A held read of pull requests, policies, threads, builds and runs (036/FR-001, FR-012). `key`
 * names the row (`${org}:${kind}:...`); `value` is what the store read; `fp` (the policy key of
 * 019b) and `readAt` (epoch ms) are 019b's keys and ages, kept as row metadata so the freshness
 * rules read them as before.
 */
export interface HeldRow<T = unknown> {
  key: string;
  value: T;
  fp?: string;
  readAt?: number;
}

/** The project's active list, my completed list, the PRs reviewed, a closed PR. */
export type PullRequestRow = HeldRow;
/** The policy evaluations of a PR, the policy configurations of a project. */
export type PolicyRow = HeldRow;
/** The comment threads of a PR. */
export type ThreadRow = HeldRow;
/** The snapshot of a watched branch and the merges of its builds. */
export type BuildRow = HeldRow;
/** The runs of the PRs, and what a finished run gave (tests, coverage, failure). */
export type RunRow = HeldRow;
/** The repositories of a project and the refs of a repository. */
export type RepoRow = HeldRow;
