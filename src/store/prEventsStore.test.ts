import { describe, expect, it, vi } from "vitest";
import type { PullRequestAnswer, PullRequestThread } from "../core/answers";
import { prEventsKey, PrEventsStore, pollMinutesOf, clearWhenOf } from "./prEventsStore";
import type { PrEventsDeps, PrEventsSettings, PrPollResult } from "./prEventsStore";

const ME = "me";
const KEY = "repo-1/7";
const pr = (over: Partial<PullRequestAnswer> = {}): PullRequestAnswer =>
  ({
    pullRequestId: 7,
    status: "active",
    isDraft: false,
    createdBy: { id: ME, displayName: "Me" },
    repository: { id: "repo-1", name: "r" },
    reviewers: [],
    ...over,
  }) as unknown as PullRequestAnswer;
const thread = (id: number, by: string): PullRequestThread => ({
  id,
  status: "active",
  comments: [
    {
      id: 1,
      commentType: "text",
      content: "x",
      author: { id: by, displayName: by },
      publishedDate: "2026-12-15T10:00:00Z",
    },
  ],
});

function setup(settings: Partial<PrEventsSettings> = {}) {
  const state = new Map<string, unknown>();
  const held = {
    prs: [pr()],
    threads: [] as PullRequestThread[],
    ok: true,
    completed: undefined as PullRequestAnswer | undefined,
    review: false,
  };
  const timers: { fn: () => void; ms: number; disposed: boolean }[] = [];
  const config: PrEventsSettings = { clearWhen: "openOrDismiss", pollMinutes: 10, ...settings };
  let throttled: number | undefined;
  let connected: { org: string; meId: string } | undefined = { org: "Org", meId: ME };
  const poll = vi.fn(async (_covered: ReadonlySet<string>, _age: number) => held.ok);
  const setPollActive = vi.fn();
  const deps: PrEventsDeps = {
    pullRequests: {
      poll,
      setPollActive,
      get active() {
        return { status: "known", value: { prs: held.prs } };
      },
      eventInputOf: (key) => {
        const p = held.prs.find((x) => `${x.repository.id}/${x.pullRequestId}` === key);
        return p
          ? {
              pr: p,
              threads: held.threads,
              ...(held.review
                ? {
                    review: {
                      publishedAt: "2026-12-15T08:00:00Z",
                      now: Date.parse("2026-12-15T12:00:00Z"),
                      rules: { overdueAfterDays: 3, workingDays: [] },
                      includeOptional: true,
                      remindOverdueEveryHours: 4,
                    },
                  }
                : {}),
            }
          : undefined;
      },
      answerOf: () => held.completed,
    },
    storage: {
      get: <T>(k: string) => state.get(k) as T | undefined,
      update: async (k, v) => void state.set(k, v),
    },
    settings: () => config,
    connection: () => connected,
    throttledUntil: () => throttled,
    now: () => Date.parse("2026-12-15T12:00:00Z"),
    every: (fn, ms) => {
      const t = { fn, ms, disposed: false };
      timers.push(t);
      return {
        dispose: () => {
          t.disposed = true;
        },
      };
    },
  };
  const store = new PrEventsStore(deps);
  return {
    store,
    state,
    held,
    timers,
    config,
    poll,
    setPollActive,
    throttle: (v: number | undefined) => (throttled = v),
    disconnectOrg: () => (connected = undefined),
  };
}

describe("settings values", () => {
  it("takes 5 as the minimum, 0 as off and the default for junk", () => {
    expect(pollMinutesOf(0)).toBe(0);
    expect(pollMinutesOf(2)).toBe(5);
    expect(pollMinutesOf(30)).toBe(30);
    expect(pollMinutesOf("x")).toBe(10);
    expect(clearWhenOf("nextRead")).toBe("nextRead");
    expect(clearWhenOf("zzz")).toBe("openOrDismiss");
  });
});

describe("the timer (FR-013)", () => {
  it("starts on connect with the poll minutes, restarts on a change, stops on disconnect", async () => {
    const t = setup();
    t.store.connect();
    expect(t.timers).toHaveLength(1);
    expect(t.timers[0]!.ms).toBe(10 * 60_000);
    expect(t.setPollActive).toHaveBeenLastCalledWith(true);
    t.config.pollMinutes = 5;
    t.store.settingsChanged();
    expect(t.timers[0]!.disposed).toBe(true);
    expect(t.timers[1]!.ms).toBe(5 * 60_000);
    t.store.disconnect();
    expect(t.timers[1]!.disposed).toBe(true);
    expect(t.setPollActive).toHaveBeenLastCalledWith(false);
  });

  it("starts no timer and polls nothing at 0", async () => {
    const t = setup({ pollMinutes: 0 });
    t.store.connect();
    expect(t.timers).toHaveLength(0);
    expect(await t.store.poll()).toBe(false);
    expect(t.poll).not.toHaveBeenCalled();
    expect(t.setPollActive).toHaveBeenLastCalledWith(false);
  });

  it("skips a poll while throttled, reads the covered PRs with an age under the interval", async () => {
    const t = setup();
    t.throttle(Date.now() + 1000);
    expect(await t.store.poll()).toBe(false);
    expect(t.poll).not.toHaveBeenCalled();
    t.throttle(undefined);
    expect(await t.store.poll()).toBe(true);
    const [covered, age] = t.poll.mock.calls[0]!;
    expect([...covered]).toEqual([KEY]);
    expect(age).toBeLessThan(10 * 60_000);
    expect(age).toBeGreaterThan(9 * 60_000);
  });

  it("covers mine and the ones I review, not the others", async () => {
    const t = setup();
    t.held.prs = [
      pr(),
      pr({
        pullRequestId: 8,
        createdBy: { id: "x" } as never,
        reviewers: [{ id: ME } as never],
      }),
      pr({ pullRequestId: 9, createdBy: { id: "x" } as never }),
    ];
    await t.store.poll();
    expect([...t.poll.mock.calls[0]![0]].sort()).toEqual(["repo-1/7", "repo-1/8"]);
  });
});

describe("records and events (FR-001, FR-002)", () => {
  it("first poll writes the record with no event; a new comment then shows and persists", async () => {
    const t = setup();
    await t.store.poll();
    const records = t.state.get(prEventsKey("Org")) as Record<string, unknown>;
    expect(Object.keys(records)).toEqual([KEY]);
    expect(t.store.cardSignalsOf(KEY)).toBeUndefined();
    const batches: number[] = [];
    t.store.onDidPoll((b) => batches.push(b.length));
    t.held.threads = [thread(1, "ana")];
    await t.store.poll();
    expect(t.store.cardSignalsOf(KEY)?.events.map((e) => e.kind)).toContain("newComments");
    // Still there at the next poll: the card baseline did not move.
    await t.store.poll();
    expect(t.store.cardSignalsOf(KEY)?.events.map((e) => e.kind)).toContain("newComments");
    expect(batches).toEqual([1, 1]);
  });

  it("opened clears the notes under openOrDismiss, not under dismiss", async () => {
    for (const [clearWhen, cleared] of [
      ["openOrDismiss", true],
      ["dismiss", false],
    ] as const) {
      const t = setup({ clearWhen });
      await t.store.poll();
      t.held.threads = [thread(1, "ana")];
      await t.store.poll();
      const changes = vi.fn();
      t.store.onDidChange(changes);
      t.store.opened(KEY);
      expect(t.store.cardSignalsOf(KEY) === undefined).toBe(cleared);
      expect(changes).toHaveBeenCalledTimes(cleared ? 1 : 0);
    }
  });

  it("dismiss clears the notes for good: the next poll finds no new events", async () => {
    const t = setup({ clearWhen: "dismiss" });
    await t.store.poll();
    t.held.threads = [thread(1, "ana")];
    await t.store.poll();
    t.store.dismiss(KEY);
    expect(t.store.cardSignalsOf(KEY)).toBeUndefined();
    await t.store.poll();
    expect(t.store.cardSignalsOf(KEY)).toBeUndefined();
  });

  it("nextRead: the notes of a poll go at the following one", async () => {
    const t = setup({ clearWhen: "nextRead" });
    await t.store.poll();
    t.held.threads = [thread(1, "ana")];
    await t.store.poll();
    expect(t.store.cardSignalsOf(KEY)?.events.length).toBeGreaterThan(0);
    await t.store.poll();
    expect(t.store.cardSignalsOf(KEY)).toBeUndefined();
  });

  it("drops the record of a PR no longer covered; a failed read changes nothing", async () => {
    const t = setup();
    await t.store.poll();
    t.held.ok = false;
    expect(await t.store.poll()).toBe(false);
    expect(Object.keys(t.state.get(prEventsKey("Org")) as object)).toEqual([KEY]);
    t.held.ok = true;
    t.held.prs = [];
    await t.store.poll();
    expect(t.state.get(prEventsKey("Org"))).toEqual({});
  });

  it("a failing write only delays the events", async () => {
    const t = setup();
    const deps = (t.store as unknown as { deps: PrEventsDeps }).deps;
    deps.storage.update = () => Promise.reject(new Error("full"));
    expect(await t.store.poll()).toBe(true);
  });
});

describe("merged and the digest (FR-007, FR-008)", () => {
  it("a PR of mine that left the list as completed gives one merged event, then its record goes", async () => {
    const t = setup();
    await t.store.poll();
    t.held.prs = [];
    t.held.completed = pr({
      status: "completed",
      lastMergeSourceCommit: { commitId: "abc" },
    } as never);
    const batches: PrPollResult[][] = [];
    t.store.onDidPoll((b) => batches.push([...b]));
    await t.store.poll();
    expect(batches[0]?.map((r) => [r.key, r.notified.events])).toEqual([
      [KEY, [{ kind: "merged", sourceCommit: "abc" }]],
    ]);
    expect(t.state.get(prEventsKey("Org"))).toEqual({});
    await t.store.poll();
    expect(batches[1]).toEqual([]);
  });

  it("a PR that left without a completed answer gives nothing", async () => {
    const t = setup();
    await t.store.poll();
    t.held.prs = [];
    const batches: number[] = [];
    t.store.onDidPoll((b) => batches.push(b.length));
    await t.store.poll();
    expect(batches).toEqual([0]);
  });

  it("fires the digest on the first poll of a local day, stamps the day, once", async () => {
    const t = setup();
    t.held.review = true;
    t.held.prs = [
      pr({
        pullRequestId: 9,
        createdBy: { id: "x", displayName: "X" } as never,
        reviewers: [{ id: ME, vote: 0, isRequired: true }] as never,
      }),
    ];
    const key = "repo-1/9";
    const digests: string[][] = [];
    t.store.onDidDigest((d) => digests.push(d.digest.keys));
    await t.store.poll();
    expect(digests).toEqual([[key]]);
    const stamped = t.state.get(prEventsKey("Org")) as Record<string, { lastDigestDay?: string }>;
    expect(stamped[key]?.lastDigestDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await t.store.poll();
    expect(digests).toHaveLength(1);
  });
});
