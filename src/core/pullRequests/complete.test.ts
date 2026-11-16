import { describe, expect, it } from "vitest";
import type { PolicyConfiguration } from "../answers";
import {
  ALL_STRATEGIES,
  MERGE_STRATEGY_POLICY,
  allowedStrategies,
  completeEffects,
  completionOptions,
  openChildren,
  openChildrenWarnings,
  optionDefaults,
  strategyOrder,
} from "./complete";

const REPO = "affcfc60-188a-4dd8-8b10-03927fd354e5";
const policy = (
  settings: Partial<PolicyConfiguration["settings"]>,
  over: Partial<PolicyConfiguration> = {},
): PolicyConfiguration => ({
  id: 13,
  isEnabled: true,
  type: { id: MERGE_STRATEGY_POLICY },
  settings: {
    ...settings,
    scope: settings.scope ?? [
      { refName: "refs/heads/main", matchKind: "Exact", repositoryId: REPO },
    ],
  },
  ...over,
});

describe("allowedStrategies (API-PR-10)", () => {
  it("is all four when no policy applies", () => {
    expect(allowedStrategies([], REPO, "refs/heads/main")).toEqual(ALL_STRATEGIES);
    expect(allowedStrategies([policy({ allowSquash: true })], REPO, "refs/heads/other")).toEqual(
      ALL_STRATEGIES,
    );
    expect(
      allowedStrategies(
        [policy({ allowSquash: true }, { isEnabled: false })],
        REPO,
        "refs/heads/main",
      ),
    ).toEqual(ALL_STRATEGIES);
  });
  it("keeps what the policy names; a missing flag is not allowed", () => {
    // The shape the server echoes: only the true flags are kept.
    const p = policy({ allowSquash: true, allowRebaseMerge: true });
    expect(allowedStrategies([p], REPO, "refs/heads/main")).toEqual(["squash", "rebaseMerge"]);
  });
  it("ignores other policy types and other repositories", () => {
    const other = {
      ...policy({ allowSquash: true }),
      type: { id: "fa4e907d-c16b-4a4c-9dfa-4906e5d171dd" },
    };
    expect(allowedStrategies([other], REPO, "refs/heads/main")).toEqual(ALL_STRATEGIES);
    const elsewhere = policy({
      allowSquash: true,
      scope: [{ refName: "refs/heads/main", matchKind: "Exact", repositoryId: "zzz" }],
    });
    expect(allowedStrategies([elsewhere], REPO, "refs/heads/main")).toEqual(ALL_STRATEGIES);
  });
  it("reads prefix, default-branch and whole-repository scopes", () => {
    const prefix = policy({
      allowRebase: true,
      scope: [{ refName: "refs/heads/release/", matchKind: "Prefix", repositoryId: REPO }],
    });
    expect(allowedStrategies([prefix], REPO, "refs/heads/release/1.0")).toEqual(["rebase"]);
    const def = policy({
      allowNoFastForward: true,
      scope: [{ matchKind: "DefaultBranch", repositoryId: null }],
    });
    expect(allowedStrategies([def], REPO, "refs/heads/main", "refs/heads/main")).toEqual([
      "noFastForward",
    ]);
    expect(allowedStrategies([def], REPO, "refs/heads/dev", "refs/heads/main")).toEqual(
      ALL_STRATEGIES,
    );
  });
  it("is the union when two policies apply", () => {
    const a = policy({ allowSquash: true });
    const b = policy({ allowRebase: true }, { id: 14 });
    expect(allowedStrategies([a, b], REPO, "refs/heads/main")).toEqual(["squash", "rebase"]);
  });
});

describe("strategyOrder", () => {
  it("puts the strategy the PR asked for first", () => {
    expect(
      strategyOrder(["squash", "rebase"], { completionOptions: { mergeStrategy: "rebase" } }),
    ).toEqual(["rebase", "squash"]);
    expect(strategyOrder(["squash", "rebase"], {})).toEqual(["squash", "rebase"]);
    expect(strategyOrder(["squash"], { completionOptions: { mergeStrategy: "rebase" } })).toEqual([
      "squash",
    ]);
  });
});

describe("optionDefaults", () => {
  it("deletes the source branch unless it is the default branch, or the PR asked otherwise", () => {
    const pr = { sourceRefName: "refs/heads/12-pay" };
    expect(optionDefaults(pr, "refs/heads/main")).toEqual({
      deleteSourceBranch: true,
      completeWorkItems: false,
    });
    expect(
      optionDefaults({ sourceRefName: "refs/heads/main" }, "refs/heads/main").deleteSourceBranch,
    ).toBe(false);
    expect(
      optionDefaults({ ...pr, completionOptions: { deleteSourceBranch: false } }, "refs/heads/main")
        .deleteSourceBranch,
    ).toBe(false);
  });
});

describe("open children (API-PR-6)", () => {
  const row = (category: "Proposed" | "InProgress" | "Completed" | "Unknown") => ({
    id: 1,
    title: "t",
    type: "Task",
    state: "x",
    category,
    mine: true,
    depth: 1 as const,
  });
  const cards = [
    { id: 12, rows: [row("Proposed"), row("InProgress"), row("Completed")] },
    { id: 16, rows: [row("Completed"), row("Unknown")] },
  ];
  it("counts the open rows of the listed items and names the unlisted ones", () => {
    const c = openChildren([12, 16, 99], cards);
    expect(c).toEqual({ withOpen: [{ id: 12, open: 2 }], unlisted: [99] });
    expect(openChildrenWarnings(c)).toEqual([
      "#12 has 2 open tasks; Azure DevOps will close it anyway",
      "#99 is not in your list: open tasks are not checked",
    ]);
  });
  it("says nothing when nothing is open", () => {
    expect(openChildrenWarnings(openChildren([16], cards))).toEqual([]);
  });
});

describe("effects", () => {
  const pr = {
    pullRequestId: 4,
    sourceRefName: "refs/heads/12-pay",
    targetRefName: "refs/heads/main",
  };
  const o = { strategy: "squash" as const, deleteSourceBranch: true, completeWorkItems: true };
  it("names every effect", () => {
    expect(completeEffects(pr, o, [12], false)).toBe(
      "Squash merge !4 into main, delete 12-pay, close #12",
    );
    expect(
      completeEffects(
        pr,
        { ...o, deleteSourceBranch: false, completeWorkItems: false },
        [12],
        false,
      ),
    ).toBe("Squash merge !4 into main");
    expect(completeEffects(pr, o, [], true)).toBe(
      "When policies pass, squash merge !4 into main, delete 12-pay",
    );
  });
  it("builds the completion options of API-PR-6", () => {
    expect(completionOptions(o)).toEqual({
      mergeStrategy: "squash",
      deleteSourceBranch: true,
      transitionWorkItems: true,
    });
  });
});
