import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { allCards } from "../../store/sidebarFacts";
import type { TaskRow, WorkItemCard } from "../myWork/model";
import { known, UNKNOWN, type PullRequestFact } from "../sidebar/inputs";
import { AS_OF, branchFacts, pullRequest } from "../sidebar/testing/facts";
import { projectAnswer } from "../../../test/fixtures";
import { DEFAULT_DETAILS_SETTINGS, type DetailsInputs } from "../details/inputs";
import { buildDetailsViewModel } from "../details/viewModel";
import { buildWorkItemCard } from "../cards/workItemCard";
import type { WorkItem } from "../myWork/model";
import { buildTrack } from "./track";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];
const REQ: Record<ProjectSlug, number> = {
  basic: 2,
  agile: 16,
  scrum: 24,
  cmmi: 36,
  "agile-custom": 51,
} as Record<ProjectSlug, number>;

const cardOf = (slug: ProjectSlug, id = REQ[slug]): WorkItemCard => {
  const c = allCards(listOf(slug)).find((x) => x.id === id);
  if (!c) throw new Error(`no card ${id} in ${slug}`);
  return c;
};
const at = (slug: ProjectSlug, card: WorkItemCard, state: string): WorkItemCard => {
  const s = processModelOf(slug)
    .types.find((x) => x.name === card.type)!
    .states.find((x) => x.name === state)!;
  return { ...card, state: s.name, category: s.category };
};
const row = (category: TaskRow["category"]): TaskRow => ({
  id: 900,
  title: "child",
  type: "Task",
  state: category,
  category,
  mine: true,
  depth: 1,
});

/** A card of `slug` with its own work: no branch, no PR, assigned to me, children closed. */
const bare = (slug: ProjectSlug, over: Partial<WorkItemCard> = {}): WorkItemCard => ({
  ...cardOf(slug),
  notAssignedToMe: false,
  unreadableChildren: 0,
  rows: [row("Completed")],
  branchRefs: [],
  pullRequestRefs: [],
  ...over,
});
const withPr = (card: WorkItemCard, ...prs: PullRequestFact[]): WorkItemCard => ({
  ...card,
  pullRequestRefs: prs.map((p) => ({ repoId: p.repoId, id: p.id })),
});
const facts = (...prs: PullRequestFact[]) => ({
  mine: known(
    prs.filter((p) => p.mine),
    AS_OF,
  ),
  linked: known(Object.fromEntries(prs.map((p) => [p.key, p])), AS_OF),
});

const track = (
  slug: ProjectSlug,
  card: WorkItemCard,
  prs: PullRequestFact[],
  branches = branchFacts(),
) =>
  buildTrack({
    card,
    process: processModelOf(slug),
    pullRequests: facts(...prs),
    branches,
  });
const states = (t: ReturnType<typeof track>) => t.stations.map((s) => s.state);

describe("buildTrack: each station (010 T055, 018 FR-004)", () => {
  it("six stations in order", () => {
    expect(track("agile", bare("agile"), []).stations.map((s) => s.id)).toEqual([
      "branch",
      "pullRequest",
      "ci",
      "review",
      "readyToMerge",
      "done",
    ]);
  });

  it("no branch and no PR: everything is not reached", () => {
    const t = track("agile", at("agile", bare("agile"), "New"), []);
    expect(states(t)).toEqual(Array(6).fill("notReached"));
    expect(t.lookAt).toBe("branch");
  });

  it("a linked branch passes Branch; a draft PR is in flight and CI is not reached", () => {
    const draft = pullRequest({
      id: 7,
      isDraft: true,
      publishedAt: undefined,
      statusId: "draft",
    });
    const t = track("agile", withPr(bare("agile"), draft), [draft]);
    expect(states(t).slice(0, 4)).toEqual(["passed", "inFlight", "notReached", "notReached"]);
    expect(t.stations[1]!.lead).toBe("draft");
    expect(t.caption).toBe("Pull request · draft");
  });

  it.each([
    ["failed", "yourMove"],
    ["partial", "yourMove"],
    ["running", "inFlight"],
    ["queued", "inFlight"],
    ["succeeded", "passed"],
    ["none", "notReached"],
    ["unknown", "notReached"],
  ] as const)("my published PR with CI %s: CI is %s", (ci, state) => {
    const pr = pullRequest({ id: 7, ci });
    expect(track("agile", withPr(bare("agile"), pr), [pr]).stations[2]!.state).toBe(state);
  });

  it("review: changes requested is my move; approvals in or completed passes; waiting is in flight", () => {
    const review = (over: Partial<PullRequestFact>) =>
      track("agile", withPr(bare("agile"), pullRequest({ id: 7, ...over })), [
        pullRequest({ id: 7, ...over }),
      ]).stations[3]!.state;
    expect(review({ changesRequested: true, approvals: "in" })).toBe("yourMove");
    expect(review({ approvals: "in" })).toBe("passed");
    expect(review({ approvals: "waiting" })).toBe("inFlight");
    expect(review({ approvals: "waiting", ci: "failed" })).toBe("inFlight"); // not waiting for CI
    expect(review({ status: "completed", approvals: "waiting" })).toBe("passed");
    expect(review({ approvals: undefined })).toBe("notReached");
  });

  it("ready to merge: blocked, auto-complete, my move, completed", () => {
    const ready = (over: Partial<PullRequestFact>) => {
      const pr = pullRequest({ id: 7, ...over });
      return track("agile", withPr(bare("agile"), pr), [pr]).stations[4]!.state;
    };
    expect(ready({ nothingBlocks: false })).toBe("notReached");
    expect(ready({ nothingBlocks: true, autoComplete: true })).toBe("inFlight");
    expect(ready({ nothingBlocks: true })).toBe("yourMove");
    expect(ready({ status: "completed", nothingBlocks: false })).toBe("passed");
  });

  it("a completed PR passes every station before Done", () => {
    const pr = pullRequest({
      id: 7,
      status: "completed",
      closedAt: AS_OF,
      ci: "none",
    });
    const t = track("agile", withPr(bare("agile"), pr), [pr]);
    expect(states(t).slice(0, 5)).toEqual(Array(5).fill("passed"));
  });
});

describe("buildTrack: Done on every process (research R3, FR-005)", () => {
  const done = pullRequest({ id: 7, status: "completed", closedAt: AS_OF });
  for (const slug of SLUGS) {
    it(`${slug}: your move at the first InProgress state; passed at Completed/Resolved category`, () => {
      const type = processModelOf(slug).types.find((t) => t.name === cardOf(slug).type)!;
      const first = type.states.find((s) => s.category === "InProgress")!;
      const card = at(slug, withPr(bare(slug), done), first.name);
      expect(track(slug, card, [done]).stations[5]!.state).toBe("yourMove");
      const closed = type.states.find((s) => s.category === "Completed");
      if (closed)
        expect(track(slug, at(slug, card, closed.name), [done]).stations[5]!.state).toBe("passed");
    });
  }

  it.each([
    ["agile", "Resolved"],
    ["cmmi", "Resolved"],
    ["agile-custom", "In Review"],
  ] as const)("%s: in flight with the state name at %s", (slug, state) => {
    const card = at(slug, withPr(bare(slug), done), state);
    const f = track(slug, card, [done]).stations[5]!;
    expect(f.state).toBe("inFlight");
    expect(f.lead).toBe(state);
  });

  it("Resolved is Done only with resolvedCountsAsDone, by category and never by name (FR-004)", () => {
    for (const slug of SLUGS) {
      const type = processModelOf(slug).types.find((x) => x.name === cardOf(slug).type)!;
      const resolved = type.states.find((s) => s.category === "Resolved");
      if (!resolved) continue;
      const card = at(slug, withPr(bare(slug), done), resolved.name);
      const input = {
        card,
        process: processModelOf(slug),
        pullRequests: facts(done),
        branches: branchFacts(),
      };
      expect(buildTrack(input).stations[5]!.state).not.toBe("passed");
      expect(buildTrack({ ...input, resolvedCountsAsDone: true }).stations[5]!.state).toBe(
        "passed",
      );
    }
  });

  it("an unknown PR means no finish", () => {
    const t = buildTrack({
      card: at("agile", withPr(bare("agile"), done), "Active"),
      process: processModelOf("agile"),
      pullRequests: { mine: UNKNOWN, linked: UNKNOWN },
      branches: branchFacts(),
    });
    expect(t.stations[5]!.state).toBe("notReached");
    expect(t.stations[1]!.state).toBe("notReached");
    expect(t.caption).toBe("");
  });

  it("a context card (not assigned to me) never has Done as my move", () => {
    const card = at("agile", withPr(bare("agile", { notAssignedToMe: true }), done), "Active");
    const f = track("agile", card, [done]).stations[5]!;
    expect(f.state).toBe("inFlight");
    expect(t(card)).not.toContain("yourMove");
    function t(c: WorkItemCard) {
      return track("agile", c, [done]).stations.map((s) => s.state);
    }
  });

  it("a Removed item: every station not reached, Done says removed", () => {
    const removed = {
      ...bare("agile"),
      category: "Removed" as const,
      state: "Removed",
    };
    const t = track("agile", removed, []);
    expect(states(t)).toEqual(Array(6).fill("notReached"));
    expect(t.caption).toBe("removed");
    expect(t.stations[5]!.lead).toBe("removed");
    expect(
      t.stations.slice(0, 5).every((s) => s.lead === undefined && s.detail === undefined),
    ).toBe(true);
  });

  it("broken is never produced", () => {
    const pr = pullRequest({ id: 7, ci: "failed", changesRequested: true });
    expect(states(track("agile", withPr(bare("agile"), pr), [pr]))).not.toContain("broken");
  });
});

describe("buildTrack: look at, followed PR, started items", () => {
  it("lookAt is the first yourMove, else the first not passed", () => {
    const failing = pullRequest({ id: 7, ci: "failed", approvals: "waiting" });
    const t = track("agile", withPr(bare("agile"), failing), [failing]);
    expect(t.lookAt).toBe("ci");
    expect(t.caption).toBe("CI · failed");
    const waiting = pullRequest({
      id: 8,
      approvals: "waiting",
      nothingBlocks: false,
    });
    expect(track("agile", withPr(bare("agile"), waiting), [waiting]).lookAt).toBe("review");
  });

  it("follows the PR of the open repository, else the latest active, else the latest completed", () => {
    const a = pullRequest({
      repoId: "repo-1",
      id: 1,
      publishedAt: "2026-11-01T00:00:00Z",
    });
    const b = pullRequest({
      repoId: "repo-2",
      id: 2,
      publishedAt: "2026-11-10T00:00:00Z",
    });
    const c = pullRequest({
      repoId: "repo-3",
      id: 3,
      status: "completed",
      closedAt: AS_OF,
    });
    const card = withPr(bare("agile"), a, b, c);
    const open = branchFacts({
      current: known({ repoId: "repo-1", branch: "x" }, AS_OF),
    });
    const t1 = track("agile", card, [a, b, c], open);
    expect(t1.followed).toBe(a.key);
    expect(t1.morePrs).toBe(1);
    expect(t1.caption).toContain("+1 PR");
    expect(track("agile", card, [a, b, c]).followed).toBe(b.key);
    expect(track("agile", withPr(bare("agile"), c), [c]).followed).toBe(c.key);
    expect(track("agile", withPr(bare("agile"), c), [c]).morePrs).toBeUndefined();
  });

  it("an abandoned PR alone leaves Pull request not reached", () => {
    const x = pullRequest({ id: 9, status: "abandoned" });
    expect(track("agile", withPr(bare("agile"), x), [x]).stations[1]!.state).toBe("notReached");
  });

  it("started items without a PR: no branch yet, local branch, branch pushed", () => {
    const started = at("agile", bare("agile"), "Active");
    expect(track("agile", started, []).caption).toBe("Branch · no branch yet");
    const local = branchFacts({
      current: known({ repoId: "repo-1", branch: `feature/${started.id}-x` }, AS_OF),
    });
    expect(track("agile", started, [], local).caption).toBe("Branch · local branch");
    const pushed = {
      ...started,
      branchRefs: [{ repoId: "repo-1", branch: "feature/x" }],
    };
    const t = track("agile", pushed, []);
    expect(t.stations[0]!.state).toBe("passed");
    expect(t.caption).toBe("Pull request · branch pushed");
  });

  it("a linked branch is the lead of Branch, marked as a branch name; no new fact is invented", () => {
    const card = {
      ...bare("agile"),
      branchRefs: [{ repoId: "repo-1", branch: "feature/x" }],
    };
    const b = track("agile", card, []).stations[0]!;
    expect(b).toMatchObject({ state: "passed", lead: "feature/x", leadIsBranch: true });
    expect(b.detail).toBeUndefined();
    const none = track("agile", at("agile", bare("agile"), "New"), []).stations[0]!;
    expect(none.lead).toBeUndefined();
    expect(none.leadIsBranch).toBeUndefined();
  });

  it("your own failed CI is a lead with no detail", () => {
    const pr = pullRequest({ id: 7, ci: "failed" });
    const ci = track("agile", withPr(bare("agile"), pr), [pr]).stations[2]!;
    expect(ci).toMatchObject({ state: "yourMove", lead: "failed" });
    expect(ci.detail).toBeUndefined();
  });

  it("a started item with git unknown says nothing about local branches", () => {
    const t = buildTrack({
      card: at("agile", bare("agile"), "Active"),
      process: processModelOf("agile"),
      pullRequests: facts(),
      branches: { current: UNKNOWN, worktrees: UNKNOWN },
    });
    expect(t.stations[0]!.lead).toBeUndefined();
  });

  it("a bug's PR counts for its card (FR-019): the card's refs are the item's and its rows'", () => {
    const pr = pullRequest({ id: 7, ci: "failed" });
    const card = withPr(bare("agile", { rows: [row("InProgress")] }), pr);
    expect(track("agile", card, [pr]).stations[2]!.state).toBe("yourMove");
  });
});

describe("buildTrack: someone else's pull request (story 3.6)", () => {
  const theirs = (over: Partial<PullRequestFact>) =>
    pullRequest({ id: 7, mine: false, author: "User 2", ...over });

  it.each([
    [{ ci: "failed" as const }, 2],
    [{ changesRequested: true }, 3],
    [{ nothingBlocks: true, autoComplete: false }, 4],
  ])("%j is in flight with User 2's move, never yourMove", (over, index) => {
    const pr = theirs(over);
    const t = track("agile", withPr(bare("agile"), pr), [pr]);
    const s = t.stations[index]!;
    expect(s.state).toBe("inFlight");
    expect(s.detail).toBe("User 2's move");
    expect(s.lead).toBeDefined();
    expect(states(t)).not.toContain("yourMove");
  });
});

// 018 T025: one track for the sidebar card and the Details panel (SC-003) and the US3 scenarios.

const FOUR: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi"];

/** The Details model of `card`, built from the same facts the sidebar card gets. */
function detailsOf(
  slug: ProjectSlug,
  card: WorkItemCard,
  prs: PullRequestFact[],
  resolvedCountsAsDone = false,
) {
  const w = projectAnswer<{ value: WorkItem[] }>(slug, "workitems.json").value[0]!;
  const inputs: DetailsInputs = {
    item: {
      ...w,
      project: String(w.fields["System.TeamProject"]),
      type: String(w.fields["System.WorkItemType"]),
      state: String(w.fields["System.State"]),
    },
    linked: [],
    sprints: [],
    fieldMeta: [],
    now: Date.UTC(2026, 10, 27, 12, 0, 0),
    settings: DEFAULT_DETAILS_SETTINGS,
    card,
    process: processModelOf(slug),
    prFacts: facts(...prs),
    branchFacts: branchFacts(),
    ...(resolvedCountsAsDone ? { resolvedCountsAsDone } : {}),
  };
  return buildDetailsViewModel(inputs).track!;
}

describe("the sidebar card and the Details model show the same stations (SC-003)", () => {
  it.each(FOUR)("%s: 10 items across the stations", (slug) => {
    const pending = pullRequest({ id: 3, ci: "running", nothingBlocks: false });
    const failed = pullRequest({ id: 4, ci: "failed" });
    const draft = pullRequest({ id: 5, isDraft: true });
    const ready = pullRequest({ id: 6, nothingBlocks: true, autoComplete: false });
    const merged = pullRequest({ id: 7, status: "completed" });
    const base = bare(slug);
    const cases: [WorkItemCard, PullRequestFact[]][] = [
      [base, []],
      [{ ...base, branchRefs: [{ repoId: "repo-1", name: "feature/1" } as never] }, []],
      [withPr(base, draft), [draft]],
      [withPr(base, pending), [pending]],
      [withPr(base, failed), [failed]],
      [withPr(base, ready), [ready]],
      [withPr(base, merged), [merged]],
      [withPr(base, pending, failed), [pending, failed]],
      [{ ...base, notAssignedToMe: true }, []],
      [{ ...base, category: "Removed" }, []],
    ];
    expect(cases).toHaveLength(10);
    for (const [card, prs] of cases) {
      const input = {
        card,
        process: processModelOf(slug),
        pullRequests: facts(...prs),
        branches: branchFacts(),
      };
      const onCard = buildWorkItemCard(input).track;
      const onDetails = detailsOf(slug, card, prs);
      expect(onDetails.stations).toEqual(onCard.stations);
      expect(onDetails.caption).toBe(onCard.caption);
    }
  });
});

describe("US3 scenarios", () => {
  it.each(FOUR)(
    "%s: a PR whose CI is running puts the CI station in flight and names it",
    (slug) => {
      const pr = pullRequest({ id: 3, ci: "running", nothingBlocks: false });
      const t = track(slug, withPr(bare(slug), pr), [pr]);
      expect(t.stations.find((s) => s.id === "ci")).toMatchObject({
        state: "inFlight",
        lead: "running",
      });
      expect(t.lookAt).toBe("ci");
      expect(t.caption).toContain("CI");
      expect(t.caption).toContain("running");
    },
  );

  it.each(FOUR)("%s: all PRs merged and every task closed: Done is my move", (slug) => {
    const first = processModelOf(slug)
      .types.find((x) => x.name === cardOf(slug).type)!
      .states.find((x) => x.category === "InProgress")!;
    const card = at(slug, bare(slug), first.name);
    const pr = pullRequest({ id: 3, status: "completed" });
    const t = track(slug, withPr(card, pr), [pr]);
    expect(t.stations.find((s) => s.id === "done")!.state).toBe("yourMove");
    expect(t.lookAt).toBe("done");
  });

  it.each(FOUR)("%s: Resolved is Done only with resolvedCountsAsDone", (slug) => {
    const type = processModelOf(slug).types.find((x) => x.name === cardOf(slug).type)!;
    const resolved = type.states.find((x) => x.category === "Resolved");
    if (!resolved) return; // this process has no Resolved category on this type
    const card = at(slug, bare(slug), resolved.name);
    const input = {
      card,
      process: processModelOf(slug),
      pullRequests: facts(),
      branches: branchFacts(),
    };
    const done = (on: boolean) =>
      buildTrack({ ...input, ...(on ? { resolvedCountsAsDone: true } : {}) }).stations.find(
        (s) => s.id === "done",
      )!.state;
    expect(done(false)).not.toBe("passed");
    expect(done(true)).toBe("passed");
    expect(detailsOf(slug, card, [], true).stations.find((s) => s.id === "done")!.state).toBe(
      "passed",
    );
  });
});

describe("025: a team rule lights the station (018)", () => {
  const warn = (concern: "pr" | "merge") => ({
    warnings: [{ text: "x", severity: "warning" as const, concern }],
  });

  it("a rule of the PR lights the pull request station, a mistake of its auto-complete the merge", () => {
    const pr = pullRequest({ id: 7, mine: true, rules: warn("pr") });
    expect(track("agile", withPr(bare("agile"), pr), [pr]).stations[1]).toMatchObject({
      state: "yourMove",
      lead: "team rule",
    });
    const auto = pullRequest({ id: 8, mine: true, rules: warn("merge") });
    expect(track("agile", withPr(bare("agile"), auto), [auto]).stations[4]).toMatchObject({
      state: "yourMove",
      lead: "auto-complete",
    });
  });

  it("nothing lit for a draft, someone else's PR or no rules", () => {
    for (const over of [{ isDraft: true }, { mine: false }, { rules: undefined }]) {
      const pr = pullRequest({ id: 7, mine: true, rules: warn("pr"), ...over });
      expect(track("agile", withPr(bare("agile"), pr), [pr]).stations[1]?.lead).not.toBe(
        "team rule",
      );
    }
  });
});
