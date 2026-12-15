import { describe, expect, it } from "vitest";
import type { PrPollResult } from "../../store/prEventsStore";
import type { PrSignals } from "./events";
import { digestItems, pollAlerts } from "./alerts";

const result = (
  id: number,
  card: PrSignals,
  notified: PrSignals = { events: [], states: [] },
): PrPollResult =>
  ({
    key: `r/${id}`,
    pr: { pullRequestId: id, title: "Fix login", repository: { id: "r", name: "r" } },
    card,
    notified,
  }) as unknown as PrPollResult;

describe("pollAlerts", () => {
  it("counts each PR once in the badge with one line", () => {
    const out = pollAlerts(
      [
        result(1, {
          events: [{ kind: "newComments", count: 2, authors: [] }, { kind: "newCommits" }],
          states: ["needsMe"],
        }),
        result(2, { events: [], states: ["waitingForReviewers"] }),
      ],
      undefined,
    );
    expect(out.badge).toEqual([
      { prKey: "r/1", line: "!1 Fix login: 2 new comments, new commits, needs you" },
    ]);
  });

  it("leaves a `none` kind out of the badge and a badge kind out of the notifications", () => {
    const card: PrSignals = { events: [{ kind: "newCommits" }], states: [] };
    expect(pollAlerts([result(1, card)], { newCommits: "none" }).badge).toEqual([]);
    const notified: PrSignals = { events: [{ kind: "newCommits" }], states: [] };
    expect(pollAlerts([result(1, card, notified)], undefined).notifications).toEqual([]);
    expect(pollAlerts([result(1, card, notified)], { newCommits: "both" }).notifications).toEqual([
      { kind: "newCommits", prKey: "r/1", text: "!1 Fix login: new commits" },
    ]);
  });

  it("notifies the `both` kinds with the source commit and the open repository", () => {
    const notified: PrSignals = {
      events: [
        { kind: "readyToMerge", sourceCommit: "abc" },
        { kind: "dueSoon", leftMs: 7_200_000 },
      ],
      states: [],
    };
    const out = pollAlerts([result(1, { events: [], states: [] }, notified)], undefined, {
      inOpenRepo: (repo) => repo.id === "r",
    });
    expect(out.notifications).toEqual([
      {
        kind: "readyToMerge",
        prKey: "r/1",
        text: "!1 Fix login: ready to merge",
        sourceCommit: "abc",
      },
      { kind: "dueSoon", prKey: "r/1", text: "!1 Fix login: review due in 2 h", inOpenRepo: true },
    ]);
  });
});

describe("merged and digest routing", () => {
  const merged = result(
    3,
    { events: [], states: [] },
    { events: [{ kind: "merged" }], states: [] },
  );
  it("notifies merged by default and not when routed to none", () => {
    expect(pollAlerts([merged], undefined).notifications.map((n) => n.text)).toEqual([
      "!3 Fix login: merged",
    ]);
    expect(pollAlerts([merged], { merged: "none" }).notifications).toEqual([]);
  });

  it("lists the digest's PRs, or none when routed to none", () => {
    const digest = { kind: "digest" as const, keys: ["r/1", "r/2", "r/9"] };
    const results = [result(1, { events: [], states: [] }), result(2, { events: [], states: [] })];
    expect(digestItems(digest, results, undefined)).toEqual([
      { label: "!1 Fix login", prKey: "r/1" },
      { label: "!2 Fix login", prKey: "r/2" },
    ]);
    expect(digestItems(digest, results, { digest: "none" })).toEqual([]);
  });
});
