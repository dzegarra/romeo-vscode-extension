import { describe, expect, it } from "vitest";
import type { PullRequestFact } from "../sidebar/inputs";
import { AS_OF, pullRequest } from "../sidebar/testing/facts";
import { followedPullRequest, pullRequestStations } from "./track";

const stationsOf = (over: Partial<PullRequestFact>) => pullRequestStations(pullRequest(over));
const states = (over: Partial<PullRequestFact>) => stationsOf(over).map((s) => s.state);

describe("pullRequestStations: each station (018 FR-004, 038)", () => {
  it("six stations in order, the last one is Merged", () => {
    expect(stationsOf({ id: 7 }).map((s) => s.id)).toEqual([
      "branch",
      "pullRequest",
      "ci",
      "review",
      "readyToMerge",
      "merged",
    ]);
  });

  it("a draft PR is in flight and CI is not reached", () => {
    const t = stationsOf({ id: 7, isDraft: true, publishedAt: undefined, statusId: "draft" });
    expect(t.slice(0, 4).map((s) => s.state)).toEqual([
      "passed",
      "inFlight",
      "notReached",
      "notReached",
    ]);
    expect(t[1]!.lead).toBe("draft");
  });

  it.each([
    ["failed", "yourMove"],
    ["partial", "yourMove"],
    ["expired", "attention"],
    ["running", "inFlight"],
    ["queued", "inFlight"],
    ["succeeded", "passed"],
    ["none", "notReached"],
    ["unknown", "notReached"],
  ] as const)("my published PR with CI %s: CI is %s", (ci, state) => {
    expect(stationsOf({ id: 7, ci })[2]!.state).toBe(state);
  });

  it("an expired CI run is amber on anyone's PR, with no one's move", () => {
    for (const mine of [true, false])
      expect(stationsOf({ id: 7, ci: "expired", mine, author: "User 2" })[2]).toMatchObject({
        state: "attention",
        lead: "expired",
      });
  });

  it("review: changes requested is my move; approvals in or completed passes; waiting is in flight", () => {
    const review = (over: Partial<PullRequestFact>) => stationsOf({ id: 7, ...over })[3]!.state;
    expect(review({ changesRequested: true, approvals: "in" })).toBe("yourMove");
    expect(review({ approvals: "in" })).toBe("passed");
    expect(review({ approvals: "waiting" })).toBe("inFlight");
    expect(review({ approvals: "waiting", ci: "failed" })).toBe("inFlight"); // not waiting for CI
    expect(review({ status: "completed", approvals: "waiting" })).toBe("passed");
    expect(review({ approvals: undefined })).toBe("notReached");
  });

  it("ready to merge: blocked, auto-complete, my move, completed", () => {
    const ready = (over: Partial<PullRequestFact>) => stationsOf({ id: 7, ...over })[4]!.state;
    expect(ready({ nothingBlocks: false })).toBe("notReached");
    expect(ready({ nothingBlocks: true, autoComplete: true })).toBe("inFlight");
    expect(ready({ nothingBlocks: true })).toBe("yourMove");
    expect(ready({ status: "completed", nothingBlocks: false })).toBe("passed");
  });

  it("a completed PR passes every station, Merged included", () => {
    expect(states({ id: 7, status: "completed", closedAt: AS_OF, ci: "none" })).toEqual(
      Array(6).fill("passed"),
    );
    expect(stationsOf({ id: 7 })[5]!.state).toBe("notReached");
  });

  it("your own failed CI is a lead with no detail", () => {
    const ci = stationsOf({ id: 7, ci: "failed" })[2]!;
    expect(ci).toMatchObject({ state: "yourMove", lead: "failed" });
    expect(ci.detail).toBeUndefined();
  });
});

describe("pullRequestStations: someone else's pull request (story 3.6)", () => {
  it.each([
    [{ ci: "failed" as const }, 2],
    [{ changesRequested: true }, 3],
    [{ nothingBlocks: true, autoComplete: false }, 4],
  ])("%j is in flight with User 2's move, never yourMove", (over, index) => {
    const t = stationsOf({ id: 7, mine: false, author: "User 2", ...over });
    expect(t[index]!.state).toBe("inFlight");
    expect(t[index]!.detail).toBe("User 2's move");
    expect(t[index]!.lead).toBeDefined();
    expect(t.map((s) => s.state)).not.toContain("yourMove");
  });
});

describe("025: a team rule lights the station (018)", () => {
  const warn = (concern: "pr" | "merge") => ({
    warnings: [{ rule: "titlePattern" as const, text: "x", severity: "warning" as const, concern }],
  });

  it("a rule of the PR lights the pull request station, a mistake of its auto-complete the merge", () => {
    expect(stationsOf({ id: 7, mine: true, rules: warn("pr") })[1]).toMatchObject({
      state: "yourMove",
      lead: "team rule",
    });
    expect(stationsOf({ id: 8, mine: true, rules: warn("merge") })[4]).toMatchObject({
      state: "yourMove",
      lead: "auto-complete",
    });
  });

  it("nothing lit for a draft, someone else's PR or no rules", () => {
    for (const over of [{ isDraft: true }, { mine: false }, { rules: undefined }]) {
      expect(stationsOf({ id: 7, mine: true, rules: warn("pr"), ...over })[1]?.lead).not.toBe(
        "team rule",
      );
    }
  });
});

describe("followedPullRequest (010 R4)", () => {
  it("follows the PR of the open repository, else the latest active, else the latest completed", () => {
    const a = pullRequest({ repoId: "repo-1", id: 1, publishedAt: "2026-11-01T00:00:00Z" });
    const b = pullRequest({ repoId: "repo-2", id: 2, publishedAt: "2026-11-10T00:00:00Z" });
    const c = pullRequest({ repoId: "repo-3", id: 3, status: "completed", closedAt: AS_OF });
    expect(followedPullRequest([a, b, c], "repo-1")).toMatchObject({ followed: a, open: 2 });
    expect(followedPullRequest([a, b, c], undefined).followed).toBe(b);
    expect(followedPullRequest([c], undefined)).toMatchObject({ followed: c, open: 0 });
  });

  it("an abandoned PR alone is followed by nobody", () => {
    expect(followedPullRequest([pullRequest({ id: 9, status: "abandoned" })], undefined)).toEqual({
      open: 0,
    });
  });
});
