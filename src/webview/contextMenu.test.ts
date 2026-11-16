import { describe, expect, it } from "vitest";
import {
  menuTargetId,
  menuTargetKey,
  NO_TARGET,
  pullRequestTarget,
  workItemTarget,
} from "./contextMenu";

describe("context menu targets (004 T014)", () => {
  it("every key is always written, so a nested row never inherits its parent's", () => {
    expect(Object.keys(NO_TARGET).sort()).toEqual(Object.keys(workItemTarget(1)).sort());
    expect(Object.keys(NO_TARGET).sort()).toEqual(Object.keys(pullRequestTarget("r/1", 1)).sort());
  });

  it("a pull request target carries what its menu needs (008 FR-004)", () => {
    expect(pullRequestTarget("r/1", 1)).toMatchObject({
      adoPrOpen: false,
      adoPrDraft: false,
      adoPrMine: false,
      adoPrReady: false,
      adoPrAuto: false,
      adoPrCiFailed: false,
      adoPrReview: false,
    });
    expect(pullRequestTarget("r/1", 1, { open: true, review: true })).toMatchObject({
      adoPrReview: true,
    });
    expect(pullRequestTarget("r/1", 1, { open: true, mine: true, ciFailed: true })).toMatchObject({
      adoPrOpen: true,
      adoPrMine: true,
      adoPrCiFailed: true,
      adoPrDraft: false,
    });
  });

  it("a command acts only on a work item target with a valid id", () => {
    expect(menuTargetId(workItemTarget(24))).toBe(24);
    for (const bad of [
      undefined,
      null,
      "24",
      NO_TARGET,
      { adoKind: "workItem", adoId: "24" },
      { adoKind: "workItem", adoId: -1 },
    ])
      expect(menuTargetId(bad)).toBeUndefined();
  });

  it("a pull request command acts only on a pull request target with a valid key (010 T051)", () => {
    expect(menuTargetKey(pullRequestTarget("repo-1/51", 51))).toBe("repo-1/51");
    expect(menuTargetId(pullRequestTarget("repo-1/51", 51))).toBeUndefined();
    for (const bad of [NO_TARGET, workItemTarget(24), { adoKind: "pullRequest", adoKey: "../x/2" }])
      expect(menuTargetKey(bad)).toBeUndefined();
  });
});
