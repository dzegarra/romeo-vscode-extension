// The PR warnings of the team rules (025 FR-006, FR-013; ported from the old project's
// myPullRequestWarnings.ts ruleWarnings and autoCompleteWarnings, PR-WARN-3..9, and reviewerTeamRules,
// REVIEW-CARD-2). Pure: the store gives what it holds. A rule whose input is not read is silent
// (scenario 2.4): the linked work items stay unread until the links are, and the auto-complete rules
// only run while auto-complete is set. No type, state or process name: categories only.

import type { PolicyEvaluation } from "../answers";
import { policyShortfall, type PolicyReviewer } from "./policyReviewers";
import type { PullRequestRules } from "./settings";
import { splitSnoozed, type Snooze } from "./snooze";

/** The rule a warning comes from (the snooze key, 054/FR-002); the team rule of each setting, or FR-013's branch policy. */
export type PrRuleId =
  | "titlePattern"
  | "minDescriptionLength"
  | "minRequiredReviewers"
  | "branchPolicyReviewers"
  | "requireLinkedWorkItem"
  | "requiredChanges"
  | "autoCompleteNoBugTransition"
  | "autoCompleteDeleteBranch";

export interface PrWarning {
  rule: PrRuleId;
  /** What the warning is about when its rule names one (a required-changes entry: its name). */
  subject?: string;
  text: string;
  /** "error": it breaks a rule only someone else may act on; "warning": a team convention. */
  severity: "error" | "warning";
  /** The station it lights: the PR itself, or its merge (auto-complete). */
  concern: "pr" | "merge";
  /** A fix the card offers as a button (story 4). */
  action?: { addLabel: string };
}

/** The level of a linked item: a requirement or a bug (by its category), any other; undefined: its type is not read. */
export type LinkedKind = "requirement" | "bug" | "other";

export interface PrWarningInput {
  status: "active" | "completed" | "abandoned";
  isDraft: boolean;
  title: string;
  description?: string;
  authorId: string;
  /** The reviewers as the answer lists them, groups included. */
  reviewers: readonly (PolicyReviewer & { isRequired: boolean })[];
  autoComplete: boolean;
  completionOptions?: { deleteSourceBranch?: boolean; transitionWorkItems?: boolean };
  /** One entry per linked item; undefined: the links are not read. */
  linked?: readonly (LinkedKind | undefined)[];
  /** The policy evaluations; undefined: not read. */
  evaluations?: readonly PolicyEvaluation[];
}

/** Text of a markdown description without its syntax (link targets, markers) nor whitespace. */
export function plainDescription(markdown: string | undefined): string {
  return (markdown ?? "")
    .replace(/\]\([^)]*\)/g, "")
    .replace(/[#*_`>\-[\]()!~|]/g, "")
    .replace(/\s+/g, "");
}

/** Reviewers who must approve: people marked as required, not the author nor those who declined. */
function countRequired(i: PrWarningInput): number {
  return i.reviewers.filter(
    (r) => r.isRequired && r.isContainer !== true && r.hasDeclined !== true && r.id !== i.authorId,
  ).length;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** One message for the reviewers: the larger shortfall of the team rule and the branch policy (FR-013). */
function reviewerWarning(
  i: PrWarningInput,
  rules: PullRequestRules,
  forReviewer: boolean,
): PrWarning | undefined {
  const required = rules.minRequiredReviewers;
  const ruleMissing = required > 0 ? required - countRequired(i) : 0;
  const policy = policyShortfall({
    authorId: i.authorId,
    reviewers: i.reviewers,
    evaluations: i.evaluations,
  });
  if (ruleMissing <= 0 && !policy) return undefined;
  const usePolicy = policy !== undefined && policy.missing > ruleMissing;
  const text = usePolicy
    ? forReviewer
      ? `${plural(policy.missing, "reviewer")} missing (branch policy: at least ${plural(policy.min, "approval")})`
      : `Add ${policy.missing} more ${policy.missing === 1 ? "reviewer" : "reviewers"} (branch policy: at least ${plural(policy.min, "approval")})`
    : forReviewer
      ? `${plural(ruleMissing, "required reviewer")} missing (team rule: at least ${required})`
      : `Add ${ruleMissing} more required ${ruleMissing === 1 ? "reviewer" : "reviewers"} (team rule: at least ${required})`;
  return {
    rule: usePolicy ? "branchPolicyReviewers" : "minRequiredReviewers",
    text,
    severity: "warning",
    concern: "pr",
  };
}

/** The rules a published active PR breaks (PR-WARN-5..9, FR-013). Never for drafts nor PRs that are not active. */
export function ruleWarnings(
  i: PrWarningInput,
  rules: PullRequestRules,
  forReviewer = false,
): PrWarning[] {
  if (i.isDraft || i.status !== "active") return [];
  const out: PrWarning[] = [];
  const add = (rule: PrRuleId, text: string) =>
    out.push({ rule, text, severity: "warning", concern: "pr" });
  if (rules.titlePattern && !rules.titlePattern.test(i.title))
    add("titlePattern", `The title does not match (team rule: ${rules.titlePatternText})`);
  if (
    rules.minDescriptionLength > 0 &&
    plainDescription(i.description).length < rules.minDescriptionLength
  ) {
    const rule = `(team rule: at least ${rules.minDescriptionLength} characters)`;
    add(
      "minDescriptionLength",
      forReviewer
        ? `No description of the changes ${rule}`
        : `Add a description of the changes ${rule}`,
    );
  }
  const reviewers = reviewerWarning(i, rules, forReviewer);
  if (reviewers) out.push(reviewers);
  // Only when the links are read and every item's level is known (scenario 2.4).
  if (
    rules.requireLinkedWorkItem &&
    i.linked &&
    !i.linked.some((k) => k === "requirement" || k === "bug") &&
    !i.linked.some((k) => k === undefined)
  ) {
    add(
      "requireLinkedWorkItem",
      forReviewer
        ? "No requirement or bug linked (team rule)"
        : "Link the requirement or bug of this PR (team rule)",
    );
  }
  return out;
}

/** Mistakes of the auto-complete settings (PR-WARN-3, 4): only while auto-complete is set. */
export function autoCompleteWarnings(i: PrWarningInput, rules: PullRequestRules): PrWarning[] {
  if (!i.autoComplete || i.status !== "active") return [];
  const out: PrWarning[] = [];
  if (
    rules.autoCompleteNoBugTransition &&
    i.completionOptions?.transitionWorkItems === true &&
    i.linked?.some((k) => k === "bug")
  ) {
    out.push({
      rule: "autoCompleteNoBugTransition",
      text: "Auto-complete would complete the linked bug: only the testers do that (team rule)",
      severity: "error",
      concern: "merge",
    });
  }
  if (rules.autoCompleteDeleteBranch && i.completionOptions?.deleteSourceBranch !== true) {
    out.push({
      rule: "autoCompleteDeleteBranch",
      text: "Auto-complete will not delete the branch (team rule: delete branches after merging)",
      severity: "warning",
      concern: "merge",
    });
  }
  return out;
}

/** The warnings on the user's own card, the most serious first: auto-complete, then the PR's rules. */
export function prWarnings(i: PrWarningInput, rules: PullRequestRules): PrWarning[] {
  return [...autoCompleteWarnings(i, rules), ...ruleWarnings(i, rules)].sort(
    (a, b) => Number(b.severity === "error") - Number(a.severity === "error"),
  );
}

/** One line of the reviewer note: its rule and subject keep it snoozable on its own (054/US2). */
export interface ReviewerNoteLine {
  rule: PrRuleId;
  subject?: string;
  text: string;
}

/** The same rules as one note worded for a reviewer, no fix and no error (REVIEW-CARD-2). */
export function reviewerNote(i: PrWarningInput, rules: PullRequestRules): ReviewerNoteLine[] {
  if (i.status !== "active") return [];
  return [
    ...ruleWarnings(i, rules, true),
    ...autoCompleteWarnings(i, rules).filter((w) => w.severity !== "error"),
  ].map((w) => ({
    rule: w.rule,
    ...(w.subject !== undefined ? { subject: w.subject } : {}),
    text: w.text,
  }));
}

/** What the rules say of one PR, held on its fact: warnings on the user's own, the reviewer note on the others. */
export interface PrRuleResult {
  warnings: PrWarning[];
  reviewerNote?: ReviewerNoteLine[];
  /** 054: the warnings and note lines the user snoozed, soonest end first; absent: none. */
  snoozed?: SnoozedLine[];
}

/** A warning or reviewer note line the user snoozed (054): the line and its end (epoch ms). */
export interface SnoozedLine extends ReviewerNoteLine {
  end: number;
}

/**
 * 054/FR-004: the result without its snoozed warnings and note lines, which go to `snoozed`.
 * `keyOf` gives a line's snooze key (its PR, rule and subject). Pure.
 */
export function splitRuleResult(
  r: PrRuleResult,
  keyOf: (line: ReviewerNoteLine) => string,
  snoozes: readonly Snooze[],
  now: number,
): PrRuleResult {
  const warnings = splitSnoozed(r.warnings, keyOf, snoozes, now);
  const note = splitSnoozed(r.reviewerNote ?? [], keyOf, snoozes, now);
  const snoozed: SnoozedLine[] = [...warnings.snoozed, ...note.snoozed]
    .map(({ item, end }) => ({
      rule: item.rule,
      ...(item.subject !== undefined ? { subject: item.subject } : {}),
      text: item.text,
      end,
    }))
    .sort((a, b) => a.end - b.end);
  return {
    warnings: warnings.active,
    ...(r.reviewerNote ? { reviewerNote: note.active } : {}),
    ...(snoozed.length ? { snoozed } : {}),
  };
}

/** The result for a PR; undefined when nothing is said (the fact then carries no `rules`). */
export function prRuleResult(
  i: PrWarningInput,
  rules: PullRequestRules,
  mine: boolean,
): PrRuleResult | undefined {
  if (mine) {
    const warnings = prWarnings(i, rules);
    return warnings.length ? { warnings } : undefined;
  }
  const note = reviewerNote(i, rules);
  return note.length ? { warnings: [], reviewerNote: note } : undefined;
}
