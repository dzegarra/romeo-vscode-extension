import { describe, expect, it } from "vitest";
import { buildQueue, FINISH_REASON, type QueueInput } from "./queue";
import { known, UNKNOWN, type PullRequestFact } from "./inputs";
import { AS_OF, pullRequest, review } from "./testing/facts";

const failed = { status: "failed", reason: "network" } as const;

const input = (o: {
  reviews?: QueueInput["reviews"]["waiting"];
  mine?: PullRequestFact[] | QueueInput["pullRequests"]["mine"];
  linked?: QueueInput["pullRequests"]["linked"];
  deletable?: QueueInput["branches"]["deletable"];
  finish?: QueueInput["finish"];
}): QueueInput => ({
  reviews: { waiting: o.reviews ?? known([], AS_OF) },
  pullRequests: {
    mine: Array.isArray(o.mine) ? known(o.mine, AS_OF) : (o.mine ?? known([], AS_OF)),
    linked: o.linked ?? known({}, AS_OF),
  },
  branches: { deletable: o.deletable ?? known([], AS_OF) },
  finish: o.finish ?? [],
});

const blocked = pullRequest({
  id: 2,
  statusId: "changesRequested",
  changesRequested: true,
  nothingBlocks: false,
  publishedAt: "2026-11-10T09:00:00Z",
});
const ship = pullRequest({ id: 3, publishedAt: "2026-11-11T09:00:00Z" });
const branch = (b: string) => ({ repoId: "repo-1", branch: b });

describe("buildQueue (010 T046, story 2)", () => {
  it("verbs in the order review, unblock, finish, ship, clean", () => {
    const q = buildQueue(
      input({
        reviews: known([review()], AS_OF),
        mine: [ship, blocked],
        finish: [{ id: 24, prKeys: ["repo-1/9"] }],
        deletable: known([branch("a")], AS_OF),
      }),
    );
    expect(q.entries.map((e) => e.verb)).toEqual(["review", "unblock", "finish", "ship", "clean"]);
    expect(q.entries.find((e) => e.verb === "finish")).toMatchObject({
      subject: { kind: "workItem", id: 24 },
      reason: FINISH_REASON,
    });
  });

  it("review: in 009's order, whatever the input order", () => {
    const a = review({ pr: pullRequest({ id: 10, mine: false }), order: 1, required: false });
    const b = review({ pr: pullRequest({ id: 11, mine: false }), order: 0 });
    const q = buildQueue(input({ reviews: known([a, b], AS_OF) }));
    expect(q.entries.map((e) => [e.subject, e.reason, e.order])).toEqual([
      [{ kind: "pr", key: "repo-1/11" }, "Required review", 0],
      [{ kind: "pr", key: "repo-1/10" }, "Optional review", 1],
    ]);
  });

  describe("unblock: only my published active PRs with something to fix", () => {
    it.each([
      ["changes requested", { changesRequested: true }, "Changes requested"],
      ["conflicts", { conflicts: true }, "Conflicts"],
      ["failed CI", { ci: "failed" as const }, "CI failed"],
      ["partly failed CI", { ci: "partial" as const }, "CI partly failed"],
      ["unresolved comments", { unresolvedComments: 2 }, "2 unresolved comments"],
      ["one unresolved comment", { unresolvedComments: 1 }, "1 unresolved comment"],
    ])("%s", (_, o, reason) => {
      const q = buildQueue(input({ mine: [pullRequest({ ...o, nothingBlocks: false })] }));
      expect(q.entries).toEqual([
        { verb: "unblock", subject: { kind: "pr", key: "repo-1/1" }, reason, order: 0 },
      ]);
    });
    it("drafts and completed PRs never", () => {
      const q = buildQueue(
        input({
          mine: [
            pullRequest({ id: 1, isDraft: true, ci: "failed", nothingBlocks: false }),
            pullRequest({ id: 2, status: "completed", changesRequested: true }),
          ],
        }),
      );
      expect(q.entries).toEqual([]);
    });
    it("oldest publication first", () => {
      const late = pullRequest({
        id: 5,
        conflicts: true,
        nothingBlocks: false,
        publishedAt: "2026-11-13T09:00:00Z",
      });
      const q = buildQueue(input({ mine: [late, blocked] }));
      expect(q.entries.map((e) => e.subject)).toEqual([
        { kind: "pr", key: "repo-1/2" },
        { kind: "pr", key: "repo-1/5" },
      ]);
    });
  });

  it("ship: nothing blocks and no auto-complete; not drafts, not completed", () => {
    const q = buildQueue(
      input({
        mine: [
          ship,
          pullRequest({ id: 4, autoComplete: true }),
          pullRequest({ id: 6, nothingBlocks: false, statusId: "approvals" }),
          pullRequest({ id: 7, isDraft: true }),
          pullRequest({ id: 8, status: "completed" }),
        ],
      }),
    );
    expect(q.entries).toEqual([
      {
        verb: "ship",
        subject: { kind: "pr", key: "repo-1/3" },
        reason: "Nothing blocks",
        order: 0,
      },
    ]);
  });

  it("clean: one row with the count of deletable branches, not counted", () => {
    const q = buildQueue(input({ deletable: known([branch("a"), branch("b")], AS_OF) }));
    expect(q.entries).toEqual([
      {
        verb: "clean",
        subject: { kind: "branches", count: 2 },
        reason: "2 branches can go",
        order: 0,
      },
    ]);
    expect(q.count).toBe(0);
    expect(buildQueue(input({})).entries).toEqual([]);
  });

  describe("deduplication (story 2.6)", () => {
    it("a PR blocked by its CI and also ready is listed once, under unblock", () => {
      const both = pullRequest({ id: 9, ci: "failed", nothingBlocks: true });
      const q = buildQueue(input({ mine: [both] }));
      expect(q.entries.map((e) => e.verb)).toEqual(["unblock"]);
    });
    it("a work item whose own PR is under unblock is not repeated", () => {
      const q = buildQueue(input({ mine: [blocked], finish: [{ id: 24, prKeys: [blocked.key] }] }));
      expect(q.entries.map((e) => e.verb)).toEqual(["unblock"]);
    });
    it("a review listed in two inputs appears once", () => {
      const r = review();
      const q = buildQueue(input({ reviews: known([r, { ...r, order: 1 }], AS_OF) }));
      expect(q.entries).toHaveLength(1);
    });
  });

  describe("missing sources (constitution II)", () => {
    it("failed reviews add nothing and are listed", () => {
      const q = buildQueue(input({ reviews: failed, mine: [ship] }));
      expect(q.missing).toEqual(["reviews"]);
      expect(q.entries.map((e) => e.verb)).toEqual(["ship"]);
    });
    it("unknown or failed PRs: no unblock, ship or finish", () => {
      const q = buildQueue(
        input({ mine: UNKNOWN, linked: failed, finish: [{ id: 24, prKeys: [] }] }),
      );
      expect(q.missing).toEqual(["pullRequests"]);
      expect(q.entries).toEqual([]);
    });
    it("linked PRs unknown: no finish, mine still listed", () => {
      const q = buildQueue(
        input({ mine: [blocked], linked: UNKNOWN, finish: [{ id: 24, prKeys: [] }] }),
      );
      expect(q.entries.map((e) => e.verb)).toEqual(["unblock"]);
      expect(q.missing).toEqual(["pullRequests"]);
    });
    it("unknown branches: no clean row, listed", () => {
      const q = buildQueue(input({ deletable: UNKNOWN }));
      expect(q.missing).toEqual(["branches"]);
    });
    it("everything known and nothing to do: empty, nothing missing", () => {
      expect(buildQueue(input({}))).toEqual({ entries: [], missing: [], count: 0 });
    });
  });

  it("the count excludes clean", () => {
    const q = buildQueue(
      input({
        reviews: known([review()], AS_OF),
        mine: [blocked, ship],
        deletable: known([branch("a")], AS_OF),
      }),
    );
    expect(q.count).toBe(3);
    expect(q.entries).toHaveLength(4);
  });
});
