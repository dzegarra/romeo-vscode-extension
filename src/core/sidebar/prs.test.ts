import { describe, expect, it } from "vitest";
import { prCard } from "./prs";
import { pullRequest } from "./testing/facts";

describe("prCard flags for the right-click menu (008 FR-004, FR-005)", () => {
  it("carries auto-complete and a failed CI only when they hold", () => {
    const plain = prCard(pullRequest());
    expect(plain).not.toHaveProperty("autoComplete");
    expect(plain).not.toHaveProperty("ciFailed");
    const card = prCard(pullRequest({ autoComplete: true, ci: "failed" }));
    expect(card.autoComplete).toBe(true);
    expect(card.ciFailed).toBe(true);
  });
});
