import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { allCards } from "../../store/sidebarFacts";
import type { TaskRow, WorkItemCard } from "../myWork/model";
import { known, type PullRequestFact } from "../sidebar/inputs";
import { AS_OF, branchFacts, pullRequest } from "../sidebar/testing/facts";
import { buildItemTrack } from "./itemTrack";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];
const CHANGED = "Microsoft.VSTS.Common.StateChangeDate";

/** A requirement-level card of each fixture and its type's first InProgress state. */
const FIRST: Record<string, { id: number; first: string; proposed: string }> = {
  basic: { id: 2, first: "Doing", proposed: "To Do" },
  agile: { id: 16, first: "Active", proposed: "New" },
  scrum: { id: 24, first: "Committed", proposed: "New" },
  cmmi: { id: 36, first: "Active", proposed: "Proposed" },
  "agile-custom": { id: 51, first: "Active", proposed: "New" },
};

const row: TaskRow = {
  id: 900,
  title: "child",
  type: "Task",
  state: "Completed",
  category: "Completed",
  mine: true,
  depth: 1,
};

const at = (slug: ProjectSlug, card: WorkItemCard, state: string): WorkItemCard => {
  const t = processModelOf(slug).types.find((x) => x.name === card.type)!;
  const s = t.states.find((x) => x.name === state);
  if (!s) throw new Error(`${card.type} has no state ${state} in ${slug}`);
  return { ...card, state: s.name, category: s.category };
};

const cardOf = (slug: ProjectSlug, state: string, over: Partial<WorkItemCard> = {}) => {
  const c = allCards(listOf(slug)).find((x) => x.id === FIRST[slug]!.id)!;
  return {
    ...at(slug, c, state),
    branchRefs: [],
    notAssignedToMe: false,
    unreadableChildren: 0,
    rows: [row],
    // Changed long before any merge unless a test says otherwise.
    fields: { [CHANGED]: "2026-01-01T00:00:00Z" },
    ...over,
  } as WorkItemCard;
};

const build = (
  slug: ProjectSlug,
  card: WorkItemCard,
  prs: PullRequestFact[],
  resolvedCountsAsDone?: boolean,
) =>
  buildItemTrack({
    card: { ...card, pullRequestRefs: prs.map((p) => ({ repoId: p.repoId, id: p.id })) },
    pullRequests: {
      mine: known(
        prs.filter((p) => p.mine),
        AS_OF,
      ),
      linked: known(Object.fromEntries(prs.map((p) => [p.key, p])), AS_OF),
    },
    branches: branchFacts(),
    process: processModelOf(slug),
    ...(resolvedCountsAsDone ? { resolvedCountsAsDone } : {}),
  }).next;

const merged = (id: number, over: Partial<PullRequestFact> = {}) =>
  pullRequest({ id, status: "completed", closedAt: "2026-11-14T10:00:00Z", ...over });
const failed = (id: number, over: Partial<PullRequestFact> = {}) =>
  pullRequest({ id, ci: "failed", ...over });

/** A state of the card's type past its first InProgress one, not Completed or Removed. */
const laterState = (slug: ProjectSlug): string => {
  const c = allCards(listOf(slug)).find((x) => x.id === FIRST[slug]!.id)!;
  const t = processModelOf(slug).types.find((x) => x.name === c.type)!;
  const s = t.states.find(
    (x) =>
      (x.category === "InProgress" || x.category === "Resolved") && x.name !== FIRST[slug]!.first,
  );
  // Basic has none: its Completed state also gives no next step.
  const name = s?.name ?? t.states.find((x) => x.category === "Completed")?.name;
  if (!name) throw new Error(`no later state in ${slug}`);
  return name;
};

describe.each(SLUGS)("nextStep on %s", (slug) => {
  const { first, proposed } = FIRST[slug]!;
  const later = laterState(slug);
  const card = cardOf(slug, first);

  it("US2.1: changes requested before ready: the first action in FR-006's order", () => {
    const a = pullRequest({ id: 123, changesRequested: true });
    const b = pullRequest({ id: 124 });
    expect(build(slug, card, [b, a])).toEqual({
      kind: "answerReview",
      pr: 123,
      text: "Answer review · !123",
      yourMove: true,
    });
  });

  it("failed CI on one PR beats a rule on an earlier one: 'Fix CI · !B'", () => {
    const rule = pullRequest({
      id: 1,
      rules: {
        warnings: [
          {
            rule: "titlePattern" as const,
            text: "x",
            severity: "warning" as const,
            concern: "pr" as const,
          },
        ],
      },
    });
    const ci = failed(2);
    expect(build(slug, card, [rule, ci])?.text).toBe("Fix CI · !2");
  });

  it("US2.2: all PRs merged and the finish rule holds: Finish, your move", () => {
    expect(build(slug, cardOf(slug, first), [merged(7)])).toEqual({
      kind: "finish",
      text: "Finish",
      yourMove: true,
    });
    expect(build(slug, cardOf(slug, proposed), [merged(7)])?.kind).toBe("finish");
  });

  it("US2.3: moved back to a starting state after the last merge: Reopened after merge", () => {
    const back = cardOf(slug, first, { fields: { [CHANGED]: "2026-11-22T15:48:47Z" } });
    expect(build(slug, back, [merged(7)])).toEqual({
      kind: "reopened",
      text: "Reopened after merge",
      yourMove: false,
    });
  });

  it("an open PR on a reopened item: FR-006 applies", () => {
    const back = cardOf(slug, first, { fields: { [CHANGED]: "2026-11-22T15:48:47Z" } });
    expect(build(slug, back, [merged(7), failed(8)])?.text).toBe("Fix CI · !8");
  });

  it("US2.4: an item not assigned to me with someone else's PR: no your move", () => {
    const other = cardOf(slug, first, { notAssignedToMe: true });
    const p = failed(5, { mine: false, author: "User 2" });
    const next = build(slug, other, [p]);
    expect(next?.yourMove).toBe(false);
    expect(next?.text).toBe("CI · failed, User 2's move · !5");
    expect(build(slug, other, [merged(7)])).toBeUndefined();
  });

  it("in flight: the station's name and lead with the PR number", () => {
    const p = pullRequest({ id: 124, approvals: "waiting", nothingBlocks: false });
    expect(build(slug, card, [p])).toEqual({
      kind: "inFlight",
      pr: 124,
      text: "Review · waiting for votes · !124",
      yourMove: false,
    });
    const running = pullRequest({ id: 3, ci: "running", nothingBlocks: false });
    expect(build(slug, card, [running])?.text).toBe("CI · running · !3");
  });

  it("complete and auto-complete", () => {
    expect(build(slug, card, [pullRequest({ id: 9 })])?.text).toBe("Complete · !9");
    const auto = pullRequest({ id: 9, autoComplete: true });
    expect(build(slug, card, [auto])?.kind).toBe("inFlight");
    const rule = pullRequest({
      id: 9,
      autoComplete: true,
      rules: {
        warnings: [
          {
            rule: "titlePattern" as const,
            text: "x",
            severity: "warning" as const,
            concern: "merge" as const,
          },
        ],
      },
    });
    expect(build(slug, card, [rule])?.text).toBe("Fix team rule · !9");
  });

  it("past the first state with everything merged, or nothing known: no step", () => {
    expect(build(slug, cardOf(slug, later), [merged(7)])).toBeUndefined();
    expect(build(slug, card, [])).toBeUndefined();
  });

  it("a Completed item has no step", () => {
    const done = cardOf(slug, first, { category: "Completed" });
    expect(build(slug, done, [failed(3)])).toBeUndefined();
  });
});

describe("resolvedCountsAsDone", () => {
  const resolved = (slug: ProjectSlug) => cardOf(slug, laterState(slug));
  it("a Resolved item counts as Completed when on", () => {
    const c = { ...resolved("agile"), category: "Resolved" as const };
    expect(build("agile", c, [failed(3)])?.text).toBe("Fix CI · !3");
    expect(build("agile", c, [failed(3)], true)).toBeUndefined();
  });
});
