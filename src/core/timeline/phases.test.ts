import { describe, expect, it } from "vitest";
import { buildAxis } from "./axis";
import {
  isRestMark,
  marksAtRest,
  pullRequestPhases,
  type PhaseFacts,
  type PhaseThread,
} from "./phases";

const byText = (a: string | undefined, b: string | undefined): number =>
  (a ?? "").localeCompare(b ?? "");
const at = (d: number, h = 10): number => new Date(2026, 10, d, h).getTime();
const iso = (d: number, h = 10): string => new Date(at(d, h)).toISOString();
const axis = buildAxis({
  iterations: [{ id: "a", name: "S", start: "2026-11-09", finish: "2026-11-20" }],
  workingDays: [1, 2, 3, 4, 5],
  now: new Date(2026, 10, 18, 12),
  showWeekends: false,
})!;
const days = axis.days;
const pos = (ms: number): number => {
  const i = days.findIndex((d) => ms < d.endMs);
  return i < 0
    ? days.length
    : i + Math.max(0, (ms - days[i]!.startMs) / (days[i]!.endMs - days[i]!.startMs));
};

const thread = (
  when: string,
  props: Record<string, string>,
  extra: Partial<PhaseThread> = {},
): PhaseThread => ({
  id: 1,
  publishedDate: when,
  properties: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, { $value: v }])),
  comments: [{ commentType: "system", content: "" }],
  ...extra,
});
const vote = (d: number, who: string, v: number): PhaseThread =>
  thread(
    iso(d),
    {
      CodeReviewThreadType: "VoteUpdate",
      CodeReviewVoteResult: String(v),
      CodeReviewVotedByIdentity: "k",
    },
    { identities: { k: { displayName: who } } },
  );
const published = (d: number): PhaseThread =>
  thread(iso(d), {
    CodeReviewThreadType: "IsDraftUpdate",
    CodeReviewIsDraftNowSet: "0",
  });

const base: PhaseFacts = {
  id: 7,
  status: "active",
  created: at(10),
  isDraft: false,
  author: "Ana Author",
  reviewers: [{ name: "Bo Reviewer", isRequired: true }],
  conflicts: false,
  now: at(18, 12),
};
const run = (d0: number, d1: number, result: string) => ({
  queueTime: iso(d0),
  startTime: iso(d0),
  finishTime: iso(d1),
  status: "completed",
  result,
  definition: { id: 1, name: "CI" },
});

describe("pullRequestPhases", () => {
  it("draws Implementation, Draft, Review, Ready to merge and the merge", () => {
    const r = pullRequestPhases(
      {
        ...base,
        status: "completed",
        closed: at(17),
        implementation: { at: at(9), approximate: false },
        threads: [published(11), vote(13, "Bo Reviewer", 10)],
        builds: [run(11, 11, "succeeded")],
      },
      days,
    );
    expect(r.spans.map((s) => s.label.toLowerCase())).toEqual([
      "implementation",
      "draft",
      "review",
      "ready to merge",
    ]);
    expect(r.spans.map((s) => s.phase)).toEqual(["implementation", "draft", "review", "ready"]);
    expect(r.spans[0]).toMatchObject({ from: pos(at(9)), to: pos(at(10)) });
    expect(r.spans[1]).toMatchObject({ from: pos(at(10)), to: pos(at(11)) });
    expect(r.spans[3]).toMatchObject({ from: pos(at(13)), to: pos(at(17)) });
    expect(r.spans.every((s) => !s.approximate)).toBe(true);
    expect(r.outcome).toBeUndefined();
    expect(r.spans[3]).toMatchObject({ start: at(13), end: at(17) });
    expect(r.marks.find((m) => m.kind === "finish")).toMatchObject({
      tone: "ok",
      at: pos(at(17)),
    });
  });

  it("a failed CI run or a blocking vote keeps the PR in review and says what the merge needs", () => {
    const failed = pullRequestPhases(
      {
        ...base,
        threads: [published(10), vote(11, "Bo Reviewer", 10)],
        builds: [run(10, 10, "succeeded"), run(12, 12, "failed")],
      },
      days,
    );
    expect(failed.spans.map((s) => s.phase)).toEqual(["review", "ready", "review"]);
    expect(failed.outcome).toMatchObject({ text: "CI failed", tone: "bad" });
    const waiting = pullRequestPhases({ ...base, threads: [vote(11, "Bo Reviewer", -5)] }, days);
    expect(waiting.outcome).toEqual({
      text: "Bo Reviewer waits for the author",
      tone: "bad",
    });
    expect(pullRequestPhases({ ...base, threads: [] }, days).outcome?.text).toBe(
      "needs 1 approval",
    );
    expect(
      pullRequestPhases({ ...base, threads: [vote(11, "Bo Reviewer", 10)] }, days).outcome,
    ).toEqual({
      text: "ready to merge",
      tone: "ok",
    });
  });

  it("a new push restarts CI: ready goes back to review until the build is green", () => {
    const r = pullRequestPhases(
      {
        ...base,
        threads: [vote(11, "Bo Reviewer", 10)],
        iterations: [{ createdDate: iso(12), reason: "push" }],
        builds: [run(10, 10, "succeeded")],
      },
      days,
    );
    expect(r.spans.map((s) => s.phase)).toEqual(["review", "ready", "review"]);
  });

  it("draws the unknown approximate and never guesses", () => {
    const open = pullRequestPhases({ ...base, published: at(12) }, days);
    expect(open.spans.map((s) => [s.phase, s.approximate])).toEqual([
      ["draft", undefined],
      ["review", true],
    ]);
    const merged = pullRequestPhases(
      { ...base, status: "completed", closed: at(17), readySince: at(15) },
      days,
    );
    expect(merged.spans.map((s) => [s.phase, s.approximate])).toEqual([
      ["review", true],
      ["ready", true],
    ]);
    const noBuilds = pullRequestPhases({ ...base, threads: [] }, days);
    expect(noBuilds.spans[0]?.approximate).toBe(true);
    expect(pullRequestPhases({ ...base, isDraft: true }, days).spans.map((s) => s.phase)).toEqual([
      "draft",
    ]);
  });

  it("does not draw an abandoned PR", () => {
    expect(pullRequestPhases({ ...base, status: "abandoned", closed: at(15) }, days)).toEqual({
      spans: [],
      marks: [],
    });
  });

  it("marks pushes, CI, reviewers, votes, comments, auto-complete and conflicts", () => {
    const r = pullRequestPhases(
      {
        ...base,
        conflicts: true,
        iterations: [
          { createdDate: iso(10), reason: "create" },
          { createdDate: iso(12), reason: "push" },
        ],
        builds: [run(12, 12, "failed"), run(13, 13, "succeeded")],
        threads: [
          thread(
            iso(11),
            {
              CodeReviewThreadType: "ReviewersUpdate",
              CodeReviewReviewersUpdatedNumAdded: "2",
              CodeReviewReviewersUpdatedAddedIdentity: "k",
            },
            { identities: { k: { displayName: "Bo Reviewer" } } },
          ),
          vote(13, "Bo Reviewer", 10),
          thread(iso(14), {
            CodeReviewThreadType: "AutoCompleteUpdate",
            CodeReviewAutoCompleteNowSet: "1",
          }),
          {
            id: 9,
            publishedDate: iso(15),
            comments: [
              {
                commentType: "text",
                content: "hi",
                author: { displayName: "Bo" },
              },
            ],
          },
        ],
      },
      days,
    );
    const kinds = r.marks.map((m) => m.kind).sort(byText);
    expect(kinds).toEqual(
      ["autoComplete", "ci", "ci", "comment", "conflict", "push", "reviewer", "vote"].sort(byText),
    );
    const ci = r.marks.filter((m) => m.kind === "ci");
    expect(ci.map((m) => m.tone).sort(byText)).toEqual(["bad", "ok"]);
    expect(r.marks.find((m) => m.kind === "vote")).toMatchObject({
      tone: "ok",
      person: expect.any(String),
    });
    expect(r.marks.find((m) => m.kind === "reviewer")).toMatchObject({
      count: 2,
    });
    // rest / hover split: only the failed CI and the conflicts show at rest
    expect(
      marksAtRest(r.marks)
        .map((m) => m.kind)
        .sort(byText),
    ).toEqual(["ci", "conflict"]);
    expect(isRestMark({ kind: "ci", tone: "ok" })).toBe(false);
    expect(isRestMark({ kind: "finish" })).toBe(true);
  });

  it("a vote mark carries the key of the identity the thread names (the first one when marks merge), never one made from the name (016)", () => {
    const keyed = (d: number, who: string, v: number, descriptor?: string): PhaseThread =>
      thread(
        iso(d),
        {
          CodeReviewThreadType: "VoteUpdate",
          CodeReviewVoteResult: String(v),
          CodeReviewVotedByIdentity: "k",
        },
        { identities: { k: { displayName: who, ...(descriptor ? { descriptor } : {}) } } },
      );
    const r = pullRequestPhases(
      {
        ...base,
        threads: [
          keyed(12, "Ana", 10, "aad.one"),
          keyed(12, "Ana", 10, "aad.two"),
          keyed(13, "Bo", 10),
          thread(
            iso(11),
            {
              CodeReviewThreadType: "ReviewersUpdate",
              CodeReviewReviewersUpdatedNumAdded: "1",
              CodeReviewReviewersUpdatedAddedIdentity: "k",
            },
            { identities: { k: { displayName: "Cy", descriptor: "aad.cy" } } },
          ),
        ],
      },
      days,
    );
    const votes = r.marks.filter((m) => m.kind === "vote");
    // Two people of one name, one day, one tone: one mark, as before, with the first one's key.
    const anas = votes.filter((m) => m.person === "Ana");
    expect(anas).toHaveLength(1);
    expect(anas[0]).toMatchObject({ personKey: "aad.one", count: 2 });
    expect(votes.find((m) => m.person === "Bo")).not.toHaveProperty("personKey");
    expect(r.marks.find((m) => m.kind === "reviewer")).toMatchObject({
      person: "Cy",
      personKey: "aad.cy",
    });
  });

  it("groups marks of the same kind on the same day with a count", () => {
    const r = pullRequestPhases(
      {
        ...base,
        threads: [
          {
            id: 1,
            publishedDate: iso(12, 9),
            comments: [{ commentType: "text", author: { displayName: "A" } }],
          },
          {
            id: 2,
            publishedDate: iso(12, 11),
            comments: [{ commentType: "text", author: { displayName: "B" } }],
          },
        ],
      },
      days,
    );
    const comments = r.marks.filter((m) => m.kind === "comment");
    expect(comments).toHaveLength(1);
    expect(comments[0]).toMatchObject({ count: 2 });
    expect(comments[0]?.tooltip).toHaveLength(2);
  });

  it("falls back to the votes of anybody but the author when no required reviewer voted", () => {
    const r = pullRequestPhases(
      { ...base, reviewers: [], threads: [vote(11, "Cy Other", 10)] },
      days,
    );
    expect(r.outcome?.text).toBe("ready to merge");
    const own = pullRequestPhases(
      { ...base, reviewers: [], threads: [vote(11, "Ana Author", 10)] },
      days,
    );
    expect(own.outcome?.text).toBe("needs 1 approval");
  });
});
