import { createCollection, type Collection } from "@tanstack/db";
import { mergeAnswer, type Answer } from "../../core/data/merge";
import type {
  BuildRow,
  HeldRow,
  LinkRow,
  PolicyRow,
  PullRequestRow,
  QueryRow,
  RepoRow,
  RunRow,
  ThreadRow,
  WorkItemRow,
} from "../../core/data/types";

// The three collections of one organization (036/FR-001, FR-004). Rows are written only through
// a custom sync (begin/write/commit), so `merge.ts` decides each row before it lands.

type Op<T> = { type: "insert" | "update" | "delete"; value: T };
interface SyncApi<T> {
  begin: () => void;
  write: (m: Op<T>) => void;
  commit: () => void;
}

interface Synced<T extends { key: string }> {
  collection: Collection<T, string>;
  /** One transaction: inserts or updates by key, and deletes (FR-005). */
  apply(upserts: readonly T[], deleteKeys?: readonly string[]): void;
}

let seq = 0;

function synced<T extends { key: string }>(name: string): Synced<T> {
  let api: SyncApi<T> | undefined;
  const collection = createCollection<T, string>({
    id: `${name}-${++seq}`,
    getKey: (r) => r.key,
    startSync: true,
    // No GC: rows are read with get(), not subscriptions, so TanStack's default (5 minutes with
    // no subscriber) would empty the collection and leave writes on a dead sync. The layer's own
    // sweep (FR-006) and clear() decide what goes.
    gcTime: 0,
    sync: {
      sync: (p) => {
        api = p as unknown as SyncApi<T>;
        p.markReady();
      },
    },
  });
  return {
    collection,
    apply(upserts, deleteKeys = []) {
      const deletes = deleteKeys.filter((k) => collection.has(k));
      if (upserts.length === 0 && deletes.length === 0) return;
      api!.begin();
      for (const value of upserts) {
        api!.write({ type: collection.has(value.key) ? "update" : "insert", value });
      }
      for (const k of deletes) api!.write({ type: "delete", value: collection.get(k)! });
      api!.commit();
    },
  };
}

export const workItemKey = (org: string, id: number) => `${org}:${id}`;

export interface Collections {
  workItems: Collection<WorkItemRow, string>;
  links: Collection<LinkRow, string>;
  queries: Collection<QueryRow, string>;
  /** Merges answers by the rev rule; only rows that changed are written (FR-002, FR-004). Returns the ids written. */
  applyAnswers(items: readonly { answer: Answer; project: string }[]): number[];
  /** Rows loaded from the saved copy (036/FR-014): kept as they are (rev, reads, relations) unless a row at least as new is held. */
  restoreRows(rows: readonly WorkItemRow[]): void;
  /** Deletes work items (an id a read left out, FR-005). */
  removeWorkItems(ids: readonly number[]): void;
  applyLinks(add: readonly LinkRow[], removeKeys?: readonly string[]): void;
  /** Deletes every link whose source is one of these items. */
  removeLinksOf(sources: readonly number[]): void;
  applyQueries(add: readonly QueryRow[], removeKeys?: readonly string[]): void;
  pullRequests: Collection<PullRequestRow, string>;
  policies: Collection<PolicyRow, string>;
  threads: Collection<ThreadRow, string>;
  builds: Collection<BuildRow, string>;
  runs: Collection<RunRow, string>;
  repos: Collection<RepoRow, string>;
  /** Adds or replaces rows and deletes keys, one transaction each (036/FR-012). */
  applyPullRequests(add: readonly PullRequestRow[], removeKeys?: readonly string[]): void;
  applyPolicies(add: readonly PolicyRow[], removeKeys?: readonly string[]): void;
  applyThreads(add: readonly ThreadRow[], removeKeys?: readonly string[]): void;
  applyBuilds(add: readonly BuildRow[], removeKeys?: readonly string[]): void;
  applyRuns(add: readonly RunRow[], removeKeys?: readonly string[]): void;
  applyRepos(add: readonly RepoRow[], removeKeys?: readonly string[]): void;
  removePullRequests(keys: readonly string[]): void;
  removePolicies(keys: readonly string[]): void;
  removeThreads(keys: readonly string[]): void;
  removeBuilds(keys: readonly string[]): void;
  removeRuns(keys: readonly string[]): void;
  removeRepos(keys: readonly string[]): void;
  /** Empties every collection (FR-017). */
  clear(): void;
}

/** The held-row collections by name. */
export type HeldKind = "pullRequests" | "policies" | "threads" | "builds" | "runs" | "repos";

export function createCollections(org: string): Collections {
  const wi = synced<WorkItemRow>("workItems");
  const ln = synced<LinkRow>("links");
  const qr = synced<QueryRow>("queries");
  const pr = synced<HeldRow>("pullRequests");
  const po = synced<HeldRow>("policies");
  const th = synced<HeldRow>("threads");
  const bu = synced<HeldRow>("builds");
  const ru = synced<HeldRow>("runs");
  const re = synced<HeldRow>("repos");
  const keysOf = (c: { keys(): Iterable<string> }) => [...c.keys()];
  return {
    workItems: wi.collection,
    links: ln.collection,
    queries: qr.collection,
    applyAnswers(items) {
      const rows = new Map<string, WorkItemRow>();
      for (const { answer, project } of items) {
        const key = workItemKey(org, answer.id);
        const held = rows.get(key) ?? wi.collection.get(key);
        const { row, changed } = mergeAnswer(held, answer, { key, project });
        if (changed) rows.set(key, row);
      }
      wi.apply([...rows.values()]);
      return [...rows.values()].map((r) => r.id);
    },
    restoreRows(rows) {
      wi.apply(rows.filter((r) => (wi.collection.get(r.key)?.rev ?? -1) < r.rev));
    },
    removeWorkItems(ids) {
      wi.apply(
        [],
        ids.map((id) => workItemKey(org, id)),
      );
    },
    applyLinks: (add, removeKeys) => ln.apply(add, removeKeys),
    removeLinksOf(sources) {
      const gone = new Set(sources);
      ln.apply(
        [],
        [...ln.collection.values()].filter((l) => gone.has(l.source)).map((l) => l.key),
      );
    },
    applyQueries: (add, removeKeys) => qr.apply(add, removeKeys),
    pullRequests: pr.collection,
    policies: po.collection,
    threads: th.collection,
    builds: bu.collection,
    runs: ru.collection,
    repos: re.collection,
    applyPullRequests: (add, removeKeys) => pr.apply(add, removeKeys),
    applyPolicies: (add, removeKeys) => po.apply(add, removeKeys),
    applyThreads: (add, removeKeys) => th.apply(add, removeKeys),
    applyBuilds: (add, removeKeys) => bu.apply(add, removeKeys),
    applyRuns: (add, removeKeys) => ru.apply(add, removeKeys),
    applyRepos: (add, removeKeys) => re.apply(add, removeKeys),
    removePullRequests: (keys) => pr.apply([], keys),
    removePolicies: (keys) => po.apply([], keys),
    removeThreads: (keys) => th.apply([], keys),
    removeBuilds: (keys) => bu.apply([], keys),
    removeRuns: (keys) => ru.apply([], keys),
    removeRepos: (keys) => re.apply([], keys),
    clear() {
      wi.apply([], keysOf(wi.collection));
      ln.apply([], keysOf(ln.collection));
      qr.apply([], keysOf(qr.collection));
      for (const h of [pr, po, th, bu, ru, re]) h.apply([], keysOf(h.collection));
    },
  };
}
