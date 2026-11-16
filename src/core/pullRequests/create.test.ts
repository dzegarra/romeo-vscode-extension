import { describe, expect, it } from "vitest";
import { createBody, createEffects, newPullRequest } from "./create";

const cards = [
  { id: 12, title: "Pay with a saved card" },
  { id: 16, title: "Store cards" },
];
const base = { branch: "12-pay", target: "main", cards, createAsDraft: true };

describe("newPullRequest (008 FR-004)", () => {
  it("takes the title of the first linked card", () => {
    const p = newPullRequest({ ...base, itemIds: [16, 12] });
    expect(p.title).toBe("Store cards");
    expect(p.workItems).toEqual([
      { id: 16, title: "Store cards" },
      { id: 12, title: "Pay with a saved card" },
    ]);
  });
  it("falls back to the branch name when no item is linked or listed", () => {
    expect(newPullRequest({ ...base, itemIds: [] }).title).toBe("12-pay");
    const p = newPullRequest({ ...base, itemIds: [99] });
    expect(p.title).toBe("12-pay");
    expect(p.workItems).toEqual([{ id: 99 }]);
  });
  it("skips a blank title and a repeated id", () => {
    const p = newPullRequest({
      ...base,
      cards: [{ id: 1, title: "  " }, ...cards],
      itemIds: [1, 12, 12],
    });
    expect(p.title).toBe("Pay with a saved card");
    expect(p.workItems.map((w) => w.id)).toEqual([1, 12]);
  });
  it("follows the draft setting", () => {
    expect(newPullRequest({ ...base, itemIds: [], createAsDraft: false }).isDraft).toBe(false);
  });
});

describe("createBody and createEffects", () => {
  const p = newPullRequest({ ...base, itemIds: [12] });
  it("builds the body of API-PR-1", () => {
    expect(createBody(p)).toEqual({
      sourceRefName: "refs/heads/12-pay",
      targetRefName: "refs/heads/main",
      title: "Pay with a saved card",
      isDraft: true,
      workItemRefs: [{ id: "12" }],
    });
  });
  it("names the effects", () => {
    expect(createEffects(p)).toEqual([
      "12-pay into main",
      "Links #12.",
      "As a draft: reviewers are not asked and policies do not run until you publish.",
    ]);
    expect(createEffects(newPullRequest({ ...base, itemIds: [], createAsDraft: false }))).toEqual([
      "12-pay into main",
      "No work item is linked.",
      "Published: reviewers are asked and policies start.",
    ]);
  });
});
