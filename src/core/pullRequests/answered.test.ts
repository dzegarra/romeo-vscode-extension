import { describe, expect, it } from "vitest";
import type { PullRequestAnswer, PullRequestThread } from "../answers";
import { answeredWaits, changesRequestedBy } from "./answered";

type Reviewer = NonNullable<PullRequestAnswer["reviewers"]>[number];
const rv = (id: string, vote: number, isContainer?: boolean): Reviewer => ({
  id,
  displayName: id,
  vote,
  ...(isContainer ? { isContainer } : {}),
});
const pr = (...reviewers: Reviewer[]) => ({ reviewers });

let next = 1;
const system = (type: string, at: string, by = "tfs"): PullRequestThread => ({
  id: next++,
  publishedDate: at,
  status: "unknown",
  properties: { CodeReviewThreadType: { $value: type } },
  comments: [{ id: 1, commentType: "system", author: { id: by } }],
});
const vote = (by: string, at: string) => system("VoteUpdate", at, by);
const push = (at: string) => system("RefUpdate", at);
const thread = (by: string, status: string): PullRequestThread => ({
  id: next++,
  status,
  comments: [{ id: 1, commentType: "text", content: "x", author: { id: by } }],
});

const VOTED = "2026-12-03T17:04:51Z";
const PUSHED = "2026-12-15T11:43:34Z";

describe("answeredWaits", () => {
  it("a -5, then a push, every thread of the reviewer fixed: answered", () => {
    const t = [vote("kk", VOTED), thread("kk", "fixed"), push(PUSHED)];
    expect([...answeredWaits(pr(rv("kk", -5)), t)]).toEqual(["kk"]);
    expect(changesRequestedBy(pr(rv("kk", -5)), t)).toBe(false);
  });

  it("a thread of the reviewer still active or pending: not answered", () => {
    for (const status of ["active", "pending"]) {
      const t = [vote("kk", VOTED), thread("kk", status), push(PUSHED)];
      expect(answeredWaits(pr(rv("kk", -5)), t).size).toBe(0);
    }
  });

  it("someone else's open thread does not hold the reviewer's vote", () => {
    const t = [vote("kk", VOTED), thread("bo", "active"), push(PUSHED)];
    expect([...answeredWaits(pr(rv("kk", -5)), t)]).toEqual(["kk"]);
  });

  it("no push after the vote, or a -5 again after the push: not answered", () => {
    expect(answeredWaits(pr(rv("kk", -5)), [push(VOTED), vote("kk", PUSHED)]).size).toBe(0);
    const again = [vote("kk", VOTED), push(PUSHED), vote("kk", "2026-12-16T09:00:00Z")];
    expect(answeredWaits(pr(rv("kk", -5)), again).size).toBe(0);
  });

  it("a push in the iterations counts too", () => {
    const it = [{ id: 2, reason: "push", createdDate: PUSHED }] as never;
    expect([...answeredWaits(pr(rv("kk", -5)), [vote("kk", VOTED)], it)]).toEqual(["kk"]);
  });

  it("threads unknown or the vote not dated: nothing answered", () => {
    expect(answeredWaits(pr(rv("kk", -5)), undefined).size).toBe(0);
    expect(answeredWaits(pr(rv("kk", -5)), [push(PUSHED)]).size).toBe(0);
    expect(changesRequestedBy(pr(rv("kk", -5)), undefined)).toBe(true);
  });
});

describe("changesRequestedBy", () => {
  const answered = [vote("kk", VOTED), push(PUSHED)];

  it("-10 is never answered", () => {
    const t = [vote("kk", VOTED), push(PUSHED)];
    expect(changesRequestedBy(pr(rv("kk", -10)), t)).toBe(true);
    expect(answeredWaits(pr(rv("kk", -10)), t).size).toBe(0);
  });

  it("a group's -5 through an answered member does not count; a group alone does", () => {
    expect(changesRequestedBy(pr(rv("team", -5, true), rv("kk", -5)), answered)).toBe(false);
    expect(changesRequestedBy(pr(rv("team", -5, true)), answered)).toBe(true);
  });

  it("one answered, another reviewer still waiting: changes requested", () => {
    const t = [...answered, vote("bo", VOTED)];
    expect(changesRequestedBy(pr(rv("kk", -5), rv("bo", -5)), [...t, thread("bo", "active")])).toBe(
      true,
    );
  });

  it("no vote below 0: none", () => {
    expect(changesRequestedBy(pr(rv("kk", 10), rv("bo", 0)), [])).toBe(false);
  });
});
