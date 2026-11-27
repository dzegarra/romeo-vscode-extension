import { describe, expect, it } from "vitest";
import { loadFixture, manifest, projectAnswer, type ProjectSlug } from "../../../test/fixtures";
import { detailsInputsOf } from "../../../test/support/detailsFixtures";
import { SEED_REPO, type PrSlug } from "../../../test/support/pullRequestFixtures";
import { buildActivity } from "./activity";
import type { ActivityInputs, ActivityPullRequest } from "./inputs";

const SLUGS = ["basic", "agile", "scrum", "cmmi"] as const;
const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);

const updatesOf = (slug: ProjectSlug) =>
  projectAnswer<{ value: Record<string, unknown>[] }>(slug, "workitem-updates.json").value;
const itemIdOf = (slug: ProjectSlug) => manifest().details!.projects[slug]!.updatesItemId;

const prsOf = (slug: PrSlug): ActivityPullRequest[] => {
  const dir = `${slug}/pullRequests/${SEED_REPO[slug]}`;
  const all = loadFixture<{ value: Record<string, unknown>[] }>(
    `${dir}/pullrequests-all.json`,
  ).value;
  return all.slice(0, 4).map((pr) => ({
    pr,
    threads: loadFixture<{ value: Record<string, unknown>[] }>(
      `${dir}/${Number(pr["pullRequestId"])}/threads.json`,
    ).value,
    builds: loadFixture<{ value: Record<string, unknown>[] }>(
      `${dir}/${Number(pr["pullRequestId"])}/builds.json`,
    ).value,
  }));
};

const model = (
  slug: ProjectSlug,
  activity: Partial<ActivityInputs> | undefined,
  extra: Parameters<typeof detailsInputsOf>[2] = {},
) => {
  const i = detailsInputsOf(slug, itemIdOf(slug), {
    ...(activity
      ? { activity: { state: "ready", updates: [], pullRequests: [], ...activity } }
      : {}),
    ...extra,
  });
  return buildActivity(i.item!, i);
};

describe("buildActivity (012/FR-015)", () => {
  it("not asked yet: notLoaded and empty; loading: loading and empty", () => {
    expect(model("basic", undefined)).toEqual({
      state: "notLoaded",
      events: [],
      kinds: [],
      spansYears: false,
    });
    expect(model("basic", { state: "loading" })).toMatchObject({ state: "loading", events: [] });
  });

  it.each(SLUGS)(
    "%s: state changes from the updates, dated by ChangedDate, newest first",
    (slug) => {
      const m = model(slug, { updates: updatesOf(slug) });
      expect(m.state).toBe("ready");
      const states = m.events.filter((e) => e.kind === "state");
      expect(states).toHaveLength(m.events.length);
      // The 9999-… revisedDate of the latest update is never an event's moment.
      expect(m.events.every((e) => e.year < 3000)).toBe(true);
      const dates = m.events.map((e) => Date.parse(e.date));
      expect(dates).toEqual([...dates].sort((a, b) => b - a));
      const oldest = m.events[m.events.length - 1]!;
      expect(oldest.text).toMatch(/^created it in /);
      expect(oldest.state?.name).toBe(oldest.text.replace("created it in ", ""));
      expect(oldest.state?.category).not.toBe("Unknown");
      expect(oldest.state?.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(m.events.slice(0, -1).every((e) => /^moved it from .+ to .+$/.test(e.text))).toBe(
        true,
      );
      expect(m.kinds).toEqual([{ kind: "states", label: "States", count: m.events.length }]);
    },
  );

  it("Basic: created in To Do, then moved to Doing; who and the date texts", () => {
    const m = model("basic", { updates: updatesOf("basic") });
    expect(m.events.map((e) => e.text)).toEqual([
      "moved it from To Do to Doing",
      "created it in To Do",
    ]);
    expect(m.events[0]).toMatchObject({
      who: "User 1",
      date: "2026-11-14T18:23:52.633Z",
      group: "states",
      state: { name: "Doing" },
    });
    expect(m.events[0]!.dateText).toBe(
      new Date(m.events[0]!.date).getDate() === 14 ? "14 Nov" : m.events[0]!.dateText,
    );
    expect(m.events[0]!.day).toBe(
      ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][
        new Date(m.events[0]!.date).getDay()
      ],
    );
    expect(m.events[0]!.year).toBe(new Date(m.events[0]!.date).getFullYear());
  });

  it("the signed-in user is You (id, unique name or display name)", () => {
    const updates = updatesOf("basic");
    for (const me of [
      { id: "00000000-0000-4000-8000-000000000001" },
      { uniqueName: "USER-1@example.test" },
      { displayName: "User 1" },
    ]) {
      expect(model("basic", { updates }, { me }).events.every((e) => e.who === "You")).toBe(true);
    }
    expect(model("basic", { updates }, { me: {} }).events[0]!.who).toBe("User 1");
    expect(model("basic", { updates }, { me: { id: "x" } }).events[0]!.who).toBe("User 1");
  });

  it("an update without a state change, or an unchanged state, gives no event", () => {
    const updates = [
      { revisedDate: "2026-01-01T00:00:00Z", fields: { "System.Title": { newValue: "a" } } },
      {
        revisedBy: { displayName: "A" },
        fields: {
          "System.State": { oldValue: "New", newValue: "New" },
          "System.ChangedDate": { newValue: "2026-01-02T00:00:00Z" },
        },
      },
    ];
    expect(model("agile", { updates }).events).toEqual([]);
  });

  const AGILE_PRS = prsOf("agile");

  it("PR created and completed, with target branch and link", () => {
    const completed = AGILE_PRS.find((p) => p.pr["status"] === "completed");
    const pr = completed ?? AGILE_PRS[0]!;
    const withClosed: ActivityPullRequest = {
      ...pr,
      pr: { ...pr.pr, status: "completed", closedDate: "2026-11-16T10:00:00Z" },
    };
    const m = model("agile", { pullRequests: [withClosed] });
    const id = Number(pr.pr["pullRequestId"]);
    const created = m.events.find((e) => e.kind === "prCreated")!;
    expect(created.text).toBe(`created PR !${id} into main`);
    expect(created.group).toBe("pullRequests");
    expect(created.link).toBe(
      `https://dev.azure.com/example-org/${(pr.pr["repository"] as { project: { id: string } }).project.id}/_git/${(pr.pr["repository"] as { id: string }).id}/pullrequest/${id}`,
    );
    const done = m.events.find((e) => e.kind === "prCompleted")!;
    expect(done.text).toBe(`completed PR !${id}`);
    expect(done.date).toBe("2026-11-16T10:00:00Z");
  });

  it("an active PR has no completed event; a repository webUrl is used for the link", () => {
    const m = model("agile", {
      pullRequests: [
        {
          pr: {
            pullRequestId: 57,
            status: "active",
            closedDate: "2026-11-16T10:00:00Z",
            creationDate: "2026-11-15T10:00:00Z",
            targetRefName: "refs/heads/main",
            repository: { webUrl: "https://dev.azure.com/o/p/_git/r" },
          },
        },
      ],
    });
    expect(m.events.map((e) => e.kind)).toEqual(["prCreated"]);
    expect(m.events[0]!.link).toBe("https://dev.azure.com/o/p/_git/r/pullrequest/57");
  });

  const pr57 = {
    pullRequestId: 57,
    status: "active",
    creationDate: "2026-11-15T10:00:00Z",
    createdBy: { displayName: "Ann" },
    sourceRefName: "refs/heads/feat/x",
    targetRefName: "refs/heads/main",
  };

  it("pushes: one per push iteration, the first iteration (creation) skipped", () => {
    const m = model("agile", {
      pullRequests: [
        {
          pr: pr57,
          iterations: [
            {
              id: 1,
              reason: "push",
              createdDate: "2026-11-15T10:00:00Z",
              author: { displayName: "Ann" },
            },
            {
              id: 2,
              reason: "push",
              createdDate: "2026-11-15T11:00:00Z",
              author: { displayName: "Bob" },
              commits: [{}, {}],
            },
            { id: 3, reason: "push", createdDate: "2026-11-15T12:00:00Z" },
            { id: 4, reason: "retarget", createdDate: "2026-11-15T13:00:00Z" },
          ],
        },
      ],
    });
    const pushes = m.events.filter((e) => e.kind === "push");
    expect(pushes.map((e) => [e.who, e.text])).toEqual([
      ["Ann", "pushed to feat/x"],
      ["Bob", "pushed 2 commits to feat/x"],
    ]);
  });

  it("votes from VoteUpdate threads: texts, who, reset left out", () => {
    const thread = (id: number, vote: string, name: string, type = "VoteUpdate") => ({
      id,
      publishedDate: `2026-11-15T1${id}:00:00Z`,
      comments: [{ author: { displayName: name } }],
      properties: {
        CodeReviewThreadType: { $type: "System.String", $value: type },
        CodeReviewVoteResult: { $type: "System.String", $value: vote },
      },
    });
    const m = model("agile", {
      pullRequests: [
        {
          pr: pr57,
          threads: [
            thread(1, "10", "Bob"),
            thread(2, "5", "Cy"),
            thread(3, "-5", "Di"),
            thread(4, "-10", "Ed"),
            thread(5, "0", "Flo"),
            thread(6, "10", "Gus", "ReviewersUpdate"),
          ],
        },
      ],
    });
    const votes = m.events.filter((e) => e.kind === "vote").reverse();
    expect(votes.map((e) => [e.who, e.text, e.vote, e.group])).toEqual([
      ["Bob", "approved PR !57", 10, "reviews"],
      ["Cy", "approved PR !57 with suggestions", 5, "reviews"],
      ["Di", "is waiting for the author on PR !57", -5, "reviews"],
      ["Ed", "rejected PR !57", -10, "reviews"],
    ]);
  });

  it("votes of the recorded threads", () => {
    const m = model("basic", { pullRequests: prsOf("basic") });
    const votes = m.events.filter((e) => e.kind === "vote");
    expect(votes.length).toBeGreaterThan(0);
    expect(votes.every((e) => e.text.includes("PR !") && e.vote !== 0)).toBe(true);
  });

  it("CI runs: result, duration and link; who is CI", () => {
    const m = model("agile", {
      pullRequests: [
        {
          pr: pr57,
          builds: [
            {
              result: "failed",
              startTime: "2026-11-15T10:00:00Z",
              finishTime: "2026-11-15T10:04:10Z",
              _links: { web: { href: "https://example.test/b/1" } },
            },
            {
              result: "succeeded",
              startTime: "2026-11-15T11:00:00Z",
              finishTime: "2026-11-15T11:00:08Z",
            },
            {
              result: "canceled",
              startTime: "2026-11-15T12:00:00Z",
              finishTime: "2026-11-15T12:01:00Z",
            },
            { status: "inProgress", startTime: "2026-11-15T13:00:00Z" },
          ],
        },
      ],
    });
    const ci = m.events.filter((e) => e.kind === "ci").reverse();
    expect(ci.map((e) => [e.who, e.text, e.result, e.link])).toEqual([
      ["CI", "failed on PR !57 in 4 min", "failed", "https://example.test/b/1"],
      ["CI", "passed on PR !57 in 8 s", "succeeded", undefined],
      ["CI", "was canceled on PR !57 in 1 min", "other", undefined],
    ]);
  });

  it("the recorded builds give CI events", () => {
    const m = model("basic", { pullRequests: prsOf("basic") });
    expect(m.events.some((e) => e.kind === "ci" && /^passed on PR !\d+ in /.test(e.text))).toBe(
      true,
    );
  });

  it("kinds: counts in the fixed order, only those with events", () => {
    const m = model("agile", { updates: updatesOf("agile"), pullRequests: prsOf("agile") });
    expect(m.kinds.map((k) => k.kind)).toEqual(
      ["states", "pullRequests", "reviews", "ci"].filter((k) =>
        m.events.some((e) => e.group === k),
      ),
    );
    for (const k of m.kinds) {
      expect(k.count).toBe(m.events.filter((e) => e.group === k.kind).length);
      expect(k.label).toBe(
        { states: "States", pullRequests: "Pull requests", reviews: "Reviews", ci: "CI" }[k.kind],
      );
    }
    expect(m.kinds.reduce((n, k) => n + k.count, 0)).toBe(m.events.length);
    const dates = m.events.map((e) => Date.parse(e.date));
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
  });

  it("a PR whose iterations, threads or builds were not read gives only its own events", () => {
    const m = model("agile", { pullRequests: [{ pr: pr57 }] });
    expect(m.events.map((e) => e.kind)).toEqual(["prCreated"]);
  });

  it("spansYears when the events cover two calendar years", () => {
    const upd = (d: string) => ({
      fields: { "System.State": { newValue: "New" }, "System.ChangedDate": { newValue: d } },
    });
    const noon = (y: number) => new Date(y, 5, 15, 12).toISOString();
    expect(model("agile", { updates: [upd(noon(2025)), upd(noon(2026))] }).spansYears).toBe(true);
    expect(model("agile", { updates: [upd(noon(2026)), upd(noon(2026))] }).spansYears).toBe(false);
    expect(
      model("agile", { updates: [upd(noon(2025)), upd(noon(2026))] }).events.map((e) => e.year),
    ).toEqual([2026, 2025]);
  });

  it("dateText is FR-021's short text relative to now", () => {
    const m = model("agile", {
      updates: [
        {
          fields: {
            "System.State": { newValue: "New" },
            "System.ChangedDate": { newValue: new Date(NOW - 5 * 60_000).toISOString() },
          },
        },
      ],
    });
    expect(m.events[0]!.dateText).toBe("5 min ago");
  });
});
