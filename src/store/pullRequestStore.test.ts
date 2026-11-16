import { describe, expect, it } from "vitest";
import { AzdoError } from "../azdo/errors";
import type { PullRequestAnswer } from "../core/answers";
import type { WorkItemCard } from "../core/myWork/model";
import { valueOf } from "../core/sidebar/inputs";
import { ME } from "../../test/support/myWorkFixtures";
import {
  prByBranch,
  recordedAnswers,
  recordedEvaluations,
  recordedThreads,
} from "../../test/support/pullRequestFixtures";
import type { PullRequestCriteria } from "../azdo/endpoints/pullRequests";
import { PullRequestStore, type PullRequestStoreDeps } from "./pullRequestStore";

const CONN = { org: "example-org", project: "My Scrum project", projectId: "p" };
const all = recordedAnswers("scrum");
const active = all.filter((p) => p.status === "active");
const completed = all.filter((p) => p.status === "completed");

function setup(over: Partial<PullRequestStoreDeps> = {}) {
  let clock = Date.parse("2026-11-15T20:00:00Z");
  const calls = {
    active: 0,
    completed: 0,
    byId: [] as number[],
    evaluations: [] as number[],
    threads: [] as number[],
  };
  let list = active;
  const deps: PullRequestStoreDeps = {
    list: async (_org, _project, c: PullRequestCriteria) => {
      if (c.status === "active") {
        calls.active++;
        return list;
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
      return recordedEvaluations("scrum", id);
    },
    threads: async (_o, _r, id) => {
      calls.threads.push(id);
      return recordedThreads("scrum", id);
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

  it("not connected: unknown, no request", async () => {
    const { store, calls } = setup();
    const f = await store.refresh({ connection: undefined, meId: ME, cards: [] });
    expect(f.mine.status).toBe("unknown");
    expect(calls.active).toBe(0);
  });
});
