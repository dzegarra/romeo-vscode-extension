import { describe, expect, it } from "vitest";
import { NO_PULL_REQUEST_FACTS, known, UNKNOWN } from "../sidebar/inputs";
import { AS_OF, pullRequest } from "../sidebar/testing/facts";
import { factOf, factsByKey, prChipOf } from "./prChip";

describe("prChipOf (018 FR-003)", () => {
  it("merged first, then a failed CI, then a draft, then ready, else in review", () => {
    expect(prChipOf(pullRequest({ status: "completed", ci: "failed" }))).toBe("completed");
    expect(prChipOf(pullRequest({ ci: "failed", isDraft: true }))).toBe("ciFailed");
    expect(prChipOf(pullRequest({ ci: "partial" }))).toBe("ciFailed");
    expect(prChipOf(pullRequest({ isDraft: true, statusId: "draft" }))).toBe("draft");
    expect(prChipOf(pullRequest({ statusId: "ready" }))).toBe("ready");
    expect(prChipOf(pullRequest({ statusId: "approvals", ci: "running" }))).toBe("inReview");
    expect(prChipOf(pullRequest({ statusId: "conflicts", ci: "unknown" }))).toBe("inReview");
  });

  it("an unknown fact or an abandoned PR has no chip", () => {
    expect(prChipOf(undefined)).toBeUndefined();
    expect(prChipOf(pullRequest({ status: "abandoned" }))).toBeUndefined();
  });
});

describe("factsByKey", () => {
  it("joins the linked and the own facts; an unknown source gives none", () => {
    const a = pullRequest({ id: 1 });
    const b = pullRequest({ id: 2, repoId: "Repo-2" });
    const facts = factsByKey({ mine: known([a], AS_OF), linked: known({ [b.key]: b }, AS_OF) });
    expect(factOf(facts, "repo-1", 1)).toBe(a);
    expect(factOf(facts, "Repo-2", 2)).toBe(b);
    expect(factOf(facts, "repo-9", 3)).toBeUndefined();
    expect(factsByKey(NO_PULL_REQUEST_FACTS).size).toBe(0);
    expect(factsByKey({ mine: UNKNOWN, linked: UNKNOWN }).size).toBe(0);
  });
});
