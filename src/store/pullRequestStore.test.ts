import { describe, expect, it, vi } from "vitest";
import { AzdoError } from "../azdo/errors";
import type {
  PolicyEvaluation,
  PullRequestAnswer,
  PullRequestIteration,
  PullRequestThread,
} from "../core/answers";
import type { TimelineRecord } from "../core/pullRequests/ciLog";
import type { WorkItemCard } from "../core/myWork/model";
import { valueOf, type PullRequestFacts } from "../core/sidebar/inputs";
import { loadFixture } from "../../test/fixtures";
import { ME } from "../../test/support/myWorkFixtures";
import {
  prByBranch,
  recordedAnswers,
  recordedEvaluations,
  recordedThreads,
} from "../../test/support/pullRequestFixtures";
import type { PullRequestCriteria } from "../azdo/endpoints/pullRequests";
import { prKey } from "../core/pullRequests/facts";
import type { LinkedKind } from "../core/rules/prWarnings";
import type { PullRequestRules } from "../core/rules/settings";
import { DataLayer } from "./data/dataLayer";
import { PullRequestStore, THREADS_TTL_MS, type PullRequestStoreDeps } from "./pullRequestStore";

const CONN = { org: "example-org", project: "My Scrum project", projectId: "p" };
const all = recordedAnswers("scrum");
const active = all.filter((p) => p.status === "active");
const completed = all.filter((p) => p.status === "completed");

function setup(over: Partial<PullRequestStoreDeps> = {}, settle = false) {
  let clock = Date.parse("2026-11-15T20:00:00Z");
  const calls = {
    active: 0,
    completed: 0,
    byId: [] as number[],
    evaluations: [] as number[],
    threads: [] as number[],
    iterations: [] as number[],
    reviewed: 0,
  };
  let list = active;
  const deps: PullRequestStoreDeps = {
    list: async (_org, _project, c: PullRequestCriteria) => {
      if (c.status === "active") {
        calls.active++;
        return list;
      }
      if (c.reviewerId) {
        calls.reviewed++;
        return [];
      }
      calls.completed++;
      return completed.filter((p) => p.createdBy.id === c.creatorId);
    },
    byId: async (_org, id) => {
      calls.byId.push(id);
      const pr = all.find((p) => p.pullRequestId === id);
      if (!pr) throw new AzdoError("http", "not found", 404);
      return pr;
    },
    evaluations: async (_o, _p, _pid, id) => {
      calls.evaluations.push(id);
      const read = recordedEvaluations("scrum", id);
      // settle: a running evaluation is read again after 60 s by design, so tests of keys settle them.
      return settle
        ? read.map((e) =>
            e.status === "running" || e.status === "queued" ? { ...e, status: "approved" } : e,
          )
        : read;
    },
    threads: async (_o, _r, id) => {
      calls.threads.push(id);
      return recordedThreads("scrum", id);
    },
    iterations: async (_o, _r, id) => {
      calls.iterations.push(id);
      return [];
    },
    now: () => clock,
    ...over,
  };
  const store = new PullRequestStore(deps);
  return {
    store,
    calls,
    tick: (ms: number) => (clock += ms),
    setList: (l: PullRequestAnswer[]) => (list = l),
  };
}

const card = (
  id: number,
  ...prs: PullRequestAnswer[]
): Pick<WorkItemCard, "id" | "pullRequestRefs"> => ({
  id,
  pullRequestRefs: prs.map((p) => ({ repoId: p.repository.id, id: p.pullRequestId })),
});
const input = (cards: Pick<WorkItemCard, "id" | "pullRequestRefs">[] = []) => ({
  connection: CONN,
  meId: ME,
  cards,
});
const mineActive = active.filter((p) => p.createdBy.id === ME);

describe("the thread TTL (018 FR-009)", () => {
  const tabInput = (prsTabVisible: boolean) => ({ ...input(), prsTabVisible });
  const open = (n: number): PullRequestThread[] =>
    Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      status: "active",
      comments: [{ commentType: "text" }],
    }));

  it("inside the TTL no thread is read again, even with the tab visible", async () => {
    const { store, calls, tick } = setup({ evaluations: async () => [] });
    await store.refresh(tabInput(true));
    const before = calls.threads.length;
    tick(THREADS_TTL_MS - 1000);
    await store.refresh(tabInput(true));
    expect(calls.threads.length).toBe(before);
  });

  it("after the TTL with the tab visible: one thread request per shown PR, no evaluation", async () => {
    const { store, calls, tick } = setup({ evaluations: async () => [] });
    await store.refresh(tabInput(true));
    const evaluations = calls.evaluations.length;
    calls.threads.length = 0;
    tick(THREADS_TTL_MS);
    await store.refresh(tabInput(true));
    expect(calls.threads.sort((a, b) => a - b)).toEqual(
      mineActive.map((p) => p.pullRequestId).sort((a, b) => a - b),
    );
    expect(calls.evaluations.length).toBe(evaluations);
    // The next refresh is inside a new TTL.
    calls.threads.length = 0;
    tick(60_000);
    await store.refresh(tabInput(true));
    expect(calls.threads).toEqual([]);
  });

  it("after the TTL with the tab hidden nothing is read; the tab shown reads at once", async () => {
    const { store, calls, tick } = setup({ evaluations: async () => [] });
    await store.refresh(tabInput(false));
    calls.threads.length = 0;
    tick(3 * THREADS_TTL_MS);
    await store.refresh(tabInput(false));
    await store.refresh(input());
    expect(calls.threads).toEqual([]);
    await store.refresh(tabInput(true));
    expect(calls.threads).toHaveLength(mineActive.length);
  });

  it("a new unresolved count shows in the facts after the re-read", async () => {
    let n = 1;
    const { store, tick } = setup({ evaluations: async () => [], threads: async () => open(n) });
    const first = await store.refresh(tabInput(true));
    expect(valueOf(first.mine)!.find((p) => p.status === "active")!.unresolvedComments).toBe(1);
    n = 3;
    tick(THREADS_TTL_MS);
    const next = await store.refresh(tabInput(true));
    expect(valueOf(next.mine)!.find((p) => p.status === "active")!.unresolvedComments).toBe(3);
  });
});

describe("the PRs tab shown (018 FR-009)", () => {
  const tabInput = { ...input(), prsTabVisible: false };
  const open = (n: number): PullRequestThread[] =>
    Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      status: "active",
      comments: [{ commentType: "text" }],
    }));
  const total = (c: ReturnType<typeof setup>["calls"]) =>
    c.active +
    c.completed +
    c.reviewed +
    c.byId.length +
    c.evaluations.length +
    c.threads.length +
    c.iterations.length;

  it("with every thread fresh no request of any kind is made", async () => {
    const { store, calls, tick } = setup({ evaluations: async () => [] });
    await store.refresh(tabInput);
    const before = total(calls);
    tick(THREADS_TTL_MS - 1000);
    expect(await store.rereadStale()).toBe(false);
    expect(total(calls)).toBe(before);
  });

  it("never refreshed: nothing, false", async () => {
    const { store, calls } = setup();
    expect(await store.rereadStale()).toBe(false);
    expect(total(calls)).toBe(0);
  });

  it("after the TTL: one thread request per shown PR, nothing else, and the count updates", async () => {
    let n = 1;
    const { store, calls, tick } = setup({
      evaluations: async () => [],
      threads: async () => open(n),
    });
    const first = await store.refresh(tabInput);
    expect(valueOf(first.mine)!.find((p) => p.status === "active")!.unresolvedComments).toBe(1);
    const fired = vi.fn();
    store.onDidChange(fired);
    const before = { ...calls, threads: [...calls.threads] };
    n = 3;
    tick(THREADS_TTL_MS);
    expect(await store.rereadStale()).toBe(true);
    expect({ ...calls, threads: [] }).toEqual({ ...before, threads: [] });
    expect(fired).toHaveBeenCalledOnce();
    expect(valueOf(store.value.mine)!.find((p) => p.status === "active")!.unresolvedComments).toBe(
      3,
    );
  });
});

describe("PullRequestStore (008 T008)", () => {
  it("first refresh: the active list, my completed PRs, and the details of the PRs shown", async () => {
    const { store, calls } = setup();
    const f = await store.refresh(input());
    expect([calls.active, calls.completed]).toEqual([1, 1]);
    expect(calls.evaluations.sort((a, b) => a - b)).toEqual(
      mineActive.map((p) => p.pullRequestId).sort((a, b) => a - b),
    );
    const mine = valueOf(f.mine)!;
    expect(mine.filter((p) => p.status === "active")).toHaveLength(mineActive.length);
    expect(
      mine
        .filter((p) => p.status === "completed")
        .map((p) => p.id)
        .sort((a, b) => a - b),
    ).toEqual(completed.map((p) => p.pullRequestId).sort((a, b) => a - b));
    expect(mine.find((p) => p.sourceBranch === "sidebar/24-ci-fail")).toMatchObject({
      ci: "failed",
      statusId: "ci",
    });
  });

  it("an idle refresh costs one request (the active list)", async () => {
    const { store, calls, tick } = setup();
    await store.refresh(input());
    const before = calls.evaluations.length + calls.threads.length;
    tick(30_000);
    await store.refresh(input());
    expect(calls.active).toBe(2);
    expect(calls.completed).toBe(1);
    // Only PRs with an evaluation still running may be read again, and not within 60 s.
    expect(calls.evaluations.length + calls.threads.length).toBe(before);
  });

  it("a running evaluation is read again after 60 s, not before; drafts are not polled", async () => {
    const { store, calls, tick } = setup();
    await store.refresh(input());
    const slow = prByBranch("scrum", "24-ci-slow").pullRequestId;
    const draft = prByBranch("scrum", "24-draft").pullRequestId;
    tick(61_000);
    await store.refresh(input());
    expect(calls.evaluations.filter((id) => id === slow)).toHaveLength(2);
    expect(calls.evaluations.filter((id) => id === draft)).toHaveLength(1);
  });

  it("a changed PR (a vote) re-reads its details only", async () => {
    const { store, calls, setList } = setup();
    await store.refresh(input());
    const pass = prByBranch("scrum", "24-ci-pass");
    setList(
      active.map((p) =>
        p.pullRequestId === pass.pullRequestId
          ? { ...p, reviewers: [{ id: "u2", displayName: "User 2", vote: 10 }] }
          : p,
      ),
    );
    const before = calls.evaluations.length;
    await store.refresh(input());
    expect(calls.evaluations.slice(before)).toEqual([pass.pullRequestId]);
  });

  it("my completed PRs again after 10 minutes, not before", async () => {
    const { store, calls, tick } = setup();
    await store.refresh(input());
    tick(9 * 60_000);
    await store.refresh(input());
    expect(calls.completed).toBe(1);
    tick(2 * 60_000);
    await store.refresh(input());
    expect(calls.completed).toBe(2);
  });

  it("invalidate (after a write of the user): the closed PRs are read at the next cycle", async () => {
    const { store, calls, tick } = setup();
    await store.refresh(input());
    tick(60_000);
    store.invalidate();
    await store.refresh(input());
    expect(calls.completed).toBe(2);
  });

  it("linked PRs: someone else's active PR from the list, with its details; a closed one read by id once", async () => {
    const { store, calls, tick } = setup();
    const review = prByBranch("scrum", "24-review-required");
    const merged = prByBranch("scrum", "24-merged-kept");
    const f = await store.refresh(input([card(24, review, merged)]));
    const linked = valueOf(f.linked)!;
    expect(linked[`${review.repository.id}/${review.pullRequestId}`]).toMatchObject({
      mine: false,
      workItemIds: [24],
    });
    expect(linked[`${merged.repository.id}/${merged.pullRequestId}`]).toMatchObject({
      status: "completed",
    });
    expect(calls.evaluations).toContain(review.pullRequestId);
    tick(60 * 60_000);
    await store.refresh(input([card(24, review, merged)]));
    expect(calls.byId).toEqual([merged.pullRequestId]);
  });

  it("an abandoned linked PR is read again after 10 minutes (it can come back)", async () => {
    const pr = {
      ...prByBranch("scrum", "24-merged-kept"),
      status: "abandoned" as const,
      pullRequestId: 900,
    };
    const { store, calls, tick } = setup({
      byId: async (_o, id) => {
        calls.byId.push(id);
        return pr;
      },
    });
    await store.refresh(input([card(24, pr)]));
    tick(5 * 60_000);
    await store.refresh(input([card(24, pr)]));
    expect(calls.byId).toHaveLength(1);
    tick(6 * 60_000);
    await store.refresh(input([card(24, pr)]));
    expect(calls.byId).toHaveLength(2);
  });

  it("a failed active list: mine failed, linked kept from the last read", async () => {
    const review = prByBranch("scrum", "24-review-required");
    let fail = false;
    const { store } = setup({
      list: async (_o, _p, c) => {
        if (fail) throw new AzdoError("offline", "down");
        return c.status === "active" ? active : completed;
      },
    });
    await store.refresh(input([card(24, review)]));
    fail = true;
    const f = await store.refresh(input([card(24, review)]));
    expect(f.mine).toEqual({ status: "failed", reason: "network" });
    expect(Object.keys(valueOf(f.linked)!)).toEqual([
      `${review.repository.id}/${review.pullRequestId}`,
    ]);
  });

  it("009: the active list is shared, and watched PRs keep their details fresh", async () => {
    const { store, calls } = setup();
    const review = prByBranch("scrum", "24-review-optional");
    store.watch((pr) => pr.pullRequestId === review.pullRequestId);
    await store.refresh(input());
    expect(valueOf(store.active)?.prs.length).toBe(active.length);
    expect(calls.evaluations).toContain(review.pullRequestId);
    expect(store.factOf(`${review.repository.id}/${review.pullRequestId}`)?.statusId).toBe(
      "approvals",
    );
  });

  it("009 story 3: the PRs I reviewed that closed are read every 10 minutes, one request", async () => {
    const reviewedPr = loadFixture<PullRequestAnswer>(
      "agile/reviews/completed-by-reviewer/pullrequest.json",
    );
    let reviewedReads = 0;
    const { store, tick } = setup({
      list: async (_o, _p, c) => {
        if (c.reviewerId) {
          reviewedReads++;
          return [reviewedPr];
        }
        return c.status === "active" ? active : [];
      },
    });
    expect(store.reviewedClosed.status).toBe("unknown");
    await store.refresh(input());
    expect(valueOf(store.reviewedClosed)?.map((p) => p.pullRequestId)).toEqual([
      reviewedPr.pullRequestId,
    ]);
    tick(5 * 60_000);
    await store.refresh(input());
    expect(reviewedReads).toBe(1);
    tick(6 * 60_000);
    await store.refresh(input());
    expect(reviewedReads).toBe(2);
    store.invalidate();
    expect(store.reviewedClosed.status).toBe("unknown");
  });

  it("009 scenario 4: iterations are read only where my vote is -5, and again only when it changed", async () => {
    const REV = "agile/reviews/vote-then-push";
    const voted = loadFixture<PullRequestAnswer>(`${REV}/pullrequest.json`);
    const threads = loadFixture<{ value: PullRequestThread[] }>(`${REV}/threads.json`).value;
    const iterations = loadFixture<{ value: PullRequestIteration[] }>(
      `${REV}/iterations.json`,
    ).value;
    let pushed = voted;
    const { store, calls } = setup({
      list: async (_o, _p, c) => (c.status === "active" ? [...active, pushed] : []),
      evaluations: async () => [],
      threads: async () => threads,
      iterations: async (_o, _r, id) => {
        calls.iterations.push(id);
        return iterations;
      },
    });
    store.watch((pr) => pr.pullRequestId === voted.pullRequestId || pr.createdBy.id !== ME);
    const key = `${voted.repository.id}/${voted.pullRequestId}`;
    expect(store.reviewInputs(key)).toBeUndefined();
    await store.refresh(input());
    expect(calls.iterations).toEqual([voted.pullRequestId]);
    expect(store.reviewInputs(key)).toEqual({ threads, iterations });
    await store.refresh(input());
    expect(calls.iterations).toHaveLength(1);
    pushed = { ...voted, lastMergeSourceCommit: { commitId: "abc" } };
    await store.refresh(input());
    expect(calls.iterations).toHaveLength(2);
  });

  it("not connected: unknown, no request", async () => {
    const { store, calls } = setup();
    const f = await store.refresh({ connection: undefined, meId: ME, cards: [] });
    expect(f.mine.status).toBe("unknown");
    expect(calls.active).toBe(0);
  });
});

describe("the keyed parts (019b US1)", () => {
  const tabInput = (prsTabVisible: boolean) => ({ ...input(), prsTabVisible });
  const open = (n: number): PullRequestThread[] =>
    Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      status: "active",
      comments: [{ commentType: "text" }],
    }));
  const first = mineActive[0]!;

  it("a moved target commit reads one evaluation and no thread", async () => {
    const { store, calls, setList, tick } = setup({}, true);
    await store.refresh(input());
    calls.evaluations.length = 0;
    calls.threads.length = 0;
    tick(60_000);
    setList(
      active.map((p) =>
        p.pullRequestId === first.pullRequestId
          ? { ...p, lastMergeTargetCommit: { commitId: "moved-target" } }
          : p,
      ),
    );
    await store.refresh(input());
    expect(calls.evaluations).toEqual([first.pullRequestId]);
    expect(calls.threads).toEqual([]);
  });

  it("a push or a vote does not re-read the threads", async () => {
    const { store, calls, setList, tick } = setup({}, true);
    await store.refresh(input());
    calls.threads.length = 0;
    tick(60_000);
    setList(
      active.map((p) =>
        p.pullRequestId === first.pullRequestId
          ? { ...p, reviewers: [{ id: "u2", displayName: "User 2", vote: 10 }] }
          : p,
      ),
    );
    await store.refresh(input());
    expect(calls.threads).toEqual([]);
  });

  it("an unresolved count changed by a thread re-read reads the evaluations in the same cycle", async () => {
    let n = 1;
    const { store, calls, tick } = setup(
      {
        threads: async (_o, _r, id) => {
          calls.threads.push(id);
          return open(id === first.pullRequestId ? n : 1);
        },
      },
      true,
    );
    await store.refresh(tabInput(true));
    calls.evaluations.length = 0;
    n = 4;
    tick(THREADS_TTL_MS);
    await store.refresh(tabInput(true));
    // Every settled evaluation is past 10 minutes; the first PR is read once, not twice.
    expect(calls.evaluations.filter((id) => id === first.pullRequestId)).toHaveLength(1);
    expect(calls.evaluations.length).toBeLessThanOrEqual(mineActive.length);
  });

  it("nothing changed: nothing is read", async () => {
    const { store, calls, tick } = setup({}, true);
    await store.refresh(input());
    calls.evaluations.length = 0;
    calls.threads.length = 0;
    tick(1000);
    await store.refresh(input());
    expect([calls.evaluations, calls.threads]).toEqual([[], []]);
  });

  it("hidden: no age re-read; shown: only the parts past 10 minutes", async () => {
    const { store, calls, tick } = setup({}, true);
    await store.refresh(tabInput(false));
    calls.evaluations.length = 0;
    calls.threads.length = 0;
    tick(3 * THREADS_TTL_MS);
    await store.refresh(tabInput(false));
    expect([calls.evaluations, calls.threads]).toEqual([[], []]);
    await store.refresh(tabInput(true));
    expect(calls.evaluations).toHaveLength(mineActive.length);
    expect(calls.threads).toHaveLength(mineActive.length);
    tick(60_000);
    calls.evaluations.length = 0;
    calls.threads.length = 0;
    await store.refresh(tabInput(true));
    expect([calls.evaluations, calls.threads]).toEqual([[], []]);
  });

  it("a failed read keeps the part and is tried again at the next refresh", async () => {
    let fail = false;
    const { store, calls, tick } = setup({
      evaluations: async (_o, _p, _pid, id) => {
        calls.evaluations.push(id);
        if (fail) throw new AzdoError("http", "boom", 500);
        return recordedEvaluations("scrum", id).map((e) => ({ ...e, status: "approved" }));
      },
    });
    const f = await store.refresh(tabInput(true));
    const ci = valueOf(f.mine)!.map((p) => p.ci);
    fail = true;
    tick(THREADS_TTL_MS);
    const failed = await store.refresh(tabInput(true));
    expect(valueOf(failed.mine)!.map((p) => p.ci)).toEqual(ci);
    fail = false;
    calls.evaluations.length = 0;
    tick(1000);
    await store.refresh(tabInput(true));
    expect(calls.evaluations).toHaveLength(mineActive.length);
  });

  it("a PR that leaves the shown set loses its parts; it is read again when it returns", async () => {
    const { store, calls, setList } = setup({}, true);
    await store.refresh(input());
    setList(active.filter((p) => p.pullRequestId !== first.pullRequestId));
    await store.refresh(input());
    expect(store.reviewInputs(`${first.repository.id}/${first.pullRequestId}`)).toBeUndefined();
    calls.evaluations.length = 0;
    setList(active);
    await store.refresh(input());
    expect(calls.evaluations).toEqual([first.pullRequestId]);
  });

  it("another project clears every part", async () => {
    const { store, calls } = setup({}, true);
    await store.refresh(input());
    calls.evaluations.length = 0;
    await store.refresh({ ...input(), connection: { ...CONN, project: "Other project" } });
    expect(calls.evaluations).toHaveLength(mineActive.length);
  });

  it("FR-008: my completed PRs are read again when an active PR of mine left the list", async () => {
    const { store, calls, setList, tick } = setup({}, true);
    await store.refresh(input());
    expect(calls.completed).toBe(1);
    tick(1000);
    await store.refresh(input());
    expect(calls.completed).toBe(1);
    setList(active.filter((p) => p.pullRequestId !== first.pullRequestId));
    tick(1000);
    await store.refresh(input());
    expect(calls.completed).toBe(2);
    tick(1000);
    await store.refresh(input());
    expect(calls.completed).toBe(2);
  });
});

describe("policyRunsOf (019b US3)", () => {
  it("holds the evaluations read, none before, 0 requests", async () => {
    const { store, calls } = setup({}, true);
    const pr = mineActive[0]!;
    const key = prKey(pr.repository.id, pr.pullRequestId);
    expect(store.policyRunsOf(key)).toEqual([]);
    await store.refresh(input());
    const reads = calls.evaluations.length;
    store.policyRunsOf(key);
    expect(calls.evaluations.length).toBe(reads);
    expect(store.policyRunsOf("unknown/1")).toEqual([]);
  });
});

describe("held details and a failed active list (019 FR-011)", () => {
  const first = mineActive[0]!;
  const key = prKey(first.repository.id, first.pullRequestId);
  const twoOpen = [
    { id: 1, status: "active", comments: [{ commentType: "text" }] },
    { id: 2, status: "active", comments: [{ commentType: "text" }] },
  ] as PullRequestThread[];
  /** A store whose active list fails while `down` is set. */
  function flaky() {
    let down = false;
    let listed = active;
    const s = setup(
      {
        list: async (_o, _p, c: PullRequestCriteria) => {
          if (c.status === "active") {
            if (down) throw new AzdoError("http", "boom", 500);
            return listed;
          }
          return c.reviewerId ? [] : completed.filter((p) => p.createdBy.id === c.creatorId);
        },
        threads: async () => twoOpen,
      },
      true,
    );
    return {
      ...s,
      down: (v: boolean) => (down = v),
      setList: (l: PullRequestAnswer[]) => (listed = l),
    };
  }

  it("a failed list keeps the details but shows nothing of them; the next list reads none again", async () => {
    const { store, calls, down, tick } = flaky();
    await store.refresh(input());
    expect(store.policyRunsOf(key)).not.toEqual([]);
    expect(store.reviewInputs(key)).toBeUndefined(); // no iterations read: not a review
    const reads = { e: calls.evaluations.length, t: calls.threads.length };
    down(true);
    tick(1000);
    const f = await store.refresh(input());
    // Constitution II: the failure shows as missing, and the held details are not current.
    expect(f.mine).toEqual({ status: "failed", reason: "server" });
    expect(store.policyRunsOf(key)).toEqual([]);
    expect(store.factOfAnswer(first).unresolvedComments).toBe(0);
    down(false);
    tick(1000);
    const g = await store.refresh(input());
    expect(calls.evaluations.length).toBe(reads.e);
    expect(calls.threads.length).toBe(reads.t);
    expect(store.policyRunsOf(key)).not.toEqual([]);
    expect(valueOf(g.mine)!.find((p) => p.key === key)!.unresolvedComments).toBe(2);
  });

  it("reviewInputs is none while the list is failed", async () => {
    const { store, down, tick } = flaky();
    const voted = active.find((p) => p.reviewers?.some((r) => r.id === ME && r.vote === -5));
    if (!voted) return; // the fixture has none: the guard below is covered by policyRunsOf
    await store.refresh(input());
    const k = prKey(voted.repository.id, voted.pullRequestId);
    expect(store.reviewInputs(k)).toBeDefined();
    down(true);
    tick(1000);
    await store.refresh(input());
    expect(store.reviewInputs(k)).toBeUndefined();
  });

  it("a completed fact gets no old active details", async () => {
    const { store, down, tick } = flaky();
    await store.refresh(input());
    expect(store.factOfAnswer(first).unresolvedComments).toBe(2);
    expect(store.factOfAnswer({ ...first, status: "completed" }).unresolvedComments).toBe(0);
    down(true);
    tick(1000);
    await store.refresh(input());
    expect(store.factOfAnswer({ ...first, status: "completed" }).unresolvedComments).toBe(0);
  });

  it("a successful list that no longer holds the PR drops its details", async () => {
    const { store, calls, down, tick, setList } = flaky();
    await store.refresh(input());
    down(true);
    tick(1000);
    await store.refresh(input());
    down(false);
    setList(active.filter((p) => p.pullRequestId !== first.pullRequestId));
    tick(1000);
    await store.refresh(input());
    calls.evaluations.length = 0;
    setList(active);
    tick(1000);
    await store.refresh(input());
    expect(calls.evaluations).toEqual([first.pullRequestId]);
  });

  it("another user clears the held details, like another project", async () => {
    const { store, calls, down, tick } = flaky();
    // A PR linked to a card is shown for any user: only a clear makes its details be read again.
    const cards = [card(1, first)];
    await store.refresh(input(cards));
    down(true);
    tick(1000);
    await store.refresh(input(cards));
    down(false);
    calls.evaluations.length = 0;
    tick(1000);
    await store.refresh({ ...input(cards), meId: "someone-else" });
    expect(calls.evaluations).toContain(first.pullRequestId);
  });

  it("a details read that lands after the key changed is dropped", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    let reading: () => void = () => {};
    const started = new Promise<void>((r) => (reading = r));
    let hold = true;
    const { store, setList } = setup(
      {
        threads: async () => {
          if (hold) {
            reading();
            await gate;
          }
          return twoOpen;
        },
      },
      true,
    );
    const a = store.refresh(input());
    await started; // the first project's details are in flight
    hold = false;
    setList([]);
    await store.refresh({ ...input(), connection: { ...CONN, project: "Other project" } });
    release();
    await a;
    expect(store.policyRunsOf(key)).toEqual([]);
    expect(store.factOfAnswer(first).unresolvedComments).toBe(0);
  });

  it("a PR seen active again loses its closed entry", async () => {
    const review = prByBranch("scrum", "24-review-required");
    const done = { ...review, status: "completed" as const };
    let back = false;
    let byIdCalls = 0;
    const { store } = setup({
      list: async (_o, _p, c: PullRequestCriteria) =>
        c.status === "active"
          ? back
            ? [...active]
            : active.filter((p) => p.pullRequestId !== review.pullRequestId)
          : [],
      byId: async () => {
        byIdCalls++;
        return back ? review : done;
      },
    });
    await store.refresh(input([card(24, review)]));
    expect(store.answerOf(prKey(review.repository.id, review.pullRequestId))?.status).toBe(
      "completed",
    );
    back = true;
    await store.refresh(input([card(24, review)]));
    // Active in the list now: the list's answer wins, and the closed one is gone.
    expect(store.answerOf(prKey(review.repository.id, review.pullRequestId))?.status).toBe(
      "active",
    );
    back = false;
    // Gone from the list again, byId says completed: it is read again, so nothing stale was kept.
    await store.refresh(input([card(24, review)]));
    expect(byIdCalls).toBe(2);
  });
});

describe("the behind part and the completed threads (020 FR-012, SC-002)", () => {
  const stats = (extra: Record<string, number> = {}) =>
    new Map([
      ...mineActive.map((p, i) => [p.sourceRefName.replace("refs/heads/", ""), i + 1] as const),
      ...Object.entries(extra),
    ]);
  function rig(over: Partial<PullRequestStoreDeps> = {}) {
    const reads: { repo: string; target: string }[] = [];
    let answer: () => Map<string, number> = () => stats();
    const s = setup({
      evaluations: async () => [],
      branchStats: async (_o, repo, target) => {
        reads.push({ repo, target });
        return answer();
      },
      ...over,
    });
    return { ...s, reads, answerWith: (f: () => Map<string, number>) => (answer = f) };
  }
  const tab = (prsTabVisible: boolean) => ({ ...input(), prsTabVisible });

  it("one read per repository and target for all my active PRs, 0 when nothing changed", async () => {
    const { store, reads } = rig();
    await store.refresh(tab(false));
    expect(reads).toEqual([{ repo: mineActive[0]!.repository.id, target: "main" }]);
    await store.refresh(tab(false));
    await store.refresh(tab(true));
    expect(reads).toHaveLength(1);
  });

  it("the behind of a PR is the count of its source branch row", async () => {
    const { store } = rig();
    await store.refresh(tab(false));
    mineActive.forEach((p, i) =>
      expect(store.behindOf(prKey(p.repository.id, p.pullRequestId))).toEqual({
        count: i + 1,
        target: "main",
      }),
    );
  });

  it("a changed source commit reads that pair again, no other", async () => {
    const other = {
      ...mineActive[0]!,
      pullRequestId: 9001,
      repository: { ...mineActive[0]!.repository, id: "repo-2" },
      targetRefName: "refs/heads/develop",
    };
    const s = rig();
    s.setList([...active, other]);
    await s.store.refresh(tab(false));
    expect(s.reads).toHaveLength(2);
    s.reads.length = 0;
    s.setList([...active, { ...other, lastMergeSourceCommit: { commitId: "pushed" } }]);
    await s.store.refresh(tab(false));
    expect(s.reads).toEqual([{ repo: "repo-2", target: "develop" }]);
  });

  it("10 minutes later it is read again only while the PRs tab is shown", async () => {
    const { store, reads, tick } = rig();
    await store.refresh(tab(false));
    tick(11 * 60_000);
    await store.refresh(tab(false));
    expect(reads).toHaveLength(1);
    await store.refresh(tab(true));
    expect(reads).toHaveLength(2);
    tick(11 * 60_000);
    expect(await store.rereadStale()).toBe(true);
    expect(reads).toHaveLength(3);
  });

  it("a failed read gives no value (never 0) and is tried again", async () => {
    let fail = true;
    const { store } = rig({
      branchStats: async () => {
        if (fail) throw new AzdoError("http", "boom", 500);
        return stats();
      },
    });
    await store.refresh(tab(false));
    const key = prKey(mineActive[0]!.repository.id, mineActive[0]!.pullRequestId);
    expect(store.behindOf(key)).toBeUndefined();
    fail = false;
    await store.refresh(tab(false));
    expect(store.behindOf(key)?.count).toBeGreaterThan(0);
  });

  it("the target is missing only on 404 GitUnresolvableToCommitException (API-GIT-8)", async () => {
    const key = prKey(mineActive[0]!.repository.id, mineActive[0]!.pullRequestId);
    const missing = rig({
      branchStats: async () => {
        throw new AzdoError("http", "TF401175", 404, "GitUnresolvableToCommitException");
      },
    });
    await missing.store.refresh(tab(false));
    expect(missing.store.targetExists(key)).toBe(false);
    expect(missing.store.behindOf(key)).toBeUndefined();
    // Not read again while nothing changed.
    await missing.store.refresh(tab(false));
    for (const other of [
      new AzdoError("http", "no repo", 404, "GitRepositoryNotFoundException"),
      new AzdoError("http", "boom", 500),
      new AzdoError("http", "no key", 404),
    ]) {
      const s = rig({
        branchStats: async () => {
          throw other;
        },
      });
      await s.store.refresh(tab(false));
      expect(s.store.targetExists(key)).toBeUndefined();
    }
    const ok = rig();
    await ok.store.refresh(tab(false));
    expect(ok.store.targetExists(key)).toBe(true);
  });

  it("a branch missing from the answer is absent, not 0", async () => {
    const { store, answerWith } = rig();
    answerWith(() => new Map());
    await store.refresh(tab(false));
    expect(
      store.behindOf(prKey(mineActive[0]!.repository.id, mineActive[0]!.pullRequestId)),
    ).toBeUndefined();
  });

  it("a value read for other commits is not shown after a push, until read again", async () => {
    const s = rig();
    await s.store.refresh(tab(false));
    const first = mineActive[0]!;
    const key = prKey(first.repository.id, first.pullRequestId);
    expect(s.store.behindOf(key)).toBeDefined();
    s.setList(
      active.map((p) =>
        p.pullRequestId === first.pullRequestId
          ? { ...p, lastMergeSourceCommit: { commitId: "pushed" } }
          : p,
      ),
    );
    s.answerWith(() => {
      throw new AzdoError("http", "boom", 500);
    });
    await s.store.refresh(tab(false));
    expect(s.store.behindOf(key)).toBeUndefined();
  });

  it("no branchStats dependency: no read, no value", async () => {
    const { store } = setup({ evaluations: async () => [] });
    await store.refresh(tab(true));
    expect(
      store.behindOf(prKey(mineActive[0]!.repository.id, mineActive[0]!.pullRequestId)),
    ).toBeUndefined();
  });

  it("the threads of a completed PR are read only when asked, once, and kept", async () => {
    const { store, calls, tick } = rig();
    const ids = completed.filter((p) => p.createdBy.id === ME).map((p) => p.pullRequestId);
    expect(ids.length).toBeGreaterThan(0);
    await store.refresh(tab(true));
    expect(calls.threads.some((t) => ids.includes(t))).toBe(false);
    const key = prKey(completed[0]!.repository.id, ids[0]!);
    expect(await store.readCompletedThreadsOf("org", key)).toBe(true);
    expect(store.completedThreadsOf(key)).toBeDefined();
    tick(60 * 60_000);
    await store.refresh(tab(true));
    await store.rereadStale();
    expect(await store.readCompletedThreadsOf("org", key)).toBe(false);
    expect(calls.threads.filter((t) => t === ids[0])).toHaveLength(1);
    for (const id of ids.slice(1)) expect(calls.threads).not.toContain(id);
  });

  it("a failed read of completed threads is marked, and asked again on demand", async () => {
    let fail = true;
    const { store, calls } = rig({
      threads: async (_o, _r, id) => {
        calls.threads.push(id);
        if (fail) throw new AzdoError("http", "boom", 500);
        return [];
      },
    });
    await store.refresh(tab(true));
    const pr = completed.find((p) => p.createdBy.id === ME)!;
    const key = prKey(pr.repository.id, pr.pullRequestId);
    expect(await store.readCompletedThreadsOf("org", key)).toBe(true);
    expect(store.completedThreadsFailed(key)).toBe(true);
    fail = false;
    expect(await store.readCompletedThreadsOf("org", key)).toBe(true);
    expect(store.completedThreadsFailed(key)).toBe(false);
    expect(store.completedThreadsOf(key)).toEqual([]);
  });

  it("an active PR's threads are not read as a completed one", async () => {
    const { store, calls } = rig();
    await store.refresh(tab(true));
    const pr = active[0]!;
    const before = calls.threads.length;
    expect(
      await store.readCompletedThreadsOf("org", prKey(pr.repository.id, pr.pullRequestId)),
    ).toBe(false);
    expect(calls.threads).toHaveLength(before);
  });
});

describe("size, tests, coverage and failure (021 FR-006, FR-007, SC-003)", () => {
  const pr = {
    ...mineActive[0]!,
    lastMergeSourceCommit: { commitId: "c1" },
  } satisfies PullRequestAnswer;
  const build = (status: string, buildId: number): PolicyEvaluation => ({
    evaluationId: `b${buildId}`,
    status,
    configuration: {
      isEnabled: true,
      isBlocking: true,
      type: { id: "0609b952-1397-4640-95ec-e00a01b2c241" },
    },
    context: { buildId },
  });
  const timeline: TimelineRecord[] = [
    {
      id: "t",
      parentId: "j",
      type: "Task",
      name: "Lint",
      order: 2,
      result: "failed",
      log: null,
      issues: [{ type: "error", message: "bad style\nmore" }],
    },
  ];

  function withParts(over: Partial<PullRequestStoreDeps> = {}, status = "approved", id = 7) {
    const reads = {
      changes: 0,
      runs: 0,
      stats: 0,
      coverage: 0,
      timeline: 0,
      iterations: 0,
      failedTest: 0,
    };
    const s = setup({
      evaluations: async () => [build(status, id)],
      iterations: async () => {
        reads.iterations++;
        return [
          { id: 1, createdDate: "d" },
          { id: 2, createdDate: "d" },
        ];
      },
      iterationChanges: async (_o, _r, _p, iteration, limit) => {
        reads.changes++;
        expect([iteration, limit]).toEqual([2, 99]);
        return { files: 4, capped: false };
      },
      testRuns: async () => {
        reads.runs++;
        return [{ id: 40, totalTests: 10, passedTests: 8 }];
      },
      runStatistics: async () => {
        reads.stats++;
        return { failed: 2 };
      },
      failedTest: async (_o, _p, runId) => {
        reads.failedTest++;
        expect(runId).toBe(40);
        return { name: "adds", error: "boom\nstack" };
      },
      coverage: async () => {
        reads.coverage++;
        return 61.5;
      },
      timeline: async () => {
        reads.timeline++;
        return timeline;
      },
      ...over,
    });
    s.setList([pr]);
    return { ...s, reads };
  }
  const factOf = (f: PullRequestFacts) => valueOf(f.mine)!.find((p) => p.id === pr.pullRequestId)!;

  it("a finished run gives size, tests and coverage on the fact", async () => {
    const { store, reads } = withParts();
    const fact = factOf(await store.refresh(input()));
    expect(fact.size).toEqual({ files: 4, capped: false });
    expect(fact.tests).toEqual({ passed: 8, failed: 2, total: 10 });
    expect(fact.coverage).toEqual({ pct: 61.5 });
    // Passed run: no failure read.
    expect(fact.failure).toBeUndefined();
    expect(reads).toMatchObject({ iterations: 1, changes: 1, runs: 1, stats: 1, coverage: 1 });
    expect(reads.timeline + reads.failedTest).toBe(0);
  });

  it("a failed run whose tests failed names the failing test, read once for that run", async () => {
    const { store, reads, tick } = withParts({}, "rejected");
    const fact = factOf(await store.refresh(input()));
    expect(fact.failure).toEqual({ text: "Failed: adds", tip: "boom" });
    // `failedRun` is the store's own, not on the fact.
    expect(fact.tests).toEqual({ passed: 8, failed: 2, total: 10 });
    expect(reads.failedTest).toBe(1);
    expect(reads.timeline).toBe(0);
    const before = { ...reads };
    tick(THREADS_TTL_MS);
    await store.refresh(input());
    expect(reads).toEqual(before);
  });

  it("an idle refresh adds no request (SC-003), after the TTL too", async () => {
    const { store, reads, tick } = withParts({
      evaluations: async () => [build("approved", 7)],
    });
    await store.refresh(input());
    const before = { ...reads };
    tick(1000);
    await store.refresh(input());
    tick(THREADS_TTL_MS);
    await store.refresh(input());
    expect(reads).toEqual(before);
  });

  it("a failed run without failed tests reads the timeline: the failed step and its error", async () => {
    const { store, reads } = withParts(
      {
        testRuns: async () => [],
        runStatistics: async () => ({ failed: 0 }),
      },
      "rejected",
    );
    const fact = factOf(await store.refresh(input()));
    expect(fact.tests).toBeUndefined();
    expect(fact.failure).toEqual({ text: "Failed at Lint", tip: "bad style" });
    expect(reads.timeline).toBe(1);
  });

  it("a new push reads the size again; a new run reads its parts", async () => {
    let id = 7;
    const { store, reads, setList } = withParts({
      evaluations: async () => [build("approved", id)],
    });
    await store.refresh(input());
    setList([{ ...pr, lastMergeSourceCommit: { commitId: "c2" } }]);
    id = 8;
    await store.refresh(input());
    expect(reads.changes).toBe(2);
    expect(reads.runs).toBe(2);
  });

  it("a running build reads nothing of the run", async () => {
    const { store, reads } = withParts({}, "running");
    const fact = factOf(await store.refresh(input()));
    expect(reads.runs + reads.coverage + reads.timeline).toBe(0);
    expect(fact.tests).toBeUndefined();
    expect(fact.size).toBeDefined();
  });

  it("a read that fails leaves the part absent, no error, and is not asked again within 10 minutes", async () => {
    let fail = true;
    const { store, reads, tick } = withParts({
      coverage: async () => {
        reads2.coverage++;
        if (fail) throw new AzdoError("http", "forbidden", 403);
        return 50;
      },
    });
    const reads2 = { coverage: 0 };
    const first = factOf(await store.refresh(input()));
    expect(first.coverage).toBeUndefined();
    expect(first.tests).toBeDefined();
    tick(60_000);
    await store.refresh(input());
    expect(reads2.coverage).toBe(1);
    expect(reads.runs).toBe(1);
    fail = false;
    tick(THREADS_TTL_MS);
    expect(factOf(await store.refresh(input())).coverage).toEqual({ pct: 50 });
    expect(reads2.coverage).toBe(2);
    expect(reads.runs).toBe(1);
  });

  it("no tests and no coverage: nothing on the fact, nothing asked again", async () => {
    const { store, reads } = withParts({
      testRuns: async () => [],
      coverage: async () => undefined,
    });
    const fact = factOf(await store.refresh(input()));
    expect(fact.tests).toBeUndefined();
    expect(fact.coverage).toBeUndefined();
    await store.refresh(input());
    expect(reads.stats).toBe(0);
  });

  it("a part kept on disk is not read again by a new store", async () => {
    const kept = new Map<string, unknown>();
    const disk = {
      async readThrough<T>(r: {
        key: string | undefined;
        accept: (m: Record<string, number | string | boolean | undefined>) => boolean;
        read: () => Promise<T>;
        keep: (v: T) => Record<string, number | string | boolean | undefined> | undefined;
      }): Promise<T> {
        const hit = kept.get(r.key!) as { v: T; m: Record<string, never> } | undefined;
        if (hit && r.accept(hit.m)) return hit.v;
        const v = await r.read();
        kept.set(r.key!, { v, m: r.keep(v) });
        return v;
      },
    };
    const a = withParts({ disk: disk as PullRequestStoreDeps["disk"] });
    await a.store.refresh(input());
    const b = withParts({ disk: disk as PullRequestStoreDeps["disk"] });
    const fact = factOf(await b.store.refresh(input()));
    expect(fact.tests).toEqual({ passed: 8, failed: 2, total: 10 });
    expect(b.reads).toMatchObject({ changes: 0, runs: 0, stats: 0, coverage: 0 });
  });
});

describe("reviewed PRs with my vote moment (022 T007, SC-004)", () => {
  const closedPr = loadFixture<PullRequestAnswer>(
    "agile/reviews/completed-by-reviewer/pullrequest.json",
  );
  const voteThreads = loadFixture<{ value: PullRequestThread[] }>(
    "agile/reviews/vote-update/threads.json",
  ).value;
  const VOTED_AT = voteThreads[0]!.publishedDate;
  const me = closedPr.reviewers![0]!.id;
  const activePr: PullRequestAnswer = {
    ...closedPr,
    pullRequestId: 900,
    status: "active",
    closedDate: undefined as never,
    lastMergeSourceCommit: { commitId: "c1" },
  };
  const SINCE = Date.parse("2026-10-01T00:00:00Z");

  function reviewedSetup(over: Partial<PullRequestStoreDeps> = {}) {
    const lists: PullRequestCriteria[] = [];
    const threadReads: number[] = [];
    let activeList = [activePr];
    const s = setup({
      list: async (_o, _p, c) => {
        lists.push(c);
        if (c.reviewerId) return [closedPr];
        return c.status === "active" ? activeList : [];
      },
      threads: async (_o, _r, id) => {
        threadReads.push(id);
        return voteThreads;
      },
      evaluations: async () => [],
      ...over,
    });
    const run = async () => {
      await s.store.refresh({ connection: CONN, meId: me, cards: [] });
      return s.store.reviewedWithVotes(CONN, me, SINCE);
    };
    return {
      ...s,
      lists,
      threadReads,
      run,
      setActive: (l: PullRequestAnswer[]) => (activeList = l),
    };
  }

  it("goes back to the axis start and gives each PR its vote moment", async () => {
    const t = reviewedSetup();
    const got = valueOf(await t.run());
    expect(got?.map((r) => [r.pr.id, r.votedAt])).toEqual([
      [900, VOTED_AT],
      [72, VOTED_AT],
    ]);
    const closedRead = t.lists.filter((c) => c.reviewerId).at(-1)!;
    expect(closedRead.minTime).toBe(new Date(SINCE).toISOString());
  });

  it("two refreshes with no change read no more threads and no more lists", async () => {
    const t = reviewedSetup();
    await t.run();
    const reads = t.threadReads.filter((id) => id === 900 || id === 72).length;
    const lists = t.lists.filter((c) => c.reviewerId).length;
    t.tick(60_000);
    await t.run();
    expect(t.threadReads.filter((id) => id === 900 || id === 72).length).toBe(reads);
    expect(t.lists.filter((c) => c.reviewerId).length).toBe(lists);
  });

  it("an active PR is read again only when its source commit moved", async () => {
    const t = reviewedSetup();
    await t.run();
    const before = t.threadReads.filter((id) => id === 900).length;
    t.setActive([{ ...activePr, lastMergeSourceCommit: { commitId: "c2" } }]);
    t.tick(60_000);
    await t.run();
    expect(t.threadReads.filter((id) => id === 900).length).toBe(before + 1);
  });

  it("an earlier axis start reads the closed list once more", async () => {
    const t = reviewedSetup();
    await t.run();
    const before = t.lists.filter((c) => c.reviewerId).length;
    await t.store.reviewedWithVotes(CONN, me, SINCE - 30 * 86_400_000);
    expect(t.lists.filter((c) => c.reviewerId).length).toBe(before + 1);
  });

  it("after forgetReviewedSince the closed list goes back to 14 days", async () => {
    const t = reviewedSetup();
    await t.run();
    t.store.forgetReviewedSince();
    t.tick(11 * 60_000);
    await t.store.refresh({ connection: CONN, meId: me, cards: [] });
    const last = t.lists.filter((c) => c.reviewerId).at(-1)!;
    expect(Date.parse(last.minTime!)).toBeGreaterThan(SINCE);
  });

  it("a closed PR's threads come from the disk when kept", async () => {
    const kept = new Map<string, unknown>();
    const disk: PullRequestStoreDeps["disk"] = {
      readThrough: async ({ key, read }) => {
        if (key && kept.has(key)) return kept.get(key) as never;
        const v = await read();
        if (key) kept.set(key, v);
        return v;
      },
    };
    const a = reviewedSetup({ disk });
    await a.run();
    const b = reviewedSetup({ disk, threads: async () => Promise.reject(new Error("no")) });
    const got = valueOf(await b.run());
    expect(got?.find((r) => r.pr.id === 72)?.votedAt).toBe(VOTED_AT);
  });

  it("a failed thread read leaves the PR without a moment, and is not retried inside the TTL", async () => {
    let reads = 0;
    const t = reviewedSetup({
      threads: async () => {
        reads++;
        throw new Error("down");
      },
    });
    const got = valueOf(await t.run());
    expect(got?.map((r) => [r.pr.id, r.votedAt])).toEqual([
      [900, undefined],
      [72, undefined],
    ]);
    const first = reads;
    t.tick(60_000);
    await t.run();
    expect(reads).toBe(first);
  });

  it("without a known active list nothing is known", async () => {
    const t = reviewedSetup();
    expect((await t.store.reviewedWithVotes(CONN, me, SINCE)).status).toBe("unknown");
  });
});

describe("025: PR rules from what is held (FR-006, FR-013, SC-001)", () => {
  const SETTINGS: PullRequestRules = {
    titlePattern: undefined,
    titlePatternText: "",
    minDescriptionLength: 0,
    minRequiredReviewers: 9,
    requireLinkedWorkItem: true,
    autoCompleteNoBugTransition: false,
    autoCompleteDeleteBranch: false,
    maxOpenDays: 0,
    maxFilesChanged: 0,
    requiredChanges: [],
  };
  const rulesInput = (settings: PullRequestRules, kindOf: () => LinkedKind | undefined) => ({
    ...input(),
    rules: { settings, kindOf },
  });
  const mineOf = (f: PullRequestFacts) => valueOf(f.mine) ?? [];
  /** The warnings of the team's own rules: the branch policy (FR-013) is on by default and says its own. */
  const teamWarnings = (f: PullRequestFacts) =>
    mineOf(f).flatMap((p) => (p.rules?.warnings ?? []).filter((w) => w.text.includes("team rule")));

  it("the user's PRs carry warnings, an unready one leaves Ready to complete, no extra request", async () => {
    const plain = setup({}, true);
    await plain.store.refresh(input());
    const before = { ...plain.calls };
    const { store, calls } = setup({}, true);
    const facts = await store.refresh(rulesInput(SETTINGS, () => "other"));
    expect(calls.evaluations.length).toBe(before.evaluations.length);
    expect(calls.threads.length).toBe(before.threads.length);
    const warned = mineOf(facts).filter((p) => p.rules?.warnings.length);
    expect(warned.length).toBeGreaterThan(0);
    expect(warned.some((p) => p.rules?.warnings[0]?.text.includes("team rule: at least 9"))).toBe(
      true,
    );
    expect(warned.every((p) => p.statusId !== "ready")).toBe(true);
  });

  it("every rule off and no branch policy: no rules on any fact", async () => {
    const off = { ...SETTINGS, minRequiredReviewers: 0, requireLinkedWorkItem: false };
    const { store } = setup({}, true);
    const facts = await store.refresh(rulesInput(off, () => undefined));
    expect(teamWarnings(facts)).toEqual([]);
  });

  it("without rules in the input nothing is judged", async () => {
    const { store } = setup({}, true);
    expect(mineOf(await store.refresh(input())).filter((p) => p.rules)).toEqual([]);
  });

  it("the linked-item rule is silent until the links are read", async () => {
    const only = { ...SETTINGS, minRequiredReviewers: 0 };
    const { store } = setup({}, true);
    const facts = await store.refresh(rulesInput(only, () => "other"));
    // No `workItemIds` read configured: the links are never read, the rule says nothing.
    expect(teamWarnings(facts)).toEqual([]);
    const read = setup({ workItemIds: async () => [] }, true);
    const after = await read.store.refresh(rulesInput(only, () => "other"));
    expect(
      mineOf(after).some((p) => p.rules?.warnings[0]?.text.includes("Link the requirement")),
    ).toBe(true);
  });

  it("a settings change judges again from what is held, no request", async () => {
    const { store, calls } = setup({}, true);
    await store.refresh(input());
    const n = calls.active + calls.evaluations.length + calls.threads.length;
    expect(store.recomputeRules({ settings: SETTINGS, kindOf: () => "other" })).toBe(true);
    expect(mineOf(store.value).some((p) => p.rules)).toBe(true);
    expect(calls.active + calls.evaluations.length + calls.threads.length).toBe(n);
    store.recomputeRules(undefined);
    expect(mineOf(store.value).some((p) => p.rules)).toBe(false);
  });

  it("054: a snoozed warning leaves the list for `snoozed`, the PR stays not ready", async () => {
    const { store, calls } = setup({}, true);
    const before = mineOf(await store.refresh(rulesInput(SETTINGS, () => "other")));
    const warned = before.find((p) => p.rules?.warnings.some((w) => w.text.includes("team rule")));
    expect(warned).toBeDefined();
    const warning = warned!.rules!.warnings.find((w) => w.text.includes("team rule"))!;
    const n = calls.active + calls.evaluations.length + calls.threads.length;
    const end = Date.now() + 3_600_000;
    const snoozes = [
      {
        project: CONN.project,
        kind: "pr" as const,
        id: warned!.id,
        rule: warning.rule,
        ...(warning.subject !== undefined ? { subject: warning.subject } : {}),
        end,
      },
    ];
    store.recomputeRules({ settings: SETTINGS, kindOf: () => "other", snoozes: () => snoozes });
    const after = mineOf(store.value).find((p) => p.id === warned!.id)!;
    expect(after.rules?.warnings.some((w) => w.rule === warning.rule)).toBe(false);
    expect(after.rules?.snoozed).toEqual([
      expect.objectContaining({ rule: warning.rule, text: warning.text, end }),
    ]);
    expect(after.statusId).toBe(warned!.statusId);
    expect(after.statusId).not.toBe("ready");
    expect(calls.active + calls.evaluations.length + calls.threads.length).toBe(n);
  });
});

describe("025 story 4: required changes on the card", () => {
  const RC = { name: "build notes", paths: "notes/*.md", skipLabel: "no-notes" };
  const settings: PullRequestRules = {
    titlePattern: undefined,
    titlePatternText: "",
    minDescriptionLength: 0,
    minRequiredReviewers: 0,
    requireLinkedWorkItem: false,
    autoCompleteNoBugTransition: false,
    autoCompleteDeleteBranch: false,
    maxOpenDays: 0,
    maxFilesChanged: 0,
    requiredChanges: [RC],
  };
  const published = (p: PullRequestAnswer) => p.isDraft !== true && p.lastMergeSourceCommit;
  const mineOne = mineActive.find(published)!;
  const otherOne = active.find((p) => p.createdBy.id !== ME && published(p));
  const headOf = (p: PullRequestAnswer) => p.lastMergeSourceCommit!.commitId;
  const make = (over: { changed?: string[]; has?: boolean; labels?: string[] } = {}) => {
    const reads: { repoId: string; prId: number; head: string }[] = [];
    const held = { changed: over.changed, has: over.has };
    const required = {
      read: async (pr: { repoId: string; prId: number; head: string }) => {
        reads.push({ repoId: pr.repoId, prId: pr.prId, head: pr.head });
      },
      changedPathsOf: () => held.changed,
      repoHasMatch: () => held.has,
    };
    const pr: PullRequestAnswer = {
      ...mineOne,
      labels: (over.labels ?? []).map((name) => ({ name, active: true })),
    };
    const others = otherOne ? [{ ...otherOne, labels: pr.labels ?? [] }] : [];
    const { store } = setup({ list: async () => [pr, ...others] }, true);
    const run = (rules = settings) =>
      store.refresh({
        ...input(),
        rules: { settings: rules, kindOf: () => "other" as LinkedKind, required },
      });
    return { store, run, reads, held, pr };
  };
  const warningsOf = (f: PullRequestFacts, id: number) =>
    (valueOf(f.mine) ?? []).find((p) => p.id === id)?.rules?.warnings ?? [];

  it("asks for the reads of a published PR with its head, and says nothing while unread", async () => {
    const { run, reads, pr } = make();
    const facts = await run();
    expect(reads).toContainEqual({
      repoId: pr.repository.id,
      prId: pr.pullRequestId,
      head: headOf(pr),
    });
    expect(warningsOf(facts, pr.pullRequestId).filter((w) => w.action)).toEqual([]);
  });

  it("warns with the Add label action on my PR when read and no label is there", async () => {
    const { run, pr } = make({ changed: ["src/a.ts"], has: true });
    const facts = await run();
    const w = warningsOf(facts, pr.pullRequestId).find((x) => x.action);
    expect(w?.action).toEqual({ addLabel: "no-notes" });
    expect(w?.text).toContain("No build notes change");
  });

  it("a changed matching file or the label clears it", async () => {
    expect(
      warningsOf(
        await make({ changed: ["notes/x.md"], has: true }).run(),
        mineOne.pullRequestId,
      ).filter((w) => w.action),
    ).toEqual([]);
    expect(
      warningsOf(
        await make({ changed: [], has: true, labels: ["No-Notes"] }).run(),
        mineOne.pullRequestId,
      ).filter((w) => w.action),
    ).toEqual([]);
  });

  it("silent when the repository has no matching file", async () => {
    const { run, pr } = make({ changed: [], has: false });
    expect(warningsOf(await run(), pr.pullRequestId).filter((w) => w.action)).toEqual([]);
  });

  it("another author's PR gets the text as a reviewer note, without action", async () => {
    expect(otherOne).toBeDefined();
    const { store, run } = make({ changed: [], has: true });
    store.watch(() => true);
    await run();
    const fact = store.factOf(prKey(otherOne!.repository.id, otherOne!.pullRequestId));
    expect(fact?.rules?.warnings).toEqual([]);
    expect(fact?.rules?.reviewerNote?.some((n) => n.text.includes("No build notes change"))).toBe(
      true,
    );
  });

  it("rule off: no reads", async () => {
    const { run, reads } = make({ changed: [], has: true });
    await run({ ...settings, requiredChanges: [] });
    expect(reads).toEqual([]);
  });
});

describe("the shared data layer (036/FR-012)", () => {
  it("the PRs tab and the Timeline read the active list once, from its row", async () => {
    const layer = new DataLayer(CONN.org);
    const { store, calls } = setup({ layer: () => layer });
    await store.refresh({ ...input(), prsTabVisible: true });
    // The PRs tab reads the facts, the Timeline reads the active list of the same store: no new request.
    const tab = store.value;
    const timeline = store.active;
    expect(tab.mine.status).toBe("known");
    expect(timeline.status === "known" && timeline.value.prs.length).toBe(active.length);
    expect(calls.active).toBe(1);
    // The list is a row of the organization's layer, with its age as metadata.
    const row = layer.collections.pullRequests.get(`${CONN.org}:active:`);
    expect(row).toBeDefined();
    expect(layer.collections.policies.size).toBeGreaterThan(0);
    expect(layer.collections.threads.size).toBeGreaterThan(0);
    for (const r of layer.collections.policies.values()) expect(r.readAt).toBeTypeOf("number");
  });

  it("clear removes the store's rows from the layer", async () => {
    const layer = new DataLayer(CONN.org);
    const a = setup({ layer: () => layer });
    await a.store.refresh(input());
    a.store.clear();
    expect(layer.collections.policies.size).toBe(0);
    expect(layer.collections.threads.size).toBe(0);
  });
});

describe("052 poll(covered) (FR-013, FR-015)", () => {
  const keyOf = (p: PullRequestAnswer) => prKey(p.repository.id, p.pullRequestId);
  const covered = new Set(mineActive.map(keyOf));
  const reset = (calls: ReturnType<typeof setup>["calls"]) => {
    calls.active = 0;
    calls.completed = 0;
    calls.byId.length = 0;
    calls.evaluations.length = 0;
    calls.threads.length = 0;
    calls.iterations.length = 0;
    calls.reviewed = 0;
  };

  it("before any refresh nothing is read", async () => {
    const { store, calls } = setup();
    expect(await store.poll(covered)).toBe(false);
    expect(calls.active).toBe(0);
  });

  it("reads the list once and one thread request per covered PR; no evaluation, completed or reviewed read", async () => {
    const { store, calls } = setup({}, true);
    await store.refresh(input());
    reset(calls);
    expect(await store.poll(covered)).toBe(true);
    expect(calls.active).toBe(1);
    expect(calls.threads.sort((a, b) => a - b)).toEqual(
      mineActive.map((p) => p.pullRequestId).sort((a, b) => a - b),
    );
    expect(calls.evaluations).toEqual([]);
    expect(calls.completed).toBe(0);
    expect(calls.reviewed).toBe(0);
    expect(calls.byId).toEqual([]);
  });

  it("threads inside the poll age are not read again", async () => {
    const { store, calls, tick } = setup({}, true);
    await store.refresh(input());
    reset(calls);
    tick(5 * 60_000);
    await store.poll(covered, 10 * 60_000);
    expect(calls.threads).toEqual([]);
    expect(calls.active).toBe(1);
    tick(5 * 60_000);
    await store.poll(covered, 10 * 60_000);
    expect(calls.threads).toHaveLength(mineActive.length);
  });

  it("a PR outside the covered set gets no thread request", async () => {
    const { store, calls } = setup({}, true);
    await store.refresh(input());
    reset(calls);
    await store.poll(new Set());
    expect(calls.threads).toEqual([]);
    expect(calls.active).toBe(1);
  });
  it("evaluations are read only for my PRs whose policy key moved", async () => {
    let n = 0;
    const threads = vi.fn(
      async () =>
        Array.from({ length: n }, (_, i) => ({
          id: i + 1,
          status: "active",
          comments: [{ commentType: "text" }],
        })) as PullRequestThread[],
    );
    const s2 = setup({ threads }, true);
    await s2.store.refresh(input());
    reset(s2.calls);
    await s2.store.poll(covered);
    expect(s2.calls.evaluations).toEqual([]);
    n = 2;
    await s2.store.poll(covered);
    expect(s2.calls.evaluations.sort((a, b) => a - b)).toEqual(
      mineActive.map((p) => p.pullRequestId).sort((a, b) => a - b),
    );
  });

  it("the completed read happens only when an active PR of mine left the list", async () => {
    const { store, calls, setList } = setup({}, true);
    await store.refresh(input());
    reset(calls);
    await store.poll(covered);
    expect(calls.completed).toBe(0);
    setList(active.filter((p) => p.pullRequestId !== mineActive[0]!.pullRequestId));
    await store.poll(covered);
    expect(calls.completed).toBe(1);
  });

  it("with the poll on, the tab visible no longer re-reads threads after the TTL", async () => {
    const { store, calls, tick } = setup({ evaluations: async () => [] });
    store.setPollActive(true);
    await store.refresh({ ...input(), prsTabVisible: true });
    calls.threads.length = 0;
    tick(THREADS_TTL_MS);
    await store.refresh({ ...input(), prsTabVisible: true });
    expect(calls.threads).toEqual([]);
    store.setPollActive(false);
    tick(THREADS_TTL_MS);
    await store.refresh({ ...input(), prsTabVisible: true });
    expect(calls.threads).toHaveLength(mineActive.length);
  });
});
