import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { allCards } from "../../store/sidebarFacts";
import type { TaskRow, WorkItemCard } from "../myWork/model";
import { known, UNKNOWN, type PullRequestFact } from "../sidebar/inputs";
import { AS_OF, branchFacts, pullRequest } from "../sidebar/testing/facts";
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
    expect(t.stations[1]!.note).toBe("draft");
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
    expect(f.note).toBe(state);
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
    expect(t.stations[5]!.note).toBe("removed");
    expect(t.stations.slice(0, 5).every((s) => s.note === undefined)).toBe(true);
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

  it("a started item with git unknown says nothing about local branches", () => {
    const t = buildTrack({
      card: at("agile", bare("agile"), "Active"),
      process: processModelOf("agile"),
      pullRequests: facts(),
      branches: { current: UNKNOWN, worktrees: UNKNOWN },
    });
    expect(t.stations[0]!.note).toBeUndefined();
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
    expect(s.note).toContain("User 2's move");
    expect(states(t)).not.toContain("yourMove");
  });
});
