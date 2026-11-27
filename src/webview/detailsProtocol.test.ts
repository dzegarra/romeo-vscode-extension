import { describe, expect, it } from "vitest";
import { parseDetailsMessage } from "./detailsProtocol";

describe("page messages of the details panel are validated by the host (012 T004)", () => {
  it("accepts the known messages and returns them", () => {
    for (const m of [
      { type: "ready" },
      { type: "back" },
      { type: "pin" },
      { type: "unpin" },
      { type: "reload" },
      { type: "signIn" },
      { type: "activityVisible" },
      { type: "open", id: 24 },
      { type: "moveState", to: "Active", rev: 7 },
      { type: "addTask", title: "Write it" },
      { type: "addTask", title: "Write it", taskType: "Task" },
      { type: "openWeb" },
      { type: "openWeb", id: 5 },
      { type: "openLink", url: "https://example.com/x" },
      ...[
        "createBranch",
        "createPullRequest",
        "publish",
        "openPullRequest",
        "checkout",
        "deleteBranch",
      ].map((action) => ({ type: "action", action })),
    ])
      expect(parseDetailsMessage(m), JSON.stringify(m)).toEqual(m);
  });

  it("drops fields the contract does not have", () => {
    expect(parseDetailsMessage({ type: "open", id: 3, extra: "x" })).toEqual({
      type: "open",
      id: 3,
    });
  });

  it("refuses anything else", () => {
    for (const m of [
      null,
      undefined,
      "open",
      42,
      {},
      { type: "eval", code: "x" },
      { type: "open" },
      { type: "open", id: "24" },
      { type: "open", id: 1.5 },
      { type: "open", id: 0 },
      { type: "moveState", to: "Active" },
      { type: "moveState", rev: 1 },
      { type: "moveState", to: "Active", rev: 1.5 },
      { type: "moveState", to: "Active", rev: "2" },
      { type: "moveState", to: 4, rev: 2 },
      { type: "moveState", to: "", rev: 2 },
      { type: "addTask" },
      { type: "addTask", title: "" },
      { type: "addTask", title: 5 },
      { type: "addTask", title: "x", taskType: 3 },
      { type: "action" },
      { type: "action", action: "rm -rf" },
      { type: "action", action: 1 },
      { type: "openWeb", id: "5" },
      { type: "openWeb", id: 2.5 },
      { type: "openLink" },
      { type: "openLink", url: 3 },
    ])
      expect(parseDetailsMessage(m), JSON.stringify(m)).toBeUndefined();
  });
});
