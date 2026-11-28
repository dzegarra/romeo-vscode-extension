import { describe, expect, it } from "vitest";
import { loadFixture, projectAnswer } from "../../../test/fixtures";
import type { PullRequestAnswer } from "../answers";
import type { WorkItem } from "../myWork/model";
import {
  COMPLETED_PAGE,
  buildsOfPrs,
  buildsSince,
  ciOf,
  earliestStart,
  isFullPage,
  keepCompleted,
  linkedFromItems,
  PUBLICATION_READS,
  draftPublication,
  planPrReads,
  planPublicationReads,
  prKeyOf,
  waitingFor,
  waitingLabel,
  type BuildLite,
} from "./pullRequests";

const all = loadFixture<{ value: PullRequestAnswer[] }>(
  "agile/pullRequests/playground/pullrequests-all.json",
).value;
const items = projectAnswer<{ value: WorkItem[] }>("agile", "workitems.json").value;
const keyOf = (id: number): string =>
  prKeyOf(all.find((p) => p.pullRequestId === id)!.repository.id, id);

describe("linkedFromItems", () => {
  it("lists each PR the items link once, with the items that link it (recorded Agile items)", () => {
    const linked = linkedFromItems(items);
    expect([...linked.values()].map((l) => l.id).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    const three = linked.get(keyOf(3))!;
    expect(three.workItemIds).toEqual([16]);
    expect(linked.get(keyOf(1))!.workItemIds).toEqual([16]);
    expect(linkedFromItems([])).toEqual(new Map());
  });
});

describe("earliestStart and the completed list (API-PR-9, API-PR-17)", () => {
  it("takes the first start of the chosen iterations, ignoring what is not a date", () => {
    expect(earliestStart(["2026-11-16", undefined, "2026-11-02", "x"])).toBe("2026-11-02");
    expect(earliestStart([undefined])).toBeUndefined();
  });

  it("reads one more page only while a page is full", () => {
    expect(COMPLETED_PAGE).toBe(200);
    expect(isFullPage(200)).toBe(true);
    expect(isFullPage(199)).toBe(false);
  });

  it("keeps the completed PRs that are linked and closed since the start", () => {
    const mk = (id: number, closed: string, status = "completed") =>
      ({
        ...all[0]!,
        pullRequestId: id,
        status,
        closedDate: closed,
      }) as PullRequestAnswer;
    const listing = [
      mk(1, "2026-11-20T10:00:00Z"),
      mk(2, "2026-10-20T10:00:00Z"),
      mk(3, "2026-11-20T10:00:00Z", "abandoned"),
      mk(4, "2026-11-21T10:00:00Z"),
    ];
    const wanted = new Set([1, 2, 3].map((id) => prKeyOf(all[0]!.repository.id, id)));
    expect(keepCompleted(listing, wanted, "2026-11-02").map((p) => p.pullRequestId)).toEqual([1]);
  });
});

describe("planPrReads (FR-006)", () => {
  const linked = linkedFromItems(items);
  const active = new Map(
    all
      .filter((p) => p.status === "active")
      .map((p) => [prKeyOf(p.repository.id, p.pullRequestId), p]),
  );

  it("reads nothing for PRs the active list or the memory of closed ones has", () => {
    const closed = new Map(
      all
        .filter((p) => p.status === "completed")
        .map((p) => [prKeyOf(p.repository.id, p.pullRequestId), p]),
    );
    expect(planPrReads({ linked, active, closed, unreachable: new Set() })).toEqual([]);
  });

  it("lists the linked PRs neither has, and skips those that could not be read before", () => {
    const missing = planPrReads({
      linked,
      active: new Map(),
      closed: new Map(),
      unreachable: new Set([keyOf(4)]),
    });
    expect(missing.map((l) => l.id).sort((a, b) => a - b)).toEqual([1, 2, 3]);
  });
});

describe("builds of the PRs (API-BLD-8)", () => {
  const b = (
    id: number,
    pr: number,
    status: string,
    result: string | undefined,
    queue: string,
    def = 1,
  ): BuildLite => ({
    id,
    status,
    ...(result ? { result } : {}),
    queueTime: queue,
    definition: { id: def },
    sourceBranch: `refs/pull/${pr}/merge`,
  });
  const NOW = Date.parse("2026-11-28T12:00:00Z");
  const OLD = Date.parse("2026-11-28T08:00:00Z");
  const cover = { complete: true, createdMs: OLD, nowMs: NOW };

  it("groups the builds by PR from the merge ref, ignoring other branches", () => {
    const by = buildsOfPrs([
      b(1, 4, "completed", "succeeded", "2026-11-28T09:00:00Z"),
      b(2, 5, "completed", "failed", "2026-11-28T09:00:00Z"),
      { id: 3, sourceBranch: "refs/heads/main" },
      { id: 4 },
    ]);
    expect([...by.keys()].sort((a, b) => a - b)).toEqual([4, 5]);
  });

  it("takes the latest run of each definition and the worst of them", () => {
    const st = (list: BuildLite[]) => ciOf(buildsOfPrs(list).get(7), cover);
    expect(
      st([
        b(1, 7, "completed", "failed", "2026-11-28T09:00:00Z"),
        b(2, 7, "completed", "succeeded", "2026-11-28T10:00:00Z"),
      ]),
    ).toEqual({ state: "succeeded", final: true });
    expect(
      st([
        b(1, 7, "completed", "succeeded", "2026-11-28T09:00:00Z"),
        b(2, 7, "completed", "failed", "2026-11-28T10:00:00Z", 2),
      ]),
    ).toEqual({ state: "failed", final: true });
    expect(st([b(1, 7, "inProgress", undefined, "2026-11-28T10:00:00Z")])).toEqual({
      state: "running",
      final: false,
    });
    expect(st([b(1, 7, "notStarted", undefined, "2026-11-28T10:00:00Z")])?.state).toBe("running");
  });

  it("is a failure even while another definition still runs, but not final", () => {
    const r = ciOf(
      buildsOfPrs([
        b(1, 7, "completed", "failed", "2026-11-28T10:00:00Z", 1),
        b(2, 7, "inProgress", undefined, "2026-11-28T10:00:00Z", 2),
      ]).get(7),
      cover,
    );
    expect(r).toEqual({ state: "failed", final: false });
  });

  it("does not guess: a cancelled or partly failed run is unknown, never success", () => {
    for (const result of ["canceled", "partiallySucceeded"])
      expect(ciOf([b(1, 7, "completed", result, "2026-11-28T10:00:00Z")], cover)).toBeUndefined();
    expect(
      ciOf(
        [
          b(1, 7, "completed", "succeeded", "2026-11-28T10:00:00Z", 1),
          b(2, 7, "completed", "canceled", "2026-11-28T10:00:00Z", 2),
        ],
        cover,
      ),
    ).toBeUndefined();
  });

  it("says none only when the whole history was read and the PR is old enough to have run", () => {
    expect(ciOf(undefined, cover)).toEqual({ state: "none", final: true });
    expect(ciOf([], cover)).toEqual({ state: "none", final: true });
    expect(ciOf(undefined, { ...cover, complete: false })).toBeUndefined();
    expect(ciOf(undefined, { ...cover, createdMs: NOW - 60_000 })).toBeUndefined();
  });

  it("starts the read at the earliest creation of the PRs that need it", () => {
    const mk = (d: string) => ({ creationDate: d }) as PullRequestAnswer;
    expect(buildsSince([mk("2026-11-20T10:00:00Z"), mk("2026-11-10T09:00:00Z")])).toBe(
      "2026-11-10T09:00:00.000Z",
    );
    expect(buildsSince([])).toBeUndefined();
  });
});

// ---- Waiting for review, per person (015 US3; TIMELINE-58)

const ANA = {
  id: "11111111-aaaa-4000-8000-000000000001",
  uniqueName: "ana@example.test",
};
const USER_ID = "00000000-0000-4000-8000-000000000001";
const reviewer = (
  id: string,
  over: Partial<NonNullable<PullRequestAnswer["reviewers"]>[number]> = {},
) => ({
  id,
  displayName: "x",
  vote: 0,
  ...over,
});
const pr = (id: number, over: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
  ...all[0]!,
  pullRequestId: id,
  status: "active",
  isDraft: false,
  createdBy: {
    id: "bob-id",
    displayName: "Bob Stone",
    uniqueName: "bob@example.test",
  },
  creationDate: "2026-11-20T09:00:00Z",
  reviewers: [reviewer(ANA.id)],
  ...over,
});

describe("waitingFor", () => {
  it("lists the open, published PRs where the person is a reviewer who has not voted", () => {
    const got = waitingFor([pr(1), pr(2, { isDraft: true }), pr(3, { status: "completed" })], ANA, {
      id: USER_ID,
    });
    expect(got.map((w) => w.pr.pullRequestId)).toEqual([1]);
    expect(got[0]).toMatchObject({
      key: prKeyOf(all[0]!.repository.id, 1),
      required: false,
      yours: false,
    });
  });

  it("leaves out a vote, a decline, a group and the author's own PR", () => {
    const list = [
      pr(1, { reviewers: [reviewer(ANA.id, { vote: 10 })] }),
      pr(2, { reviewers: [reviewer(ANA.id, { vote: -5 })] }),
      pr(3, { reviewers: [reviewer(ANA.id, { hasDeclined: true })] }),
      pr(4, { reviewers: [reviewer(ANA.id, { isContainer: true })] }),
      pr(5, { createdBy: { id: ANA.id, displayName: "Ana" } }),
      pr(6, { reviewers: [reviewer("someone-else")] }),
      pr(7, { reviewers: undefined }),
    ];
    expect(waitingFor(list, ANA, { id: USER_ID })).toEqual([]);
  });

  it("matches by identity id, else by sign-in name, and the author the same way", () => {
    const bySignIn = pr(1, {
      reviewers: [reviewer("another-id", { uniqueName: "ANA@example.test" })],
    });
    expect(waitingFor([bySignIn], ANA, { id: USER_ID })).toHaveLength(1);
    const byId = pr(2, { reviewers: [reviewer(ANA.id.toUpperCase())] });
    expect(waitingFor([byId], ANA, { id: USER_ID })).toHaveLength(1);
    const ownBySignIn = pr(3, {
      createdBy: {
        id: "other",
        displayName: "Ana",
        uniqueName: "ana@example.test",
      },
    });
    expect(waitingFor([ownBySignIn], ANA, { id: USER_ID })).toEqual([]);
    // No sign-in name known: only the id can match.
    expect(waitingFor([bySignIn], { id: ANA.id }, { id: USER_ID })).toEqual([]);
  });

  it("marks a required reviewer and the user's own PR, the longest wait first", () => {
    const list = [
      pr(2, {
        creationDate: "2026-11-25T09:00:00Z",
        createdBy: { id: USER_ID, displayName: "Me" },
      }),
      pr(1, {
        creationDate: "2026-11-21T09:00:00Z",
        reviewers: [reviewer(ANA.id, { isRequired: true })],
      }),
    ];
    const got = waitingFor(list, ANA, { id: USER_ID });
    expect(got.map((w) => [w.pr.pullRequestId, w.required, w.yours])).toEqual([
      [1, true, false],
      [2, false, true],
    ]);
  });
});

describe("waitingLabel (TIMELINE-58)", () => {
  it("says the author, '· required' for a required reviewer, and 'your PR' for the user's", () => {
    expect(waitingLabel({ author: "Bob Stone", required: false, yours: false })).toBe("Bob Stone");
    expect(waitingLabel({ author: "Bob Stone", required: true, yours: false })).toBe(
      "Bob Stone · required",
    );
    expect(waitingLabel({ author: "Me", required: false, yours: true })).toBe("your PR");
    expect(waitingLabel({ author: "Me", required: true, yours: true })).toBe("your PR · required");
  });
});

describe("publication (TEAM-6; API-PR-4, API-PR-7)", () => {
  const thread = (type: string | undefined, at: string) => ({
    id: 1,
    publishedDate: at,
    properties: type ? { CodeReviewThreadType: { $value: type } } : {},
  });

  it("is the last IsDraftUpdate thread, undefined when the PR never was a draft", () => {
    expect(
      draftPublication([
        thread("IsDraftUpdate", "2026-11-22T10:00:00Z"),
        thread("VoteUpdate", "2026-11-23T10:00:00Z"),
        thread("IsDraftUpdate", "2026-11-21T10:00:00Z"),
      ]),
    ).toBe("2026-11-22T10:00:00Z");
    expect(
      draftPublication([thread("VoteUpdate", "2026-11-23T10:00:00Z"), thread(undefined, "x")]),
    ).toBeUndefined();
    expect(draftPublication([])).toBeUndefined();
  });

  it("plans at most 20 reads, oldest first, never a PR read or failed before", () => {
    const wants = Array.from({ length: 25 }, (_, i) => ({
      key: `r/${i}`,
      creationDate: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
    }));
    expect(PUBLICATION_READS).toBe(20);
    const plan = planPublicationReads(wants, {
      known: new Map([["r/0", null]]),
      failed: new Set(["r/1"]),
    });
    expect(plan).toHaveLength(20);
    expect(plan[0]).toBe("r/2");
    expect(plan.includes("r/0") || plan.includes("r/1")).toBe(false);
    expect(
      planPublicationReads(wants.slice(0, 3), { known: new Map(), failed: new Set() }, 2),
    ).toEqual(["r/0", "r/1"]);
  });
});
