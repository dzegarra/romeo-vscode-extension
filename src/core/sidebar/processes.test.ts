import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { NO_FILTERS } from "../../webview/protocol";
import { allCards } from "../../store/sidebarFacts";
import type { TaskRow, WorkItemCard } from "../myWork/model";
import { groupCurrentSprints } from "../sprints/group";
import type { Team } from "../sprints/model";
import { applyFilters } from "./filters";
import { isFinish } from "./finish";
import { known, type PullRequestFact } from "./inputs";
import { buildStrip } from "./strip";
import { AS_OF, branchFacts, pullRequest } from "./testing/facts";
import { buildTrack } from "../track/track";

// The same sidebar on every process (010 story 6, T061): what the sidebar shows is read from the
// recorded process of each project (constitution I), so the rules hold on Basic, Agile, Scrum,
// CMMI and a customised Agile. The pull requests are hand-made over the recorded work items.

const SATURDAY = "2026-11-14"; // the day the fixtures were recorded

const cardOf = (slug: ProjectSlug, id: number): WorkItemCard => {
  const c = allCards(listOf(slug)).find((x) => x.id === id);
  if (!c) throw new Error(`no card ${id} in ${slug}`);
  return c;
};

/** The card's state moved to `state` of its type in the process. */
const at = (slug: ProjectSlug, card: WorkItemCard, state: string): WorkItemCard => {
  const s = processModelOf(slug)
    .types.find((t) => t.name === card.type)!
    .states.find((x) => x.name === state);
  if (!s) throw new Error(`${card.type} has no state ${state} in ${slug}`);
  return { ...card, state: s.name, category: s.category };
};

const closedRow: TaskRow = {
  id: 900,
  title: "child",
  type: "Task",
  state: "closed",
  category: "Completed",
  mine: true,
  depth: 1,
};

const merged = pullRequest({ id: 7, status: "completed", closedAt: AS_OF });
const linked = known({ [merged.key]: merged } as Record<string, PullRequestFact>, AS_OF);

/** A card of mine whose only pull request is merged and whose children are closed. */
const mergedWork = (card: WorkItemCard): WorkItemCard => ({
  ...card,
  notAssignedToMe: false,
  unreadableChildren: 0,
  rows: [closedRow],
  pullRequestRefs: [{ repoId: "repo-1", id: 7 }],
});

const under = (slug: ProjectSlug, card: WorkItemCard) =>
  isFinish(mergedWork(card), processModelOf(slug), linked);

const trackOf = (slug: ProjectSlug, card: WorkItemCard, withPr = true) =>
  buildTrack({
    card,
    process: processModelOf(slug),
    pullRequests: {
      mine: known([], AS_OF),
      linked: withPr ? linked : known({}, AS_OF),
    },
    branches: branchFacts(),
  });

const panelOf = (slug: ProjectSlug) =>
  applyFilters({
    list: listOf(slug),
    process: processModelOf(slug),
    filters: NO_FILTERS,
    search: "",
  }).panel;

const stripOf = (teams: Team[]) => {
  const s = buildStrip({ groups: groupCurrentSprints(teams), today: SATURDAY });
  if (!s || "skeleton" in s) throw new Error("no strip");
  return s;
};

const closedIds = (slug: ProjectSlug) =>
  listOf(slug).groups.flatMap((g) => [...g.cards.closed, ...g.other.closed].map((c) => c.id));

describe("Basic (project my-basic-project)", () => {
  it("#2 has a track of six stations", () => {
    const card = cardOf("basic", 2);
    expect(card.type).toBe("Issue");
    expect(trackOf("basic", card, false).stations).toHaveLength(6);
  });

  it("the filters offer no Resolved or Removed state", () => {
    const categories = panelOf("basic").groups.state.map((v) => v.category);
    expect(categories).not.toContain("Resolved");
    expect(categories).not.toContain("Removed");
  });

  it("Finished is passed only at the Completed state", () => {
    const type = processModelOf("basic").types.find((t) => t.name === "Issue")!;
    for (const state of type.states) {
      const finished = trackOf("basic", at("basic", mergedWork(cardOf("basic", 2)), state.name))
        .stations[5]!;
      expect(finished.state === "passed", `${state.name} (${state.category})`).toBe(
        state.category === "Completed",
      );
    }
  });
});

describe("Agile (project my-agile-project)", () => {
  it("#21 is a row inside #12, not a card, and #12's track finds the pull request", () => {
    expect(allCards(listOf("agile")).some((c) => c.id === 21)).toBe(false);
    const parent = cardOf("agile", 12);
    expect(parent.rows.some((r) => r.id === 21)).toBe(true);
    expect(parent.pullRequestRefs.length).toBeGreaterThan(0);
  });

  it("#20 is a card: its Resolved state does not pass Finished by default", () => {
    const card = cardOf("agile", 20);
    expect(card.category).toBe("Resolved");
    expect(trackOf("agile", mergedWork(card)).stations[5]!.state).not.toBe("passed");
    const done = { ...card, category: "Completed" as const };
    expect(trackOf("agile", mergedWork(done)).stations[5]!.state).toBe("passed");
  });

  it("a User Story in Resolved is not under finish, and its Finished is in flight", () => {
    const story = at("agile", cardOf("agile", 12), "Resolved");
    expect(story.category).toBe("InProgress");
    expect(under("agile", story)).toBe(false);
    expect(trackOf("agile", mergedWork(story)).stations[5]).toMatchObject({
      state: "inFlight",
      lead: "Resolved",
    });
    // Its first InProgress state, with the same work, is under finish.
    expect(under("agile", at("agile", cardOf("agile", 12), "Active"))).toBe(true);
  });
});

describe("Scrum (project my-scrum-project)", () => {
  it("Bug #33 is a card with a track", () => {
    const card = cardOf("scrum", 33);
    expect(card.type).toBe("Bug");
    expect(card.level).toBe("requirement");
    expect(trackOf("scrum", card, false).stations).toHaveLength(6);
  });

  it("the filters offer no Resolved state", () => {
    expect(panelOf("scrum").groups.state.map((v) => v.category)).not.toContain("Resolved");
  });

  it("#24 in Committed is under finish", () => {
    const card = cardOf("scrum", 24);
    expect(card.state).toBe("Committed");
    expect(under("scrum", card)).toBe(true);
  });

  it("the default team and Team B give one strip, '1 with other dates'", () => {
    const s = stripOf([teamOf("scrum"), teamOf("scrum", "Team B")]);
    expect(s.name).toBe("Sprint 2");
    expect(s.teams).toEqual(["My Scrum project Team"]);
    expect(s.otherDates).toBe(1);
  });
});

describe("CMMI (project my-cmmi-project)", () => {
  it("#36 in Resolved is not under finish", () => {
    const card = at("cmmi", cardOf("cmmi", 36), "Resolved");
    expect(card.category).toBe("InProgress");
    expect(under("cmmi", card)).toBe(false);
    expect(under("cmmi", cardOf("cmmi", 36))).toBe(true);
  });

  it("the overlapping iterations give one strip, for the sprint the answer marks current", () => {
    const s = stripOf([teamOf("cmmi")]);
    expect(s.name).toBe("Iteration 1");
    expect(s.otherDates).toBe(0);
  });
});

describe("Custom (project my-custom-project, an inherited Agile)", () => {
  it("#51 in In Review is in flight, not under finish", () => {
    const card = cardOf("agile-custom", 51);
    expect(card.state).toBe("In Review");
    expect(card.category).toBe("InProgress");
    expect(under("agile-custom", card)).toBe(false);
    expect(trackOf("agile-custom", mergedWork(card)).stations[5]).toMatchObject({
      state: "inFlight",
      lead: "In Review",
    });
  });

  it("Spike #56 has a track and a type chip", () => {
    const card = cardOf("agile-custom", 56);
    expect(card.type).toBe("Spike");
    expect(trackOf("agile-custom", card, false).stations).toHaveLength(6);
    const chip = panelOf("agile-custom").groups.type.find((v) => v.value === "Spike");
    expect(chip?.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("a Bug in Released passes Finished and is folded", () => {
    const card = cardOf("agile-custom", 54);
    expect(card.state).toBe("Released");
    expect(card.category).toBe("Completed");
    expect(trackOf("agile-custom", mergedWork(card)).stations[5]!.state).toBe("passed");
    expect(closedIds("agile-custom")).toContain(54);
  });
});
