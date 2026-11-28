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
  planPrReads,
  prKeyOf,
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
