import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { allCards } from "../../store/sidebarFacts";
import type { WorkItemCard } from "../myWork/model";
import { known, UNKNOWN, type PullRequestFact } from "../sidebar/inputs";
import { AS_OF, branchFacts, pullRequest } from "../sidebar/testing/facts";
import { buildItemTrack } from "./itemTrack";
import { pullRequestStations } from "./track";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];

/** The first item of the slug's recorded list, started, with no branch and no PR. */
const cardOf = (slug: ProjectSlug): WorkItemCard => {
  const c = allCards(listOf(slug))[0];
  if (!c) throw new Error(`no card in ${slug}`);
  return { ...c, branchRefs: [], pullRequestRefs: [] };
};
const withState = (card: WorkItemCard, category: WorkItemCard["category"]): WorkItemCard => ({
  ...card,
  category,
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
const build = (card: WorkItemCard, prs: PullRequestFact[], branches = branchFacts()) =>
  buildItemTrack({ card, pullRequests: facts(...prs), branches });

const draft = (id: number, over: Partial<PullRequestFact> = {}) =>
  pullRequest({ id, isDraft: true, publishedAt: undefined, statusId: "draft", ...over });
const merged = (id: number, over: Partial<PullRequestFact> = {}) =>
  pullRequest({ id, status: "completed", closedAt: "2026-11-14T10:00:00Z", ...over });

describe.each(SLUGS)("buildItemTrack on %s", (slug) => {
  const base = cardOf(slug);

  it("US1.1: a failed-CI PR and a draft PR: two tracks, in that order, with their own stations", () => {
    const a = pullRequest({ id: 123, ci: "failed" });
    const b = draft(124);
    const t = build(withPr(base, b, a), [b, a]);
    expect(t.prs.map((p) => [p.id, p.status])).toEqual([
      [123, "active"],
      [124, "draft"],
    ]);
    expect(t.open).toBe(2);
    expect(t.merged).toBe(0);
    expect(t.prs[0]!.stations).toEqual(pullRequestStations(a));
    expect(t.prs[1]!.stations).toEqual(pullRequestStations(b));
    expect(t.prs[0]!.stations.map((s) => s.state)).toContain("yourMove");
    expect(t.prs[1]!.stations.map((s) => s.state)).toContain("inFlight");
  });

  it("US1.2: one active and two merged: one open, '2 merged'", () => {
    const a = pullRequest({ id: 1 });
    const t = build(withPr(base, merged(2), a, merged(3)), [merged(2), a, merged(3)]);
    expect(t.prs.map((p) => p.status)).toEqual(["active", "completed", "completed"]);
    expect(t.open).toBe(1);
    expect(t.merged).toBe(2);
    expect(t.hint).toBeUndefined();
  });

  it("US1.3 and US1.4: only merged PRs (also after a reopen): '1 merged', no open track", () => {
    const m = merged(5);
    const t = build(withPr(base, m), [m]);
    expect(t.open).toBe(0);
    expect(t.merged).toBe(1);
    expect(t.prs).toHaveLength(1);
    expect(t.prs[0]!.status).toBe("completed");
    expect(t.hint).toBeUndefined();
    expect(t.notKnown).toBeUndefined();
  });
});

describe("buildItemTrack: order (FR-003)", () => {
  const base = cardOf("agile");

  it("active, then draft, then completed; then the repository open in VS Code; then the most recent", () => {
    const old = pullRequest({ id: 1, publishedAt: "2026-11-01T00:00:00Z" });
    const fresh = pullRequest({ id: 2, publishedAt: "2026-11-10T00:00:00Z" });
    const other = pullRequest({
      id: 3,
      repoId: "repo-2",
      publishedAt: "2026-11-11T00:00:00Z",
    });
    const d = draft(4);
    const m = merged(5);
    const prs = [m, d, other, old, fresh];
    const card = withPr(base, ...prs);
    expect(build(card, prs).prs.map((p) => p.id)).toEqual([3, 2, 1, 4, 5]);
    // The open repository goes first among equals.
    const open = branchFacts({ current: known({ repoId: "repo-1", branch: "x" }, AS_OF) });
    expect(build(card, prs, open).prs.map((p) => p.id)).toEqual([2, 1, 3, 4, 5]);
    const openOther = branchFacts({ current: known({ repoId: "REPO-2", branch: "x" }, AS_OF) });
    expect(build(card, prs, openOther).prs.map((p) => p.id)).toEqual([3, 2, 1, 4, 5]);
  });
});

describe("buildItemTrack: edge cases", () => {
  const base = cardOf("agile");

  it("an abandoned PR is never drawn nor counted", () => {
    const x = pullRequest({ id: 9, status: "abandoned" });
    const t = build(withPr(base, x), [x]);
    expect(t).toMatchObject({ prs: [], open: 0, merged: 0 });
    expect(t.notKnown).toBeUndefined();
    expect(t.hint).toBeUndefined();
  });

  it("a PR not yet read is not drawn and not claimed; with a read one, only that one shows", () => {
    const read = pullRequest({ id: 1 });
    const unread = pullRequest({ id: 2 });
    const t = build(withPr(base, read, unread), [read]);
    expect(t.prs.map((p) => p.id)).toEqual([1]);
    expect(t.notKnown).toBeUndefined();
  });

  it("every PR unread: not known, no track", () => {
    const t = build(withPr(base, pullRequest({ id: 2 })), []);
    expect(t).toMatchObject({ prs: [], open: 0, merged: 0, notKnown: true });
    const unknown = buildItemTrack({
      card: withPr(base, pullRequest({ id: 2 })),
      pullRequests: { mine: UNKNOWN, linked: UNKNOWN },
      branches: branchFacts(),
    });
    expect(unknown.notKnown).toBe(true);
  });

  it("a PR linked to a task row counts as the item's (the card's refs hold both)", () => {
    const p = pullRequest({ id: 7, ci: "failed" });
    const card = withPr(base, p, p); // item and row link the same PR: counted once
    expect(build(card, [p]).prs).toHaveLength(1);
  });

  it("a Removed item has no track", () => {
    const p = pullRequest({ id: 1 });
    const t = build(withState(withPr(base, p), "Removed"), [p]);
    expect(t).toEqual({ prs: [], open: 0, merged: 0, removed: true });
  });

  it("more open PRs than the card fits: the item track keeps them all", () => {
    const prs = [1, 2, 3, 4, 5].map((id) => pullRequest({ id }));
    const t = build(withPr(base, ...prs), prs);
    expect(t.prs).toHaveLength(5);
    expect(t.open).toBe(5);
  });
});

describe("buildItemTrack: branch hint (FR-005)", () => {
  const started = withState(cardOf("agile"), "InProgress");

  it("started, no PR: no branch yet, local branch, or the pushed branch's name", () => {
    expect(build(started, []).hint).toBe("No branch yet");
    const local = branchFacts({
      current: known({ repoId: "repo-1", branch: `feature/${started.id}-x` }, AS_OF),
    });
    expect(build(started, [], local).hint).toBe("Local branch");
    const pushed = { ...started, branchRefs: [{ repoId: "repo-1", branch: "feature/x" }] };
    expect(build(pushed, []).hint).toBe("feature/x");
  });

  it("Resolved counts as started", () => {
    expect(build(withState(started, "Resolved"), []).hint).toBe("No branch yet");
  });

  it("unknown branch facts: no hint", () => {
    const t = buildItemTrack({
      card: started,
      pullRequests: facts(),
      branches: { current: UNKNOWN, worktrees: UNKNOWN },
    });
    expect(t.hint).toBeUndefined();
  });

  it("not started: nothing; with a PR: no hint", () => {
    expect(build(withState(started, "Proposed"), []).hint).toBeUndefined();
    expect(build(withState(started, "Completed"), []).hint).toBeUndefined();
    const p = pullRequest({ id: 1 });
    expect(build(withPr(started, p), [p]).hint).toBeUndefined();
  });
});
