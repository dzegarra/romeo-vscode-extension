import { describe, expect, it } from "vitest";
import { AzdoError } from "../azdo/errors";
import type { GitRepository } from "../core/answers";
import { known, valueOf } from "../core/sidebar/inputs";
import {
  factOf,
  R1,
  recordedPrs,
  recordedRefs,
  repositoryOf,
} from "../../test/support/pullRequestFixtures";
import type { GitWindowState } from "../vscode/gitState";
import { BranchStore, type BranchStoreDeps, type BranchStoreInput } from "./branchStore";

const CONN = { org: "example-org", project: "My Agile Project" };
const AGILE = repositoryOf("agile");
const T = "2026-11-15T19:30:00Z";

function setup(over: Partial<BranchStoreDeps> = {}) {
  let clock = 1_000_000;
  const calls = { refs: [] as string[], repositories: 0, policies: 0 };
  const deps: BranchStoreDeps = {
    refs: async (_org, repoId) => {
      calls.refs.push(repoId);
      return { refs: recordedRefs("agile"), complete: true };
    },
    repositories: async () => {
      calls.repositories++;
      return [
        AGILE,
        { id: "other-repo", name: "other", defaultBranch: "refs/heads/main" } as GitRepository,
      ];
    },
    policies: async () => {
      calls.policies++;
      return [
        {
          id: 1,
          isEnabled: true,
          type: { id: "x" },
          settings: {
            scope: [{ repositoryId: AGILE.id, refName: "refs/heads/main", matchKind: "exact" }],
          },
        },
      ];
    },
    now: () => clock,
    ...over,
  };
  const store = new BranchStore(deps);
  return { store, calls, tick: (ms: number) => (clock += ms) };
}

const linked = (...branches: string[]) => [
  { branchRefs: branches.map((branch) => ({ repoId: AGILE.id, branch })) },
];
const input = (over: Partial<BranchStoreInput> = {}): BranchStoreInput => ({
  connection: CONN,
  cards: [],
  mine: { status: "unknown" },
  git: { kind: "unknown" },
  ...over,
});

describe("BranchStore (007 T005)", () => {
  it("starts unknown, and makes no request with nothing to look at", async () => {
    const { store, calls } = setup();
    expect(store.facts.exists.status).toBe("unknown");
    const f = await store.update(input());
    expect(calls).toEqual({ refs: [], repositories: 0, policies: 0 });
    expect(f.exists).toMatchObject({ status: "known", value: {} });
    expect(f.current.status).toBe("unknown");
    expect(f.deletable.status).toBe("unknown");
  });

  it("not connected: everything unknown, no request", async () => {
    const { store, calls } = setup();
    const f = await store.update(input({ connection: undefined, cards: linked("main") }));
    expect(f.exists.status).toBe("unknown");
    expect(calls.refs).toEqual([]);
  });
});

describe("BranchStore: existence (007 US1, T008)", () => {
  it("reads a repository's refs once per 10 minutes (SC-002)", async () => {
    const { store, calls, tick } = setup();
    const f = await store.update(input({ cards: linked("feature/16-store-cards", "gone") }));
    expect(valueOf(f.exists)).toEqual({
      [`${AGILE.id.toLowerCase()}/feature/16-store-cards`]: true,
      [`${AGILE.id.toLowerCase()}/gone`]: false,
    });
    await store.update(input({ cards: linked("feature/16-store-cards") }));
    tick(9 * 60_000);
    await store.update(input({ cards: linked("feature/16-store-cards") }));
    expect(calls.refs).toHaveLength(1);
    tick(2 * 60_000);
    await store.update(input({ cards: linked("feature/16-store-cards") }));
    expect(calls.refs).toHaveLength(2);
  });

  it("knows the source branches of the PRs held with the same refs request per repository", async () => {
    const { store, calls } = setup();
    const f = await store.update(
      input({
        cards: linked("feature/16-store-cards"),
        prBranches: [
          { repoId: AGILE.id, branch: "feature/16-store-cards" },
          { repoId: AGILE.id, branch: "gone" },
        ],
      }),
    );
    expect(valueOf(f.exists)).toEqual({
      [`${AGILE.id.toLowerCase()}/feature/16-store-cards`]: true,
      [`${AGILE.id.toLowerCase()}/gone`]: false,
    });
    expect(calls.refs).toHaveLength(1);
  });

  it("a PR's source branch alone asks for its repository's refs once", async () => {
    const { store, calls } = setup();
    const f = await store.update(
      input({ prBranches: [{ repoId: AGILE.id, branch: "feature/16-store-cards" }] }),
    );
    expect(valueOf(f.exists)).toEqual({
      [`${AGILE.id.toLowerCase()}/feature/16-store-cards`]: true,
    });
    expect(calls.refs).toHaveLength(1);
  });

  it("a refused repository is failed for 10 minutes and its branches say nothing; another stays known", async () => {
    const { store, calls, tick } = setup({
      refs: async (_org, repoId) => {
        calls.refs.push(repoId);
        if (repoId === "forbidden") throw new AzdoError("http", "no", 403);
        return { refs: recordedRefs("agile"), complete: true };
      },
    });
    const cards = [
      ...linked("feature/16-store-cards"),
      { branchRefs: [{ repoId: "forbidden", branch: "x" }] },
    ];
    const f = await store.update(input({ cards }));
    expect(Object.keys(valueOf(f.exists)!)).toEqual([
      `${AGILE.id.toLowerCase()}/feature/16-store-cards`,
    ]);
    tick(60_000);
    await store.update(input({ cards }));
    expect(calls.refs.filter((r) => r === "forbidden")).toHaveLength(1);
  });

  it("every repository failing: exists is failed", async () => {
    const { store } = setup({
      refs: async () => {
        throw new AzdoError("offline", "down");
      },
    });
    const f = await store.update(input({ cards: linked("x") }));
    expect(f.exists).toEqual({ status: "failed", reason: "network" });
  });

  it("clear() forgets the caches (Refresh)", async () => {
    const { store, calls } = setup();
    await store.update(input({ cards: linked("x") }));
    store.clear();
    await store.update(input({ cards: linked("x") }));
    expect(calls.refs).toHaveLength(2);
  });

  it("forgetRepository() makes the next update read that repository again (after a write, T027)", async () => {
    const { store, calls } = setup();
    await store.update(input({ cards: linked("x") }));
    store.forgetRepository(AGILE.id.toUpperCase());
    await store.update(input({ cards: linked("x") }));
    expect(calls.refs).toHaveLength(2);
  });
});

describe("forgetFailedRefs (019 FR-011)", () => {
  const forbidden = () => {
    const h = setup({
      refs: async (_org, repoId) => {
        h.calls.refs.push(repoId);
        if (repoId === "forbidden") throw new AzdoError("http", "no", 403);
        return { refs: recordedRefs("agile"), complete: true };
      },
    });
    return h;
  };
  const cards = [
    ...linked("feature/16-store-cards"),
    { branchRefs: [{ repoId: "forbidden", branch: "x" }] },
  ];

  it("a cycle right after a 403 makes no refs request; only the forgotten failure is asked again", async () => {
    const { store, calls } = forbidden();
    await store.update(input({ cards }));
    expect(calls.refs).toHaveLength(2);
    // What a cycle or a git change does: the cache answers both, 0 requests.
    await store.update(input({ cards }));
    expect(calls.refs).toHaveLength(2);
    store.forgetFailedRefs();
    await store.update(input({ cards }));
    // Only the refused repository: the good one stays cached.
    expect(calls.refs.slice(2)).toEqual(["forbidden"]);
  });
});

const repoState = (
  over: Partial<Extract<GitWindowState, { kind: "repository" }>> = {},
): GitWindowState => ({
  kind: "repository",
  remote: { org: "example-org", project: "My Agile Project", repo: "playground" },
  branch: "sidebar/12-ci-pass",
  root: "/src/playground",
  worktrees: [{ branch: "sidebar/12-ci-fail", path: "/src/wt" }],
  ...over,
});

describe("BranchStore: this window and the worktrees (007 US3, T013)", () => {
  it("the window's branch and the other worktrees, with the repository id", async () => {
    const { store, calls } = setup();
    const f = await store.update(input({ git: repoState() }));
    expect(f.current).toMatchObject({
      status: "known",
      value: { repoId: AGILE.id, branch: "sidebar/12-ci-pass" },
    });
    expect(valueOf(f.worktrees)).toEqual([
      { repoId: AGILE.id, branch: "sidebar/12-ci-fail", path: "/src/wt" },
    ]);
    await store.update(input({ git: repoState() }));
    expect(calls.repositories).toBe(1); // cached an hour
  });

  it("no repository, detached HEAD, another project's or another host's repository: null and []", async () => {
    const { store } = setup();
    for (const git of [
      { kind: "none" } as const,
      repoState({ branch: undefined, worktrees: [] }),
      repoState({ remote: { org: "example-org", project: "Elsewhere", repo: "x" } }),
      repoState({ remote: undefined }),
    ]) {
      const f = await store.update(input({ git }));
      expect([f.current, f.worktrees].map((k) => k.status)).toEqual(["known", "known"]);
      expect(valueOf(f.current)).toBeNull();
    }
  });

  it("git not ready yet: unknown", async () => {
    const { store } = setup();
    const f = await store.update(input({ git: { kind: "unknown" } }));
    expect(f.current.status).toBe("unknown");
    expect(f.worktrees.status).toBe("unknown");
  });

  it("a repository name the project does not have: null, never a guess", async () => {
    const { store } = setup();
    const f = await store.update(
      input({
        git: repoState({
          remote: { org: "example-org", project: "My Agile Project", repo: "nope" },
        }),
      }),
    );
    expect(valueOf(f.current)).toBeNull();
  });
});

describe("BranchStore: branches that can go (007 US4, T016)", () => {
  it("Agile: the merged branch that was kept, from my recorded pull requests", async () => {
    const { store, calls } = setup();
    const mine = known(
      recordedPrs("agile").map((p) => factOf(p)),
      T,
    );
    const f = await store.update(input({ mine }));
    expect(valueOf(f.deletable)?.map((b) => b.branch)).toEqual([`sidebar/${R1.agile}-merged-kept`]);
    expect(calls.policies).toBe(1);
  });

  it("no PR facts yet (008): unknown, and no policy read", async () => {
    const { store, calls } = setup();
    const f = await store.update(input());
    expect(f.deletable.status).toBe("unknown");
    expect(calls.policies).toBe(0);
  });
});
