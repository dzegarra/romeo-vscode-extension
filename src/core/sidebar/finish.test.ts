import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import type { TaskRow, WorkItemCard } from "../myWork/model";
import { allCards } from "../../store/sidebarFacts";
import { isFinish, movedAfterMerge } from "./finish";
import { known, UNKNOWN, type PullRequestFact } from "./inputs";
import { AS_OF, pullRequest } from "./testing/facts";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];

const cardOf = (slug: ProjectSlug, id: number): WorkItemCard => {
  const c = allCards(listOf(slug)).find((x) => x.id === id);
  if (!c) throw new Error(`no card ${id} in ${slug}`);
  return c;
};

const row = (category: TaskRow["category"], type = "Task"): TaskRow => ({
  id: 900,
  title: "child",
  type,
  state: category,
  category,
  mine: true,
  depth: 1,
});

/** A card with one linked PR (repo-1/7), every child closed, over `overrides`. */
const ready = (card: WorkItemCard, overrides: Partial<WorkItemCard> = {}): WorkItemCard => ({
  ...card,
  notAssignedToMe: false,
  unreadableChildren: 0,
  rows: [row("Completed"), row("Removed")],
  pullRequestRefs: [{ repoId: "repo-1", id: 7 }],
  ...overrides,
});

const completed = pullRequest({ id: 7, status: "completed", closedAt: AS_OF });
const linkedOf = (...prs: PullRequestFact[]) =>
  known(Object.fromEntries(prs.map((p) => [p.key, p])), AS_OF);

/** The card's state moved to `state` of its type in the process. */
const at = (slug: ProjectSlug, card: WorkItemCard, state: string): WorkItemCard => {
  const t = processModelOf(slug).types.find((x) => x.name === card.type)!;
  const s = t.states.find((x) => x.name === state);
  if (!s) throw new Error(`${card.type} has no state ${state} in ${slug}`);
  return { ...card, state: s.name, category: s.category };
};

// A requirement-level card of each fixture and its type's first InProgress state (research R3, V1).
const FIRST: Record<ProjectSlug, { id: number; first: string; proposed: string }> = {
  basic: { id: 2, first: "Doing", proposed: "To Do" },
  agile: { id: 16, first: "Active", proposed: "New" },
  scrum: { id: 24, first: "Committed", proposed: "New" },
  cmmi: { id: 36, first: "Active", proposed: "Proposed" },
  "agile-custom": { id: 51, first: "Active", proposed: "New" },
} as Record<ProjectSlug, { id: number; first: string; proposed: string }>;

describe("isFinish (010 T045, research R3)", () => {
  for (const slug of SLUGS) {
    const { id, first, proposed } = FIRST[slug];
    it(`${slug}: holds at the first InProgress state ("${first}") and at "${proposed}"`, () => {
      const process = processModelOf(slug);
      const card = ready(cardOf(slug, id));
      expect(isFinish(at(slug, card, first), process, linkedOf(completed))).toBe(true);
      expect(isFinish(at(slug, card, proposed), process, linkedOf(completed))).toBe(true);
    });
  }

  describe("moved after the last merge (a reopened bug, like 62972)", () => {
    const changedAt = (card: WorkItemCard, when: string): WorkItemCard => ({
      ...card,
      fields: { ...card.fields, "Microsoft.VSTS.Common.StateChangeDate": when },
    });
    const process = processModelOf("scrum");
    const base = at("scrum", ready(cardOf("scrum", 24)), "New");

    it("no finish when the state changed after the merge", () => {
      expect(isFinish(changedAt(base, "2026-11-22T15:48:47Z"), process, linkedOf(completed))).toBe(
        false,
      );
    });
    it("finish when the state changed before the merge", () => {
      expect(isFinish(changedAt(base, "2026-11-10T13:20:00Z"), process, linkedOf(completed))).toBe(
        true,
      );
    });
    it("unknown dates keep the finish (no state change date, a merge with no date)", () => {
      const noDate = { ...base, fields: {} };
      expect(isFinish(noDate, process, linkedOf(completed))).toBe(true);
      const undated = pullRequest({ id: 7, status: "completed" });
      expect(movedAfterMerge(changedAt(base, "2026-11-22T15:48:47Z"), [undated])).toBe(false);
    });
  });

  it.each([
    ["agile", 16, "Resolved"],
    ["cmmi", 36, "Resolved"],
    ["agile-custom", 51, "In Review"],
  ] as const)("%s: no finish at a later InProgress state (#%i %s)", (slug, id, state) => {
    const card = at(slug, ready(cardOf(slug, id)), state);
    expect(card.category).toBe("InProgress");
    expect(isFinish(card, processModelOf(slug), linkedOf(completed))).toBe(false);
  });

  it("no finish when the item is already Resolved or Completed (Finished is passed)", () => {
    const process = processModelOf("agile");
    expect(isFinish(ready(cardOf("agile", 20)), process, linkedOf(completed))).toBe(false);
    expect(isFinish(ready(cardOf("agile", 12)), process, linkedOf(completed))).toBe(false);
  });

  it("every linked PR must be completed: an active one blocks", () => {
    const process = processModelOf("scrum");
    const active = pullRequest({ id: 8 });
    const card = ready(cardOf("scrum", 24), {
      pullRequestRefs: [
        { repoId: "repo-1", id: 7 },
        { repoId: "repo-1", id: 8 },
      ],
    });
    expect(isFinish(card, process, linkedOf(completed, active))).toBe(false);
  });

  it("an abandoned PR does not block, but a merged one is needed", () => {
    const process = processModelOf("scrum");
    const abandoned = pullRequest({ id: 8, status: "abandoned" });
    const both = ready(cardOf("scrum", 24), {
      pullRequestRefs: [
        { repoId: "repo-1", id: 7 },
        { repoId: "repo-1", id: 8 },
      ],
    });
    expect(isFinish(both, process, linkedOf(completed, abandoned))).toBe(true);
    const onlyAbandoned = ready(cardOf("scrum", 24), {
      pullRequestRefs: [{ repoId: "repo-1", id: 8 }],
    });
    expect(isFinish(onlyAbandoned, process, linkedOf(abandoned))).toBe(false);
  });

  it("no linked PR: no finish (the reason is a merged PR)", () => {
    const card = ready(cardOf("scrum", 24), { pullRequestRefs: [] });
    expect(isFinish(card, processModelOf("scrum"), linkedOf(completed))).toBe(false);
  });

  it("a child still open blocks; a Resolved child (bug inside a card) is not closed", () => {
    const process = processModelOf("agile");
    const card = at("agile", ready(cardOf("agile", 16)), "Active");
    expect(
      isFinish(
        { ...card, rows: [row("Completed"), row("InProgress")] },
        process,
        linkedOf(completed),
      ),
    ).toBe(false);
    expect(
      isFinish(
        { ...card, rows: [row("Completed"), row("Resolved", "Bug")] },
        process,
        linkedOf(completed),
      ),
    ).toBe(false);
    expect(isFinish({ ...card, rows: [] }, process, linkedOf(completed))).toBe(true);
  });

  describe("unknowns mean no finish (FR-005, constitution II)", () => {
    const process = processModelOf("scrum");
    const card = ready(cardOf("scrum", 24));
    it("the linked PRs are unknown or failed", () => {
      expect(isFinish(card, process, UNKNOWN)).toBe(false);
      expect(isFinish(card, process, { status: "failed", reason: "network" })).toBe(false);
    });
    it("a linked PR is missing from the facts", () => {
      expect(isFinish(card, process, linkedOf())).toBe(false);
    });
    it("a child could not be read, or its state is not in the process", () => {
      expect(isFinish({ ...card, unreadableChildren: 1 }, process, linkedOf(completed))).toBe(
        false,
      );
      expect(isFinish({ ...card, rows: [row("Unknown")] }, process, linkedOf(completed))).toBe(
        false,
      );
    });
    it("the item's state or type is not in the process (no state order)", () => {
      expect(isFinish({ ...card, category: "Unknown" }, process, linkedOf(completed))).toBe(false);
      expect(isFinish({ ...card, type: "Gone type" }, process, linkedOf(completed))).toBe(false);
    });
  });

  it("not mine: a context card is never listed under finish (004/FR-004)", () => {
    const card = ready(cardOf("scrum", 24), { notAssignedToMe: true });
    expect(isFinish(card, processModelOf("scrum"), linkedOf(completed))).toBe(false);
  });

  it("matches linked PRs whatever the case of the repository id (prKey)", () => {
    const card = ready(cardOf("scrum", 24), { pullRequestRefs: [{ repoId: "REPO-1", id: 7 }] });
    expect(isFinish(card, processModelOf("scrum"), linkedOf(completed))).toBe(true);
  });
});
