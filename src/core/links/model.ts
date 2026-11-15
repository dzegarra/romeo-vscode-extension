// The links of a work item (005).

export interface WorkItemLinks {
  parent?: number;
  children: number[];
  /** Items this one waits for (Dependency-Reverse). */
  predecessors: number[];
  successors: number[];
  related: number[];
  /** This item is a duplicate of the target (Duplicate-Reverse). */
  duplicateOf?: number;
  /** Targets that are duplicates of this item (Duplicate-Forward). */
  duplicates: number[];
  development: DevelopmentReference[];
}

export type DevelopmentReference =
  | { kind: "branch"; projectId: string; repositoryId: string; branch: string }
  | { kind: "commit"; projectId: string; repositoryId: string; commitId: string }
  | { kind: "pullRequest"; projectId: string; repositoryId: string; pullRequestId: number }
  | { kind: "build"; buildId: string }
  | { kind: "other"; url: string; name?: string };

export interface Relation {
  rel: string;
  url: string;
  attributes?: { name?: unknown };
}
