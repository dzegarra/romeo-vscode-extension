import { describe, expect, it } from "vitest";
import { announcement, branchModal, modalActions } from "./branchAlert";
import { branchHealth } from "./branchHealth";
import type { Run } from "./branchHealth";

const NOW = new Date("2026-10-22T12:00:00Z");
const run = (id: number, overrides: Partial<Run> = {}): Run => ({
  id,
  pipeline: { id: 1, name: "CI" },
  branch: "main",
  reason: "individualCI",
  status: "completed",
  result: "succeeded",
  queueTime: `2026-10-22T10:0${id}:00Z`,
  finishTime: `2026-10-22T10:3${id}:00Z`,
  sourceVersion: `c${id}`,
  requestedFor: { id: "ana", displayName: "Ana" },
  webUrl: `https://build/${id}`,
  ...overrides,
});
const merges = [
  { pullRequestId: 100, at: "2026-10-22T09:00:00Z", commit: "c2", title: "Change 100" },
];
const health = branchHealth(
  [run(1), run(2, { result: "failed" })],
  "main",
  [],
  NOW,
  new Map(),
  merges,
);

describe("branchModal", () => {
  it("is blunt when the merge was the user's own", () => {
    expect(branchModal("main", health.broken, (id) => id === 100, NOW)).toEqual({
      message: "🔥 Your merge broke main",
      detail: "CI failed after PR 100: Change 100 (completed by Ana): Failed.",
      pullRequestId: 100,
      mine: true,
    });
  });

  it("asks for a fix otherwise, and names the branch watched", () => {
    expect(branchModal("release/9", health.broken, () => false, NOW)).toMatchObject({
      message: "🔥 release/9 is broken. It must be fixed as soon as possible.",
      detail: "❌ CI: Failed\nBroken by PR 100: Change 100 (completed by Ana)",
      mine: false,
    });
  });

  it("names no PR when none is read from a squash commit", () => {
    const none = branchHealth([run(1), run(2, { result: "failed" })], "main", [], NOW);
    const modal = branchModal("main", none.broken, () => true, NOW);
    expect(modal.pullRequestId).toBeUndefined();
    expect(modal.mine).toBe(false);
  });
});

describe("modalActions", () => {
  it("offers the tests only when tests failed, then the run, then the PR", () => {
    const first = health.broken[0]!;
    const tests = (url: string) => `${url}&view=ms.vss-test-web.build-test-results-tab`;
    expect(
      modalActions(first, { id: 100, url: "https://pr/100" }, tests).map((a) => a.title),
    ).toEqual(["Open run", "Open PR 100"]);
    const withTests = {
      ...first,
      run: { ...first.run, tests: { total: 5, failed: 2, failedTests: [] } },
    };
    expect(modalActions(withTests, undefined, tests).map((a) => a.kind)).toEqual(["tests", "run"]);
  });
});

describe("announcement", () => {
  it("announces an incident once, and remembers it", () => {
    const first = announcement(health, []);
    expect(first?.incidents).toHaveLength(1);
    expect(first?.notified).toEqual(["main:1:2"]);
    expect(announcement(health, first?.notified ?? [])).toBeUndefined();
  });

  it("announces nothing when the branch is green", () => {
    expect(announcement(branchHealth([run(1)], "main", [], NOW), [])).toBeUndefined();
  });
});
