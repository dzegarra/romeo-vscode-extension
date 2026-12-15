import { describe, expect, it } from "vitest";
import { loadFixture } from "../../../test/fixtures";
import type { PullRequestAnswer, PullRequestIteration, PullRequestThread } from "../answers";
import {
  markOf,
  moveMark,
  myComments,
  latestVoteMoment,
  pollSignals,
  prEvents,
  pruneRecords,
  type PrInput,
} from "./events";

const REV = "agile/reviews";
const ME1 = "00000000-0000-4000-8000-000000000001"; // the reviewer of vote-then-push (-5)
const ME2 = "00000000-0000-4000-8000-000000000002"; // its author
const TURING = "8260743d-7fc2-42cd-91fc-4cd68cc901c0";
const TORVALDS = "72eff44c-4c7d-414e-94dd-13ccfddfd3f1";
const list = <T>(path: string) => loadFixture<{ value: T[] }>(`${REV}/${path}`).value;
const recordedPr = () => loadFixture<PullRequestAnswer>(`${REV}/vote-then-push/pullrequest.json`);
const AT = "2026-11-16T02:49:16Z"; // after the vote (02:49:14.947), before the push (02:49:19.53)

type C = { id: number; by: string; name?: string; at?: string };
const text = (id: number, status: string, comments: C[]): PullRequestThread => ({
  id,
  status,
  comments: comments.map((c) => ({
    id: c.id,
    commentType: "text",
    content: "x",
    author: { id: c.by, displayName: c.name ?? c.by },
    publishedDate: c.at ?? "2026-11-16T02:00:00Z",
  })),
});
const system = (type: string, at: string, by: string): PullRequestThread => ({
  id: Math.round(Math.random() * 1e6),
  publishedDate: at,
  status: "unknown",
  properties: { CodeReviewThreadType: { $value: type } },
  comments: [{ id: 1, commentType: "system", author: { id: by } }],
});

const mine = (extra: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
  ...recordedPr(),
  reviewers: [],
  ...extra,
});
const inputMine = (threads?: PullRequestThread[], pr = mine()): PrInput => ({
  pr,
  meId: ME2,
  threads,
});
const inputRev = (threads?: PullRequestThread[], pr = recordedPr(), it?: PullRequestIteration[]) =>
  ({ pr, meId: ME1, threads, iterations: it }) as PrInput;

const kinds = (i: PrInput, base: ReturnType<typeof markOf> | undefined) =>
  prEvents(i, base).events.map((e) => e.kind);

describe("first poll and record (FR-001)", () => {
  it("sets card and notified with no event, then compares both", () => {
    const threads = [text(1, "active", [{ id: 1, by: "ana" }])];
    const first = pollSignals(undefined, inputMine(threads), AT);
    expect(first.card.events).toEqual([]);
    expect(first.notified.events).toEqual([]);
    expect(first.record.card).toEqual(first.record.notified);
    const next = pollSignals(
      first.record,
      inputMine([...threads, text(2, "active", [{ id: 1, by: "bo", name: "Bo" }])]),
      "2026-11-16T03:00:00Z",
    );
    expect(next.card.events.map((e) => e.kind)).toEqual(["newComments", "openCount"]);
    expect(next.notified.events.map((e) => e.kind)).toEqual(["newComments", "openCount"]);
    // The notified mark moved on; the card's did not.
    expect(next.record.card).toEqual(first.record.card);
    expect(next.record.notified.openCount).toBe(2);
  });

  it("moves a mark and drops the records not checked", () => {
    const rec = pollSignals(undefined, inputMine([]), AT).record;
    const later = markOf(
      inputMine([text(1, "active", [{ id: 1, by: "a" }])]),
      "2026-11-16T04:00:00Z",
    );
    expect(moveMark(rec, "card", later).card).toBe(later);
    expect(moveMark(rec, "card", later).notified).toBe(rec.notified);
    expect(moveMark(rec, "both", later).notified).toBe(later);
    expect(Object.keys(pruneRecords({ a: rec, b: rec }, new Set(["b"])))).toEqual(["b"]);
  });

  it("threads not read: the thread parts of the previous mark stay", () => {
    const m = markOf(inputMine([text(1, "active", [{ id: 1, by: "a" }])]), AT);
    const kept = markOf(inputMine(undefined), "2026-11-16T05:00:00Z", m);
    expect(kept.openCount).toBe(1);
    expect(kept.commentIds).toEqual(m.commentIds);
    expect(markOf(inputMine(undefined), AT).threadsKnown).toBe(false);
  });

  it("a card baseline set with threads unknown takes them from the first read, silently", () => {
    const first = pollSignals(undefined, inputMine(undefined), AT).record;
    const threads = [text(1, "active", [{ id: 1, by: "ana" }])];
    const read = pollSignals(first, inputMine(threads), "2026-11-16T03:00:00Z");
    expect(read.card.events).toEqual([]);
    expect(read.record.card.threadsKnown).toBeUndefined();
    const more = [...threads, text(2, "active", [{ id: 1, by: "bo", name: "Bo" }])];
    const next = pollSignals(read.record, inputMine(more), "2026-11-16T04:00:00Z");
    expect(next.card.events.map((e) => e.kind)).toEqual(["newComments", "openCount"]);
  });
});

describe("my PR (FR-003, US1)", () => {
  const two = [text(1, "active", [{ id: 1, by: "ana" }]), text(2, "active", [{ id: 1, by: ME2 }])];

  it("scenario 1: a third open thread: new comment and open count 2 -> 3", () => {
    const base = markOf(inputMine(two), AT);
    const s = prEvents(
      inputMine([...two, text(3, "active", [{ id: 1, by: "bo", name: "Bo" }])]),
      base,
    );
    expect(s.events).toEqual([
      { kind: "newComments", count: 1, authors: ["Bo"] },
      { kind: "openCount", from: 2, to: 3 },
    ]);
  });

  it("several people: all names, counted by comment", () => {
    const base = markOf(inputMine(two), AT);
    const threads = [
      text(1, "active", [
        { id: 1, by: "ana" },
        { id: 2, by: "bo", name: "Bo" },
      ]),
      text(2, "active", [
        { id: 1, by: ME2 },
        { id: 2, by: "cy", name: "Cy" },
      ]),
    ];
    expect(prEvents(inputMine(threads), base).events[0]).toEqual({
      kind: "newComments",
      count: 2,
      authors: ["Bo", "Cy"],
    });
  });

  it("scenario 2: once the mark moves, the same comments do not come back", () => {
    const grown = [...two, text(3, "active", [{ id: 1, by: "bo" }])];
    const moved = markOf(inputMine(grown), AT);
    expect(kinds(inputMine(grown), moved)).toEqual([]);
  });

  it("my comments, system threads, edits and optional reviewers never count", () => {
    const base = markOf(inputMine(two), AT);
    const threads = [
      ...two,
      text(4, "closed", [{ id: 1, by: ME2 }]),
      system("VoteUpdate", "2026-11-16T03:00:00Z", "ana"),
    ];
    expect(kinds(inputMine(threads), base)).toEqual([]);
    const opt = mine({
      reviewers: [{ id: "u9", displayName: "Opt", vote: 10, isRequired: false }],
    });
    expect(kinds(inputMine(two, opt), base)).toEqual([]);
  });

  it("reopened: a resolved thread active again, its comments not new", () => {
    const base = markOf(inputMine([text(1, "fixed", [{ id: 1, by: ME2 }])]), AT);
    const s = prEvents(
      inputMine([
        text(1, "active", [
          { id: 1, by: ME2 },
          { id: 2, by: "ana" },
        ]),
      ]),
      base,
    );
    expect(s.events.map((e) => e.kind)).toEqual(["openCount", "reopened"]);
  });

  it("vote: a required person reviewer with a new vote; vote 0, me and optional ones do not", () => {
    const rv = (id: string, vote: number, isRequired: boolean) => ({
      id,
      displayName: id,
      vote,
      isRequired,
    });
    const base = markOf(
      inputMine([], mine({ reviewers: [rv("a", 0, true), rv("b", 0, false)] })),
      AT,
    );
    const now = mine({
      reviewers: [rv("a", 10, true), rv("b", 10, false), rv(ME2, 10, true), rv("c", 0, true)],
    });
    const s = prEvents(inputMine([], now), base);
    expect(s.events.filter((e) => e.kind === "vote")).toEqual([
      { kind: "vote", votes: [{ name: "a", vote: 10 }] },
    ]);
    // The same vote is not new once marked.
    expect(kinds(inputMine([], now), markOf(inputMine([], now), AT))).toEqual([]);
  });

  describe("reviewers, from the recorded ReviewersUpdate threads (API-PR-12)", () => {
    const turing = (o: object) => ({ id: TURING, displayName: "Donald Turing", vote: 0, ...o });
    const withTuring = (o: object) => mine({ reviewers: [turing({ isRequired: true, ...o })] });
    const base = (pr: PullRequestAnswer) =>
      markOf({ pr, meId: ME2, threads: [] }, "2026-12-15T14:00:00Z");
    const run = (dir: string, before: PullRequestAnswer, after: PullRequestAnswer, me = ME2) =>
      prEvents(
        {
          pr: after,
          meId: me,
          threads: list<PullRequestThread>(`reviewers-update/${dir}/threads.json`),
        },
        base(before),
      ).events.filter((e) => e.kind === "reviewers");

    it("added, removed, declined, required, optional", () => {
      expect(run("added", mine(), withTuring({}))).toEqual([
        { kind: "reviewers", changes: [{ change: "added", name: "Donald Turing" }] },
      ]);
      expect(run("removed", withTuring({}), mine())).toEqual([
        { kind: "reviewers", changes: [{ change: "removed", name: "Donald Turing" }] },
      ]);
      expect(run("declined", withTuring({}), withTuring({ hasDeclined: true }))).toEqual([
        { kind: "reviewers", changes: [{ change: "declined", name: "Donald Turing" }] },
      ]);
      expect(run("required-changed", withTuring({ isRequired: false }), withTuring({}))).toEqual([
        { kind: "reviewers", changes: [{ change: "required", name: "Donald Turing" }] },
      ]);
      expect(run("optional-changed", withTuring({}), withTuring({ isRequired: false }))).toEqual([
        { kind: "reviewers", changes: [{ change: "optional", name: "Donald Turing" }] },
      ]);
    });

    it("an update made by me is not an event", () => {
      expect(run("added", mine(), withTuring({}), TORVALDS)).toEqual([]);
    });

    it("an optional reviewer added does not count", () => {
      expect(run("added", mine(), withTuring({ isRequired: false }))).toEqual([]);
    });

    it("without a thread the list against the record gives the event", () => {
      const s = prEvents({ pr: withTuring({}), meId: ME2, threads: [] }, base(mine()));
      expect(s.events).toEqual([
        { kind: "reviewers", changes: [{ change: "added", name: "Donald Turing" }] },
      ]);
    });
  });

  describe("waiting for reviewers", () => {
    const waits = (threads: PullRequestThread[] | undefined, pr = mine()) =>
      prEvents(inputMine(threads, pr), markOf(inputMine(threads, pr), AT)).states;

    it("scenario 3: every open thread ends with my reply", () => {
      const t = [
        text(1, "active", [
          { id: 1, by: "ana" },
          { id: 2, by: ME2 },
        ]),
      ];
      expect(waits(t)).toEqual(["waitingForReviewers"]);
      expect(waits([...t, text(2, "active", [{ id: 1, by: "bo" }])])).toEqual([]);
    });

    it("no thread open and nobody approved; an approval ends it; no thread at all: none", () => {
      const closed = [text(1, "closed", [{ id: 1, by: "ana" }])];
      expect(waits(closed)).toEqual(["waitingForReviewers"]);
      const approved = mine({ reviewers: [{ id: "a", displayName: "A", vote: 10 }] });
      expect(waits(closed, approved)).toEqual([]);
      expect(waits([])).toEqual([]);
    });

    it("threads unknown: no state, no comment event", () => {
      const base = markOf(inputMine([text(1, "active", [{ id: 1, by: "a" }])]), AT);
      expect(waits(undefined)).toEqual([]);
      expect(prEvents(inputMine(undefined), base).events).toEqual([]);
    });
  });

  it("draft and closed PRs are skipped", () => {
    const base = markOf(inputMine([]), AT);
    const grown = [text(1, "active", [{ id: 1, by: "ana" }])];
    expect(prEvents(inputMine(grown, mine({ isDraft: true })), base)).toEqual({
      events: [],
      states: [],
    });
    expect(prEvents(inputMine(grown, mine({ status: "completed" })), base)).toEqual({
      events: [],
      states: [],
    });
  });

  it("ready: 020's ready state without auto-complete", () => {
    expect(markOf(inputMine([]), AT).ready).toBe(false);
  });
});

describe("a PR I review (FR-004, FR-005, US2)", () => {
  const pushed = () => list<PullRequestThread>("vote-then-push/threads.json");
  const before = () => list<PullRequestThread>("vote-then-push/threads-before-push.json");

  it("scenario 1: the author pushed after my -5: new commits and waiting for my feedback", () => {
    const base = markOf(inputRev(before()), AT);
    const s = prEvents(inputRev(pushed()), base);
    expect(s.events).toEqual([{ kind: "newCommits" }]);
    expect(s.states).toEqual(["waitingForFeedback"]);
  });

  it("no push yet: nothing", () => {
    const base = markOf(inputRev(before()), AT);
    expect(prEvents(inputRev(before()), base)).toEqual({ events: [], states: [] });
  });

  it("the iterations of a push count too, by date", () => {
    const base = markOf(inputRev(before()), AT);
    const it = list<PullRequestIteration>("vote-then-push/iterations.json");
    expect(kinds(inputRev(before(), recordedPr(), it), base)).toEqual(["newCommits"]);
  });

  it("a force push counts although it carries 0 new commits (API-PR-13)", () => {
    const vote = system("VoteUpdate", "2026-12-15T14:44:47Z", ME1);
    const iterations = list<PullRequestIteration>("force-push/after/iterations.json");
    const after = [vote, ...list<PullRequestThread>("force-push/after/threads.json")];
    const base = markOf(inputRev([vote], recordedPr()), "2026-12-15T14:44:48Z");
    expect(kinds(inputRev(after, recordedPr(), iterations), base)).toEqual(["newCommits"]);
  });

  it("scenario 3: no vote and no comment of mine: no commit note", () => {
    const pr = { ...recordedPr(), reviewers: [{ id: ME1, displayName: "Me", vote: 0 }] };
    const threads = [system("RefUpdate", "2026-11-16T03:00:00Z", ME2)];
    const base = markOf(inputRev([], pr), AT);
    expect(prEvents(inputRev(threads, pr), base)).toEqual({ events: [], states: [] });
  });

  it("my later comment or vote ends the wait", () => {
    const base = markOf(inputRev(before()), AT);
    const comment = text(7, "active", [{ id: 1, by: ME1, at: "2026-11-16T03:00:00Z" }]);
    const s = prEvents(inputRev([...pushed(), comment]), base);
    expect(s.events.map((e) => e.kind)).not.toContain("newCommits");
    expect(s.states).not.toContain("waitingForFeedback");
    expect(latestVoteMoment(pushed(), ME1)).toBe("2026-11-16T02:49:14.947Z");
  });

  it("my commit comment alone starts the clock", () => {
    const pr = { ...recordedPr(), reviewers: [{ id: ME1, displayName: "Me", vote: 0 }] };
    const mineThread = text(7, "active", [{ id: 1, by: ME1, at: "2026-11-16T01:00:00Z" }]);
    const push = system("RefUpdate", "2026-11-16T03:00:00Z", ME2);
    const base = markOf(inputRev([mineThread], pr), AT);
    expect(kinds(inputRev([mineThread, push], pr), base)).toEqual(["newCommits"]);
  });

  it("replied: someone wrote after my last comment in a thread of mine (by count of threads)", () => {
    const t = (n: number) => [
      text(1, "active", [{ id: 1, by: ME1 }]),
      text(2, "active", [{ id: 1, by: ME1 }, ...(n > 0 ? [{ id: 2, by: "ana" }] : [])]),
    ];
    const base = markOf(inputRev(t(0)), AT);
    expect(prEvents(inputRev(t(1)), base).events).toEqual([{ kind: "replied", count: 1 }]);
    expect(kinds(inputRev(t(1)), markOf(inputRev(t(1)), AT))).toEqual([]);
  });

  it("scenario 2: a thread of mine left active: resolved", () => {
    const base = markOf(inputRev([text(1, "active", [{ id: 1, by: ME1 }])]), AT);
    const s = prEvents(inputRev([text(1, "fixed", [{ id: 1, by: ME1 }])]), base);
    expect(s.events).toEqual([{ kind: "resolved", count: 1 }]);
  });

  it("waiting for my feedback when every open thread of mine has a later reply", () => {
    const answered = [
      text(1, "active", [
        { id: 1, by: ME1, at: "2026-11-16T01:00:00Z" },
        { id: 2, by: "ana" },
      ]),
    ];
    const pr = { ...recordedPr(), reviewers: [{ id: ME1, displayName: "Me", vote: 0 }] };
    const s = prEvents(inputRev(answered, pr), markOf(inputRev(answered, pr), AT));
    expect(s.states).toEqual(["waitingForFeedback"]);
    const open = [...answered, text(2, "active", [{ id: 1, by: ME1, at: "2026-11-16T01:00:00Z" }])];
    expect(prEvents(inputRev(open, pr), markOf(inputRev(open, pr), AT)).states).toEqual([]);
  });

  it("only PRs 020 shows: not with my vote 10, 5 or -10, not declined, not mine, not draft", () => {
    const base = markOf(inputRev(before()), AT);
    const withVote = (vote: number, o: object = {}) => ({
      ...recordedPr(),
      reviewers: [{ id: ME1, displayName: "Me", vote, ...o }],
    });
    for (const pr of [
      withVote(10),
      withVote(5),
      withVote(-10),
      withVote(-5, { hasDeclined: true }),
    ])
      expect(prEvents(inputRev(pushed(), pr), base)).toEqual({ events: [], states: [] });
    expect(prEvents(inputRev(pushed(), { ...recordedPr(), isDraft: true }), base).events).toEqual(
      [],
    );
    expect(prEvents(inputRev(pushed(), withVote(-5)), base).events).toEqual([
      { kind: "newCommits" },
    ]);
  });

  it("threads unknown: the list's source commit differing from the record gives the event", () => {
    const pr = (c: string) => ({ ...recordedPr(), lastMergeSourceCommit: { commitId: c } });
    const base = markOf(inputRev(undefined, pr("aaa")), AT);
    expect(kinds(inputRev(undefined, pr("aaa")), base)).toEqual([]);
    expect(kinds(inputRev(undefined, pr("bbb")), base)).toEqual(["newCommits"]);
    const none = { ...pr("bbb"), reviewers: [{ id: ME1, displayName: "Me", vote: 0 }] };
    expect(kinds(inputRev(undefined, none), base)).toEqual([]);
  });

  it("first poll: no event, the state holds", () => {
    const s = prEvents(inputRev(pushed()), undefined);
    expect(s.events).toEqual([]);
    expect(s.states).toEqual(["waitingForFeedback"]);
  });
});

describe("myComments", () => {
  it("counts my open text threads; unknown threads or none open: undefined", () => {
    const t = [
      text(1, "active", [{ id: 1, by: ME1 }]),
      text(2, "closed", [{ id: 1, by: ME1 }]),
      text(3, "active", [{ id: 1, by: "ana" }]),
    ];
    expect(myComments(t, ME1)).toEqual({ open: 1 });
    expect(myComments(undefined, ME1)).toBeUndefined();
    expect(myComments([t[1]!], ME1)).toBeUndefined();
  });
});
