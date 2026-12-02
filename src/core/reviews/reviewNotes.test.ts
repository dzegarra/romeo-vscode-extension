import { describe, expect, it } from "vitest";
import { prByBranch, recordedEvaluations } from "../../../test/support/pullRequestFixtures";
import type { PolicyEvaluation, PullRequestAnswer, PullRequestThread } from "../answers";
import {
  BUILD_POLICY,
  MERGE_STRATEGY_POLICY,
  MIN_REVIEWERS_POLICY,
  REQUIRED_REVIEWERS_POLICY,
} from "../pullRequests/status";
import { approvalCompletes, autoCompleteNote, myComments, workItemsToVerify } from "./reviewNotes";

const ME = "me";
const pr = (extra: Partial<PullRequestAnswer> = {}): PullRequestAnswer =>
  ({
    pullRequestId: 1,
    title: "t",
    status: "active",
    createdBy: { id: "author", displayName: "Author" },
    creationDate: "2026-11-10T10:00:00Z",
    sourceRefName: "refs/heads/a",
    targetRefName: "refs/heads/main",
    repository: { id: "r", name: "repo" },
    reviewers: [
      { id: ME, displayName: "Me", vote: 0, isRequired: true },
      { id: "u2", displayName: "User 2", vote: 0 },
    ],
    ...extra,
  }) as PullRequestAnswer;
const ev = (type: string, status: string, extra: object = {}): PolicyEvaluation => ({
  evaluationId: type + status,
  status,
  configuration: { isEnabled: true, isBlocking: true, type: { id: type }, ...extra },
});
const required = ev(REQUIRED_REVIEWERS_POLICY, "rejected");

describe("approvalCompletes (020 FR-007)", () => {
  it("Independent Test: only the required reviewers policy fails and only I am pending", () => {
    expect(approvalCompletes(pr(), [required, ev(BUILD_POLICY, "approved")], ME)).toBe(true);
  });
  it("scenario 1: the build policy fails too", () => {
    expect(approvalCompletes(pr(), [required, ev(BUILD_POLICY, "rejected")], ME)).toBe(false);
  });
  it("scenario 2: a required group has not voted", () => {
    const group = { id: "g", displayName: "Group", vote: 0, isRequired: true, isContainer: true };
    const p = pr({ reviewers: [...pr().reviewers!, group] });
    expect(approvalCompletes(p, [required], ME)).toBe(false);
  });
  it("another required person pending: false", () => {
    const p = pr({
      reviewers: [...pr().reviewers!, { id: "u3", displayName: "U3", vote: 0, isRequired: true }],
    });
    expect(approvalCompletes(p, [required], ME)).toBe(false);
  });
  it("unknown evaluations: false", () => {
    expect(approvalCompletes(pr(), undefined, ME)).toBe(false);
  });
  it("a rejected merge strategy is ignored; alone it does not count", () => {
    const merge = ev(MERGE_STRATEGY_POLICY, "rejected");
    expect(approvalCompletes(pr(), [required, merge], ME)).toBe(true);
    expect(approvalCompletes(pr(), [merge], ME)).toBe(false);
  });
  it("minimum reviewers lacking one approval: true; lacking two: false", () => {
    const min = (n: number) =>
      ev(MIN_REVIEWERS_POLICY, "queued", { settings: { minimumApproverCount: n } });
    const one = pr({ reviewers: [{ id: "u2", displayName: "U2", vote: 10 }, ...pr().reviewers!] });
    expect(approvalCompletes(one, [min(2)], ME)).toBe(true);
    expect(approvalCompletes(pr(), [min(2)], ME)).toBe(false);
    expect(approvalCompletes(pr(), [min(1)], ME)).toBe(true);
  });
  it("the author's vote counts only when the policy says so", () => {
    const withAuthor = pr({
      reviewers: [{ id: "author", displayName: "A", vote: 10 }, ...pr().reviewers!],
    });
    const min = (creatorVoteCounts: boolean) =>
      ev(MIN_REVIEWERS_POLICY, "queued", {
        settings: { minimumApproverCount: 2, creatorVoteCounts },
      });
    expect(approvalCompletes(withAuthor, [min(true)], ME)).toBe(true);
    expect(approvalCompletes(withAuthor, [min(false)], ME)).toBe(false);
  });
  it("broken, disabled, non-blocking and satisfied policies", () => {
    expect(approvalCompletes(pr(), [required, ev(MIN_REVIEWERS_POLICY, "broken")], ME)).toBe(false);
    const off = ev(BUILD_POLICY, "rejected", { isEnabled: false });
    const soft = ev(BUILD_POLICY, "rejected", { isBlocking: false });
    expect(approvalCompletes(pr(), [required, off, soft], ME)).toBe(true);
    expect(approvalCompletes(pr(), [ev(REQUIRED_REVIEWERS_POLICY, "approved")], ME)).toBe(false);
  });
  it("not me, declined, already voted, group, draft, conflicts, not active", () => {
    const e = [required];
    expect(approvalCompletes(pr(), e, "nobody")).toBe(false);
    const mine = (r: object) =>
      pr({ reviewers: [{ id: ME, displayName: "Me", vote: 0, isRequired: true, ...r }] });
    expect(approvalCompletes(mine({ hasDeclined: true }), e, ME)).toBe(false);
    expect(approvalCompletes(mine({ vote: 5 }), e, ME)).toBe(false);
    expect(approvalCompletes(mine({ isContainer: true }), e, ME)).toBe(false);
    expect(approvalCompletes(pr({ isDraft: true }), e, ME)).toBe(false);
    expect(approvalCompletes(pr({ mergeStatus: "conflicts" }), e, ME)).toBe(false);
    expect(approvalCompletes(pr({ status: "completed" }), e, ME)).toBe(false);
  });
  it("on the recorded PRs of the four processes: a rejected build blocks, an approved one does not", () => {
    for (const slug of ["basic", "agile", "scrum", "cmmi"] as const) {
      const p = prByBranch(slug, "-ci-fail");
      const evals = recordedEvaluations(slug, p.pullRequestId);
      const me = { id: ME, displayName: "Me", vote: 0, isRequired: true };
      const isBuild = (e: PolicyEvaluation) => e.configuration.type.id === BUILD_POLICY;
      // The recording really holds the failed build the test is about, and a reviewers policy beside it.
      expect(
        evals.some((e) => isBuild(e) && e.configuration.isBlocking && e.status === "rejected"),
      ).toBe(true);
      expect(evals.some((e) => e.configuration.type.id === MIN_REVIEWERS_POLICY)).toBe(true);
      expect(approvalCompletes({ ...p, reviewers: [me] }, evals, ME)).toBe(false);
      // The same answers with the builds passing: only the reviewers policy lacks me, so it completes.
      const passing = evals.map((e) => (isBuild(e) ? { ...e, status: "approved" } : e));
      expect(approvalCompletes({ ...p, reviewers: [me] }, passing, ME)).toBe(true);
    }
  });
});

describe("myComments (020 FR-007)", () => {
  const thread = (
    status: string | undefined,
    authors: string[],
    extra: object = {},
  ): PullRequestThread => ({
    id: 1,
    ...(status ? { status } : {}),
    comments: authors.map((id) => ({ commentType: "text", author: { id }, ...extra })),
  });
  it("counts my open threads and whether someone answered after my last comment", () => {
    expect(myComments([thread("active", [ME]), thread("pending", [ME])], ME)).toEqual({
      open: 2,
      answered: false,
    });
    expect(myComments([thread("active", [ME, "u2"])], ME)).toEqual({ open: 1, answered: true });
    expect(myComments([thread("active", [ME, "u2", ME])], ME)).toEqual({
      open: 1,
      answered: false,
    });
  });
  it("ignores closed threads, other people's threads and system or deleted ones", () => {
    expect(myComments([thread("fixed", [ME]), thread("active", ["u2", ME])], ME)).toBeUndefined();
    const system = {
      id: 2,
      status: "active",
      comments: [{ commentType: "system", author: { id: ME } }],
    };
    expect(myComments([system], ME)).toBeUndefined();
    expect(myComments([thread("active", [ME], { isDeleted: true })], ME)).toBeUndefined();
  });
  it("unknown threads: undefined; unknown status counts as open", () => {
    expect(myComments(undefined, ME)).toBeUndefined();
    expect(myComments([thread(undefined, [ME])], ME)).toEqual({ open: 1, answered: false });
  });
});

describe("workItemsToVerify (020 FR-008)", () => {
  const types: Record<number, string> = { 1: "req", 2: "bug", 3: "task", 4: "req" };
  const set = new Set(["req", "bug"]);
  it("keeps requirement and bug types, once each, sorted; unknown types are left out", () => {
    expect(workItemsToVerify([4, 3, 1, 2, 1, 9], (id) => types[id], set)).toEqual([1, 2, 4]);
    expect(workItemsToVerify([], () => undefined, set)).toEqual([]);
  });
});

describe("autoCompleteNote", () => {
  it("only an active PR with auto-complete set", () => {
    expect(autoCompleteNote({ status: "active", autoComplete: true })).toBe(true);
    expect(autoCompleteNote({ status: "active", autoComplete: false })).toBe(false);
    expect(autoCompleteNote({ status: "completed", autoComplete: true })).toBe(false);
  });
});
