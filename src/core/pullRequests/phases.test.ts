import { describe, expect, it } from "vitest";
import type { PullRequestThread } from "../answers";
import {
  pullRequestPhases,
  pullRequestStamps,
  phaseTotals,
  phasesModel,
  type PhasesSource,
} from "./phases";
import {
  PR_SLUGS,
  recordedAnswers,
  recordedThreads,
} from "../../../test/support/pullRequestFixtures";

const HOUR = 60 * 60 * 1000;
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
// Local dates (month is 0-based): Wednesday 7 October 2026 is (2026, 9, 7)
const at = (day: number, hour: number): string => new Date(2026, 9, day, hour).toISOString();

const system = (
  id: number,
  publishedDate: string,
  type: string,
  properties: Record<string, unknown> = {},
  voter?: string,
): PullRequestThread => ({
  id,
  publishedDate,
  properties: {
    CodeReviewThreadType: { $value: type },
    ...Object.fromEntries(Object.entries(properties).map(([key, $value]) => [key, { $value }])),
  },
  comments: [
    {
      commentType: "system",
      content: voter ? `${voter} voted ${String(properties.CodeReviewVoteResult)}` : "",
    },
  ],
});
const vote = (id: number, when: string, who: string, value: number) =>
  system(id, when, "VoteUpdate", { CodeReviewVoteResult: String(value) }, who);
const push = (id: number, when: string) =>
  system(id, when, "RefUpdate", { CodeReviewRefNewCommitsCount: 2 });
const draftUpdate = (id: number, when: string, published: boolean) =>
  system(id, when, "IsDraftUpdate", { CodeReviewIsDraftNowSet: published ? "0" : "1" });

const pr = (
  creation: string,
  closed: string,
  reviewers: PhasesSource["reviewers"] = [],
): PhasesSource => ({
  creationDate: creation,
  closedDate: closed,
  isDraft: false,
  createdBy: { displayName: "User 1" },
  reviewers,
});
const kinds = (result: ReturnType<typeof pullRequestPhases>) => result?.segments.map((s) => s.kind);

function expectContiguous(
  result: NonNullable<ReturnType<typeof pullRequestPhases>>,
  start: string,
  end: string,
) {
  expect(result.segments[0]!.start).toBe(start);
  expect(result.segments.at(-1)?.end).toBe(end);
  result.segments
    .slice(1)
    .forEach((segment, index) => expect(segment.start).toBe(result.segments[index]!.end));
  expect(result.segments.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1);
}

describe("pullRequestPhases", () => {
  it("draft, published, approved, completed", () => {
    const threads = [
      draftUpdate(1, at(7, 12), true),
      push(2, at(7, 14)),
      vote(3, at(8, 10), "User 2", 10),
      system(4, at(8, 11), "AutoCompleteUpdate", { CodeReviewAutoCompleteNowSet: "1" }),
    ];
    const result = pullRequestPhases(pr(at(7, 9), at(8, 16)), threads, WEEK);
    expect(kinds(result)).toEqual(["draft", "review", "merge"]);
    expect(result?.segments.map((s) => s.ms / HOUR)).toEqual([3, 22, 6]);
    expect(result?.totalMs).toBe(31 * HOUR);
    expect(result?.events.map((e) => e.kind)).toEqual([
      "published",
      "push",
      "approve",
      "autoComplete",
    ]);
    expect(result?.events[2]!.text).toBe("User 2 approved");
    expectContiguous(result!, at(7, 9), at(8, 16));
  });

  it("waiting for the author, push, approval", () => {
    const threads = [
      vote(1, at(7, 11), "User 2", -5),
      push(2, at(7, 15)),
      vote(3, at(8, 9), "User 2", 10),
    ];
    const result = pullRequestPhases(pr(at(7, 9), at(8, 12)), threads, WEEK);
    expect(kinds(result)).toEqual(["review", "author", "review", "merge"]);
    expect(result?.segments.map((s) => s.ms / HOUR)).toEqual([2, 4, 18, 3]);
    expect(result?.events.map((e) => e.kind)).toEqual(["wait", "push", "approve"]);
  });

  it("a rejection answered by the approval, without a push, ends the author phase", () => {
    const threads = [vote(1, at(7, 10), "User 2", -10), vote(2, at(7, 12), "User 2", 10)];
    const result = pullRequestPhases(pr(at(7, 9), at(7, 14)), threads, WEEK);
    expect(kinds(result)).toEqual(["review", "author", "merge"]);
    expect(result?.events[0]!.kind).toBe("reject");
  });

  it("prefers the votes of the required reviewers", () => {
    const threads = [vote(1, at(7, 10), "User 3", -5), vote(2, at(7, 12), "User 2", 10)];
    const reviewers = [{ displayName: "User 2", isRequired: true }, { displayName: "User 3" }];
    const result = pullRequestPhases(pr(at(7, 9), at(7, 14), reviewers), threads, WEEK);
    expect(kinds(result)).toEqual(["review", "merge"]);
    expect(result?.segments[0]!.ms).toBe(3 * HOUR);
  });

  it("a negative vote after the approval means no merge start before the later approval", () => {
    const threads = [
      vote(1, at(7, 10), "User 2", 10),
      vote(2, at(7, 11), "User 2", -5),
      vote(3, at(7, 13), "User 2", 10),
    ];
    const result = pullRequestPhases(pr(at(7, 9), at(7, 14)), threads, WEEK);
    expect(kinds(result)).toEqual(["review", "author", "merge"]);
    expect(result?.segments.at(-1)?.ms).toBe(HOUR);
  });

  it("no threads: no phases (constitution II); no threads to speak of: review, then merge", () => {
    expect(pullRequestPhases(pr(at(7, 9), at(7, 15)), undefined, WEEK)).toBeUndefined();
    const result = pullRequestPhases(pr(at(7, 9), at(7, 15)), [], WEEK);
    expect(kinds(result)).toEqual(["review", "merge"]);
    expect(result?.segments.map((s) => s.share)).toEqual([1, 0]);
    expect(result?.events).toEqual([]);
    expectContiguous(result!, at(7, 9), at(7, 15));
  });

  it("does not count the weekend", () => {
    // Friday 9 Oct 15:00 to Monday 12 Oct 12:00: 9 h + 12 h
    const threads = [vote(1, at(12, 6), "User 2", 10)];
    const result = pullRequestPhases(pr(at(9, 15), at(12, 12)), threads, WEEK);
    expect(result?.totalMs).toBe(21 * HOUR);
    expect(result?.segments.map((s) => s.ms / HOUR)).toEqual([15, 6]);
    expect(result?.events[0]!.share).toBeCloseTo(15 / 21);
  });

  it("no working days known: Monday to Friday", () => {
    const threads = [vote(1, at(12, 6), "User 2", 10)];
    expect(pullRequestPhases(pr(at(9, 15), at(12, 12)), threads, [])?.totalMs).toBe(21 * HOUR);
  });

  it("re-drafting counts as draft", () => {
    const threads = [
      draftUpdate(1, at(7, 10), false),
      draftUpdate(2, at(7, 12), true),
      vote(3, at(7, 14), "User 2", 10),
    ];
    expect(kinds(pullRequestPhases(pr(at(7, 9), at(7, 15)), threads, WEEK))).toEqual([
      "review",
      "draft",
      "review",
      "merge",
    ]);
  });

  it("has no phases without a completion date", () => {
    const source = { ...pr(at(7, 9), ""), closedDate: undefined };
    expect(pullRequestPhases(source, [], WEEK)).toBeUndefined();
  });

  it("names the voter from the identities of the thread when it has them", () => {
    const thread = vote(1, at(7, 10), "ignored", 10);
    thread.comments = [{ content: "" }];
    thread.properties!.CodeReviewVotedByIdentity = { $value: "1" };
    thread.identities = { "1": { displayName: "User 4" } };
    expect(pullRequestPhases(pr(at(7, 9), at(7, 12)), [thread], WEEK)?.events[0]!.text).toBe(
      "User 4 approved",
    );
  });
});

describe("phasesModel and phaseTotals", () => {
  it("gives the bands and marks as fractions of the track, and the total as text", () => {
    const threads = [vote(1, at(8, 10), "User 2", 10), push(2, at(7, 14))];
    const result = pullRequestPhases(pr(at(7, 9), at(8, 16)), threads, WEEK)!;
    const model = phasesModel(result);
    expect(model.total).toBe("1 d 7 h");
    expect(model.segments.map((s) => s.kind)).toEqual(["review", "merge"]);
    expect(model.segments[0]!.from).toBe(0);
    expect(model.segments.reduce((sum, s) => sum + s.width, 0)).toBeCloseTo(1);
    expect(model.events.map((e) => e.kind)).toEqual(["push", "approve"]);
    expect(model.events.every((e) => e.position >= 0 && e.position <= 1)).toBe(true);
    expect(model.totals.map((t) => `${t.label} ${t.duration}`)).toEqual([
      "In review 1 d 1 h",
      "Ready to merge 6 h",
    ]);
  });

  it("sums a kind that comes back", () => {
    const totals = phaseTotals([
      { kind: "review", ms: HOUR },
      { kind: "author", ms: 2 * HOUR },
      { kind: "review", ms: 3 * HOUR },
    ]);
    expect(totals.map((t) => t.duration)).toEqual(["4 h", "2 h"]);
  });
});

describe("pullRequestStamps", () => {
  const threads = [
    system(1, "2026-10-05T21:24:00Z", "IsDraftUpdate", { CodeReviewIsDraftNowSet: "0" }),
    system(2, "2026-10-06T08:00:00Z", "VoteUpdate", { CodeReviewVoteResult: -5 }),
    system(3, "2026-10-06T09:00:00Z", "RefUpdate", { CodeReviewRefNewCommitsCount: 1 }),
    system(4, "2026-10-06T10:00:00Z", "VoteUpdate", { CodeReviewVoteResult: 10 }),
  ];

  it("gives the dates the timeline draws with", () => {
    expect(pullRequestStamps({ creationDate: "2026-09-30T17:44:00Z" }, threads)).toEqual({
      createdAt: "2026-09-30T17:44:00Z",
      publishedAt: "2026-10-05T21:24:00Z",
      sentBackAt: "2026-10-06T08:00:00Z",
      lastVoteAt: "2026-10-06T10:00:00Z",
      lastPushAt: "2026-10-06T09:00:00Z",
    });
  });

  it("knows only the creation and the closing without threads", () => {
    expect(pullRequestStamps({ creationDate: "c", closedDate: "x" }, undefined)).toEqual({
      createdAt: "c",
      closedAt: "x",
    });
  });
});

describe("on the recorded PRs of the four processes", () => {
  for (const slug of PR_SLUGS) {
    it(`${slug}: the phases of every completed PR cover its time and its marks`, () => {
      const completed = recordedAnswers(slug).filter(
        (p) => p.status === "completed" && p.closedDate,
      );
      expect(completed.length).toBeGreaterThan(0);
      for (const p of completed) {
        const threads = recordedThreads(slug, p.pullRequestId);
        const source: PhasesSource = {
          creationDate: p.creationDate,
          closedDate: p.closedDate!,
          isDraft: false,
          createdBy: p.createdBy,
          reviewers: p.reviewers ?? [],
        };
        const result = pullRequestPhases(source, threads, WEEK);
        expect(result).toBeDefined();
        expectContiguous(
          result!,
          new Date(p.creationDate).toISOString(),
          new Date(p.closedDate!).toISOString(),
        );
        expect(result!.segments.at(-1)!.kind).toBe("merge");
        const approved = threads.some(
          (t) =>
            t.properties?.CodeReviewThreadType?.$value === "VoteUpdate" &&
            Number(t.properties.CodeReviewVoteResult?.$value) >= 5,
        );
        expect(result!.events.some((e) => e.kind === "approve")).toBe(approved);
        expect(pullRequestPhases(source, undefined, WEEK)).toBeUndefined();
      }
    });
  }
});
