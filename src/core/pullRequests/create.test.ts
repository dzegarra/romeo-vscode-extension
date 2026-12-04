import { describe, expect, it } from "vitest";
import { commitDescription, createBody, createEffects, newPullRequest } from "./create";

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

describe("title template, {ids}, {text} and the description (025 FR-014, FR-016)", () => {
  // Ported from OLD buildPrTitle / buildPrDescription: the format is a setting now.
  const template = "[{ids}] {module}: {text}";
  const values = { module: "FUI Administration", text: " Show the network configuration " };
  it("fills ids (unique, comma-separated) and the typed values", () => {
    const p = newPullRequest({ ...base, itemIds: [16, 12, 16], titleTemplate: template, values });
    expect(p.title).toBe("[16,12] FUI Administration: Show the network configuration");
  });
  it("{id} is the first linked id and {title} the default title", () => {
    const p = newPullRequest({ ...base, itemIds: [16], titleTemplate: "{id} {title}" });
    expect(p.title).toBe("16 Store cards");
  });
  it("a blank template, or one that fills to nothing, keeps the default title", () => {
    expect(newPullRequest({ ...base, itemIds: [16], titleTemplate: "  " }).title).toBe(
      "Store cards",
    );
    expect(newPullRequest({ ...base, itemIds: [16], titleTemplate: "{text}" }).title).toBe(
      "Store cards",
    );
  });
  it("no linked item leaves {ids} empty", () => {
    const p = newPullRequest({
      ...base,
      itemIds: [],
      titleTemplate: "[{ids}] {text}",
      values: { text: "x" },
    });
    expect(p.title).toBe("[] x");
  });
  it("lists the commit subjects as bullets, oldest first", () => {
    expect(commitDescription(["Updated hook B\n\nbody", "Created component A"])).toBe(
      "- Created component A\n- Updated hook B",
    );
    expect(commitDescription([])).toBe("");
  });
  it("the body carries the description only when there is one", () => {
    const none = newPullRequest({ ...base, itemIds: [] });
    expect(none.description).toBe("");
    expect(createBody(none)).not.toHaveProperty("description");
    const some = newPullRequest({ ...base, itemIds: [], commitComments: ["b", "a"] });
    expect(createBody(some).description).toBe("- a\n- b");
  });
});
