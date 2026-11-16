import { describe, expect, it } from "vitest";
import { loadFixture } from "../../../test/fixtures";
import { ME } from "../../../test/support/myWorkFixtures";
import type { PullRequestAnswer } from "../answers";
import { toFact } from "../pullRequests/facts";
import { known } from "../sidebar/inputs";
import { reviewedRecently } from "./history";

const NOW = Date.parse("2026-11-16T12:00:00Z");
const factOf = (pr: PullRequestAnswer) => toFact(pr, undefined, ME, []);
const T = "2026-11-16T12:00:00Z";

const base = (o: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
  pullRequestId: 7,
  repository: { id: "r", name: "repo" },
  status: "active",
  isDraft: false,
  title: "t",
  createdBy: { id: "someone", displayName: "User 2" },
  creationDate: "2026-11-10T10:00:00Z",
  sourceRefName: "refs/heads/x",
  targetRefName: "refs/heads/main",
  reviewers: [{ id: ME, displayName: "User 1", vote: 10 }],
  ...o,
});
const run = (
  active: PullRequestAnswer[],
  closed: PullRequestAnswer[] | undefined,
  waiting: string[] = [],
) =>
  reviewedRecently({
    active: known({ prs: active, complete: true }, T),
    closed: closed ? known(closed, T) : { status: "unknown" },
    meId: ME,
    now: NOW,
    waitingKeys: new Set(waiting),
    factOf,
  });
const ids = (r: ReturnType<typeof run>) =>
  r.status === "known" ? r.value.map((x) => [x.pr.id, x.vote]) : r.status;

describe("reviewedRecently (009 story 3, T013)", () => {
  it("the recorded completed PR I approved: listed with my vote and its closing date", () => {
    const pr = loadFixture<PullRequestAnswer>(
      "agile/reviews/completed-by-reviewer/pullrequest.json",
    );
    const out = reviewedRecently({
      active: known({ prs: [], complete: true }, T),
      closed: known([pr], T),
      meId: "00000000-0000-4000-8000-000000000001",
      now: Date.parse("2026-11-16T12:00:00Z"),
      waitingKeys: new Set(),
      factOf: (p) => toFact(p, undefined, "00000000-0000-4000-8000-000000000001", []),
    });
    expect(out.status === "known" ? out.value.map((r) => [r.pr.id, r.vote, r.at]) : null).toEqual([
      [pr.pullRequestId, 10, pr.closedDate],
    ]);
  });

  it("active and closed PRs I voted on, newest first", () => {
    const out = run(
      [base({ pullRequestId: 1, creationDate: "2026-11-12T00:00:00Z" })],
      [
        base({
          pullRequestId: 2,
          status: "completed",
          closedDate: "2026-11-15T00:00:00Z",
          reviewers: [{ id: ME, displayName: "User 1", vote: 5 }],
        }),
      ],
    );
    expect(ids(out)).toEqual([
      [2, 5],
      [1, 10],
    ]);
  });

  it.each([
    ["no vote (0)", base({ reviewers: [{ id: ME, displayName: "User 1", vote: 0 }] })],
    ["mine", base({ createdBy: { id: ME, displayName: "User 1" } })],
    ["a draft", base({ isDraft: true })],
    ["not a reviewer", base({ reviewers: [] })],
    ["an unknown vote value", base({ reviewers: [{ id: ME, displayName: "User 1", vote: 3 }] })],
    ["created more than 14 days ago", base({ creationDate: "2026-10-30T00:00:00Z" })],
  ])("left out: %s", (_n, pr) => {
    expect(ids(run([pr], []))).toEqual([]);
  });

  it("a closed PR is judged by its closing date, not its creation", () => {
    const closed = base({
      status: "completed",
      creationDate: "2026-10-01T00:00:00Z",
      closedDate: "2026-11-14T00:00:00Z",
    });
    expect(ids(run([], [closed]))).toEqual([[7, 10]]);
    expect(ids(run([], [{ ...closed, closedDate: "2026-10-20T00:00:00Z" }]))).toEqual([]);
  });

  it("a PR already listed as waiting is not listed twice", () => {
    expect(ids(run([base()], [], ["r/7"]))).toEqual([]);
  });

  it("the same PR in both lists counts once; the active one wins", () => {
    expect(ids(run([base()], [base({ status: "completed", closedDate: T })]))).toEqual([[7, 10]]);
  });

  it("the closed list unknown: only the active ones, never an error", () => {
    expect(ids(run([base()], undefined))).toEqual([[7, 10]]);
  });

  it("the active list failed or unknown: passed through (constitution II)", () => {
    const f = { status: "failed", reason: "network" } as const;
    expect(
      reviewedRecently({
        active: f,
        closed: known([], T),
        meId: ME,
        now: NOW,
        waitingKeys: new Set(),
        factOf,
      }),
    ).toEqual(f);
  });
});
