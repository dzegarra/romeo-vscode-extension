import { describe, expect, it } from "vitest";
import type { PolicyEvaluation } from "../answers";
import { MIN_REVIEWERS_POLICY } from "../pullRequests/status";
import {
  autoCompleteWarnings,
  plainDescription,
  prWarnings,
  reviewerNote,
  ruleWarnings,
  splitRuleResult,
  type PrWarningInput,
} from "./prWarnings";
import type { PullRequestRules } from "./settings";

const OFF: PullRequestRules = {
  titlePattern: undefined,
  titlePatternText: "",
  minDescriptionLength: 0,
  minRequiredReviewers: 0,
  requireLinkedWorkItem: false,
  autoCompleteNoBugTransition: false,
  autoCompleteDeleteBranch: false,
  maxOpenDays: 0,
  maxFilesChanged: 0,
  requiredChanges: [],
};
const rules = (patch: Partial<PullRequestRules>): PullRequestRules => ({ ...OFF, ...patch });

const pr = (patch: Partial<PrWarningInput> = {}): PrWarningInput => ({
  status: "active",
  isDraft: false,
  title: "[12] Feature: do it",
  description: "A long enough description of the changes",
  authorId: "me",
  reviewers: [],
  autoComplete: false,
  ...patch,
});
const required = (id: string) => ({ id, isRequired: true });
const policy = (min: number): PolicyEvaluation => ({
  evaluationId: "e",
  status: "queued",
  configuration: {
    isEnabled: true,
    isBlocking: true,
    type: { id: MIN_REVIEWERS_POLICY },
    settings: { minimumApproverCount: min },
  },
});

describe("plainDescription", () => {
  it("drops markdown syntax and whitespace", () => {
    expect(plainDescription("# A [link](http://x.y) **b**\n")).toBe("Alinkb");
    expect(plainDescription(undefined)).toBe("");
  });
});

describe("ruleWarnings (PR-WARN-5..9)", () => {
  it("is silent with every rule off", () => {
    expect(ruleWarnings(pr({ title: "", description: "" }), OFF)).toEqual([]);
  });
  it("names the title pattern", () => {
    const r = rules({ titlePattern: /^\[\d+\]/i, titlePatternText: "^\\[\\d+\\]" });
    expect(ruleWarnings(pr({ title: "no ids" }), r)).toEqual([
      {
        rule: "titlePattern",
        text: "The title does not match (team rule: ^\\[\\d+\\])",
        severity: "warning",
        concern: "pr",
      },
    ]);
    expect(ruleWarnings(pr(), r)).toEqual([]);
  });
  it("asks for a description of the minimum length, worded for the author or the reviewer", () => {
    const r = rules({ minDescriptionLength: 10 });
    const short = pr({ description: "short" });
    expect(ruleWarnings(short, r)[0]?.text).toBe(
      "Add a description of the changes (team rule: at least 10 characters)",
    );
    expect(ruleWarnings(short, r, true)[0]?.text).toBe(
      "No description of the changes (team rule: at least 10 characters)",
    );
    expect(ruleWarnings(pr(), r)).toEqual([]);
  });
  it("counts the required reviewers, not the author, the declined nor a group", () => {
    const r = rules({ minRequiredReviewers: 2 });
    expect(ruleWarnings(pr({ reviewers: [required("a")] }), r)[0]?.text).toBe(
      "Add 1 more required reviewer (team rule: at least 2)",
    );
    expect(ruleWarnings(pr({ reviewers: [required("a")] }), r)[0]?.rule).toBe(
      "minRequiredReviewers",
    );
    expect(ruleWarnings(pr({ reviewers: [required("a")] }), r, true)[0]?.text).toBe(
      "1 required reviewer missing (team rule: at least 2)",
    );
    expect(ruleWarnings(pr({ reviewers: [] }), r)[0]?.text).toBe(
      "Add 2 more required reviewers (team rule: at least 2)",
    );
    const bad = [
      required("me"),
      { ...required("b"), hasDeclined: true },
      { ...required("g"), isContainer: true },
    ];
    expect(ruleWarnings(pr({ reviewers: bad }), r)[0]?.text).toContain("Add 2 more");
    expect(ruleWarnings(pr({ reviewers: [required("a"), required("b")] }), r)).toEqual([]);
  });
  it("needs a requirement or a bug linked, silent until the links and their levels are read", () => {
    const r = rules({ requireLinkedWorkItem: true });
    expect(ruleWarnings(pr(), r)).toEqual([]);
    expect(ruleWarnings(pr({ linked: [] }), r)[0]?.text).toBe(
      "Link the requirement or bug of this PR (team rule)",
    );
    expect(ruleWarnings(pr({ linked: ["other"] }), r, true)[0]?.text).toBe(
      "No requirement or bug linked (team rule)",
    );
    expect(ruleWarnings(pr({ linked: ["other", undefined] }), r)).toEqual([]);
    expect(ruleWarnings(pr({ linked: ["requirement"] }), r)).toEqual([]);
    expect(ruleWarnings(pr({ linked: ["bug"] }), r)).toEqual([]);
  });
  it("never for a draft or a PR that is not active", () => {
    const r = rules({ minDescriptionLength: 10 });
    expect(ruleWarnings(pr({ isDraft: true, description: "" }), r)).toEqual([]);
    expect(ruleWarnings(pr({ status: "completed", description: "" }), r)).toEqual([]);
  });
});

describe("branch policy reviewers (FR-013), on by default", () => {
  it("warns with every PR rule off", () => {
    const w = ruleWarnings(
      pr({ reviewers: [{ id: "a", isRequired: false }], evaluations: [policy(2)] }),
      OFF,
    );
    expect(w.map((x) => x.text)).toEqual([
      "Add 1 more reviewer (branch policy: at least 2 approvals)",
    ]);
    expect(w.map((x) => x.rule)).toEqual(["branchPolicyReviewers"]);
    expect(
      ruleWarnings(pr({ reviewers: [], evaluations: [policy(2)] }), OFF, true).map((x) => x.text),
    ).toEqual(["2 reviewers missing (branch policy: at least 2 approvals)"]);
    expect(
      ruleWarnings(pr({ reviewers: [], evaluations: [policy(1)] }), OFF).map((x) => x.text),
    ).toEqual(["Add 1 more reviewer (branch policy: at least 1 approval)"]);
  });
  it("is silent with the policy met or the evaluations unread", () => {
    const two = [
      { id: "a", isRequired: false },
      { id: "b", isRequired: false },
    ];
    expect(ruleWarnings(pr({ reviewers: two, evaluations: [policy(2)] }), OFF)).toEqual([]);
    expect(ruleWarnings(pr({ reviewers: [] }), OFF)).toEqual([]);
  });
  it("says one message with the larger shortfall when the team rule is short too", () => {
    const r = rules({ minRequiredReviewers: 2 });
    // rule short by 1, policy short by 2: the policy's message
    const policyBigger = pr({ reviewers: [required("a")], evaluations: [policy(3)] });
    expect(ruleWarnings(policyBigger, r).map((x) => x.text)).toEqual([
      "Add 2 more reviewers (branch policy: at least 3 approvals)",
    ]);
    // rule short by 2, policy short by 1: the rule's
    const ruleBigger = pr({
      reviewers: [{ id: "a", isRequired: false }],
      evaluations: [policy(2)],
    });
    expect(ruleWarnings(ruleBigger, r).map((x) => x.text)).toEqual([
      "Add 2 more required reviewers (team rule: at least 2)",
    ]);
  });
});

describe("autoCompleteWarnings (PR-WARN-3, 4)", () => {
  const on = rules({ autoCompleteNoBugTransition: true, autoCompleteDeleteBranch: true });
  const set = (patch: Partial<PrWarningInput>) => pr({ autoComplete: true, ...patch });
  it("is silent while auto-complete is not set", () => {
    expect(
      autoCompleteWarnings(
        pr({ linked: ["bug"], completionOptions: { transitionWorkItems: true } }),
        on,
      ),
    ).toEqual([]);
  });
  it("is an error when it would complete a linked bug, a warning when it keeps the branch", () => {
    const w = autoCompleteWarnings(
      set({
        linked: ["bug"],
        completionOptions: { transitionWorkItems: true, deleteSourceBranch: true },
      }),
      on,
    );
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ severity: "error", concern: "merge" });
    const keep = autoCompleteWarnings(
      set({ completionOptions: { deleteSourceBranch: false } }),
      on,
    );
    expect(keep).toEqual([
      {
        rule: "autoCompleteDeleteBranch",
        text: "Auto-complete will not delete the branch (team rule: delete branches after merging)",
        severity: "warning",
        concern: "merge",
      },
    ]);
  });
  it("is silent about the bug until the links are read", () => {
    const w = autoCompleteWarnings(
      set({ completionOptions: { transitionWorkItems: true, deleteSourceBranch: true } }),
      on,
    );
    expect(w).toEqual([]);
  });
  it("is silent with the rules off", () => {
    expect(autoCompleteWarnings(set({ linked: ["bug"], completionOptions: {} }), OFF)).toEqual([]);
  });
});

describe("prWarnings and reviewerNote", () => {
  const all = rules({ minDescriptionLength: 10, autoCompleteNoBugTransition: true });
  const input = pr({
    description: "",
    autoComplete: true,
    linked: ["bug"],
    completionOptions: { transitionWorkItems: true },
  });
  it("lists the error first", () => {
    expect(prWarnings(input, all).map((w) => w.severity)).toEqual(["error", "warning"]);
  });
  it("words the rules for a reviewer, without the error", () => {
    expect(reviewerNote(input, all)).toEqual([
      {
        rule: "minDescriptionLength",
        text: "No description of the changes (team rule: at least 10 characters)",
      },
    ]);
    expect(reviewerNote(pr({ status: "completed" }), all)).toEqual([]);
  });
});

describe("splitRuleResult (054/FR-004)", () => {
  const w = (rule: "titlePattern" | "requiredChanges", subject?: string) => ({
    rule,
    ...(subject ? { subject } : {}),
    text: `${rule} ${subject ?? ""}`,
    severity: "warning" as const,
    concern: "pr" as const,
  });
  const keyOf = (l: { rule: string; subject?: string }) => `p|pr|7|${l.rule}|${l.subject ?? ""}`;
  const snooze = (rule: string, end: number, subject?: string) => ({
    project: "p",
    kind: "pr" as const,
    id: 7,
    rule,
    ...(subject ? { subject } : {}),
    end,
  });

  it("moves the snoozed warnings and note lines to `snoozed`, soonest end first", () => {
    const r = {
      warnings: [w("titlePattern"), w("requiredChanges", "a"), w("requiredChanges", "b")],
      reviewerNote: [{ rule: "titlePattern" as const, text: "note" }],
    };
    const out = splitRuleResult(
      r,
      keyOf,
      [snooze("requiredChanges", 300, "b"), snooze("titlePattern", 200)],
      100,
    );
    expect(out.warnings.map((x) => x.subject)).toEqual(["a"]);
    expect(out.reviewerNote).toEqual([]);
    expect(out.snoozed?.map((x) => [x.rule, x.end])).toEqual([
      ["titlePattern", 200],
      ["titlePattern", 200],
      ["requiredChanges", 300],
    ]);
  });

  it("an ended snooze or another subject leaves the line active", () => {
    const r = { warnings: [w("requiredChanges", "a")] };
    const out = splitRuleResult(
      r,
      keyOf,
      [snooze("requiredChanges", 50, "a"), snooze("requiredChanges", 300, "b")],
      100,
    );
    expect(out).toEqual(r);
  });
});
