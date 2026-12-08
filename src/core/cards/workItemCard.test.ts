import { buildTeamPalette, parseTeamColors } from "./teamColors";
import { buildItemTrack } from "../track/itemTrack";
import { formatMoment } from "../track/stationDates";
import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { allCards } from "../../store/sidebarFacts";
import type { WorkItemCard } from "../myWork/model";
import { NO_PULL_REQUEST_FACTS, known, UNKNOWN } from "../sidebar/inputs";
import { AS_OF, branchFacts, pullRequest } from "../sidebar/testing/facts";
import {
  asleepOfCard,
  buildWorkItemCard,
  fillFieldsOf,
  linksOf,
  priorityOf,
  taskBranchOf,
  teamOf,
  type WorkItemCardInput,
} from "./workItemCard";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];

const input = (slug: ProjectSlug, card: WorkItemCard, over: Partial<WorkItemCardInput> = {}) => ({
  card,
  process: processModelOf(slug),
  pullRequests: NO_PULL_REQUEST_FACTS,
  branches: branchFacts(),
  ...over,
});
const cards = (slug: ProjectSlug) => allCards(listOf(slug));

describe("buildWorkItemCard on the four processes (018 FR-001, FR-002)", () => {
  it.each(SLUGS)(
    "%s: every card carries its type, level, state and category from the data",
    (slug) => {
      for (const card of cards(slug)) {
        const m = buildWorkItemCard(input(slug, card));
        expect(m).toMatchObject({
          key: String(card.id),
          workItem: card.id,
          id: String(card.id),
          type: card.type,
          level: card.level,
          title: card.title,
          state: card.state,
          category: card.category,
          tags: card.tags,
        });
        expect(m.fold.filter((r) => r.kind === "task")).toHaveLength(
          card.rows.filter((r) => r.category !== "Removed").length,
        );
        expect(m.itemTrack.prs).toEqual([]);
        expect(m.asleep).toBeUndefined();
      }
    },
  );

  it("the assignee: name, person key and uniqueName; none is unassigned", () => {
    const card = cards("agile")[0]!;
    const who = { displayName: "User 1", personKey: "k1", uniqueName: "user-1@example.test" };
    const m = buildWorkItemCard(input("agile", { ...card, assignee: who }));
    expect(m.assignee).toEqual({ name: "User 1", person: "k1", uniqueName: "user-1@example.test" });
    const { assignee: _a, ...bare } = card;
    expect(buildWorkItemCard(input("agile", bare)).assignee).toBeUndefined();
  });

  it("somebody else's item is read-only; the user's is not", () => {
    const card = cards("agile")[0]!;
    expect(buildWorkItemCard(input("agile", { ...card, notAssignedToMe: true })).readOnly).toBe(
      true,
    );
    expect(buildWorkItemCard(input("agile", { ...card, notAssignedToMe: false })).readOnly).toBe(
      undefined,
    );
  });

  it("the here mark and its kind", () => {
    const card = cards("agile")[0]!;
    expect(buildWorkItemCard(input("agile", card)).here).toBe(false);
    expect(buildWorkItemCard(input("agile", card, { here: "worktree" }))).toMatchObject({
      here: true,
      hereKind: "worktree",
    });
  });

  it("the parent shows unless it is a card of the view", () => {
    const card: WorkItemCard = {
      ...cards("agile")[0]!,
      breadcrumb: [
        { id: 1, type: "Top", title: "Top" },
        { id: 2, type: "Mid", title: "Mid" },
      ],
    };
    expect(buildWorkItemCard(input("agile", card)).parent).toEqual({
      id: 2,
      title: "Mid",
      type: "Mid",
    });
    expect(
      buildWorkItemCard(input("agile", card, { visibleIds: new Set([2]) })).parent,
    ).toBeUndefined();
  });

  it("the open predecessors are blockers, and a card with none has none", () => {
    const card: WorkItemCard = {
      ...cards("agile")[0]!,
      waitingOn: [
        { id: 7, title: "First", state: "Active", category: "InProgress", assignee: "User 2" },
      ],
    };
    expect(buildWorkItemCard(input("agile", card)).blockers).toEqual([
      { kind: "waits", text: "Waits on #7 · User 2 · Active" },
    ]);
    expect(buildWorkItemCard(input("agile", { ...card, waitingOn: [] })).blockers).toEqual([]);
  });

  it("the chain is built from the card's deps: types and states from the process, no chain without deps", () => {
    const sprint = { name: "Iteration 2", start: "2026-11-09", finish: "2026-11-20" };
    const card: WorkItemCard = {
      ...cards("agile")[0]!,
      deps: {
        sprint,
        predecessors: [
          {
            id: 7,
            title: "First",
            type: cards("agile")[0]!.type,
            state: "Active",
            category: "InProgress",
            sprint: { name: "Iteration 3", start: "2026-11-23", finish: "2026-12-04" },
          },
        ],
        successors: [{ id: 9 }],
      },
    };
    const chain = buildWorkItemCard(input("agile", card)).chain!;
    expect(chain.lines.map((l) => [l.dir, l.id, l.held])).toEqual([
      ["up", 7, true],
      ["self", card.id, true],
      ["down", 9, false],
    ]);
    expect(chain.lines[0]).toMatchObject({ tone: "red", sprint: "I3" });
    expect(chain.lines[0]?.type?.name).toBe(card.deps!.predecessors[0]!.type);
    expect(chain.notes).toHaveLength(1);
    const { deps: _deps, ...bare } = card;
    expect(buildWorkItemCard(input("agile", bare)).chain).toBeUndefined();
  });

  it("a linked item whose type the process does not know has no colour: none is made up (II)", () => {
    const card: WorkItemCard = {
      ...cards("agile")[0]!,
      deps: {
        predecessors: [
          {
            id: 7,
            title: "First",
            type: "Type nobody defined",
            state: "Active",
            category: "InProgress",
          },
        ],
        successors: [],
      },
    };
    const line = buildWorkItemCard(input("agile", card)).chain!.lines[0]!;
    expect(line.type).toEqual({ name: "Type nobody defined", icon: "" });
    expect(line.type).not.toHaveProperty("color");
  });

  it("the tasks line counts by category, the removed ones left out", () => {
    const row = (id: number, category: WorkItemCard["category"]) => ({
      id,
      title: "t",
      type: "T",
      state: "s",
      category,
      mine: true,
      depth: 1 as const,
    });
    const card: WorkItemCard = {
      ...cards("agile")[0]!,
      rows: [row(1, "Proposed"), row(2, "InProgress"), row(3, "Completed"), row(4, "Removed")],
      pullRequestRefs: [{ repoId: "r", id: 1 }],
    };
    expect(buildWorkItemCard(input("agile", card)).tasks).toEqual({
      todo: 1,
      doing: 1,
      done: 1,
      prs: 1,
    });
    expect(buildWorkItemCard(input("agile", { ...card, rows: [] })).tasks).toBeUndefined();
  });
});

describe("the fold (018 FR-003)", () => {
  const row = (
    id: number,
    category: WorkItemCard["category"],
    prs: WorkItemCard["pullRequestRefs"] = [],
  ) => ({
    id,
    title: `Task ${id}`,
    type: "T",
    state: "s",
    category,
    mine: true,
    depth: 1 as const,
    ...(prs.length ? { pullRequestRefs: prs } : {}),
  });
  const pulls = (...prs: ReturnType<typeof pullRequest>[]) => ({
    mine: known([], AS_OF),
    linked: known(Object.fromEntries(prs.map((p) => [p.key, p])), AS_OF),
  });
  const base = cards("agile")[0]!;

  it.each(SLUGS)("%s: tasks and PRs, tasks first, then the PRs linked to no task", (slug) => {
    const a = pullRequest({ id: 1, ci: "failed" });
    const b = pullRequest({ id: 2, isDraft: true });
    const c = pullRequest({ id: 3, status: "completed" });
    const card: WorkItemCard = {
      ...cards(slug)[0]!,
      rows: [
        row(10, "InProgress", [{ repoId: "repo-1", id: 1 }]),
        row(11, "Proposed"),
        row(12, "Removed"),
      ],
      pullRequestRefs: [
        { repoId: "repo-1", id: 1 },
        { repoId: "repo-1", id: 2 },
        { repoId: "repo-1", id: 3 },
      ],
    };
    const m = buildWorkItemCard(input(slug, card, { pullRequests: pulls(a, b, c) }));
    expect(m.fold).toEqual([
      {
        kind: "task",
        id: 10,
        title: "Task 10",
        category: "InProgress",
        prs: [
          { id: 1, repoId: "repo-1", chip: "ciFailed", open: true, draft: false, workItems: [] },
        ],
      },
      { kind: "task", id: 11, title: "Task 11", category: "Proposed", prs: [] },
      {
        kind: "pullRequest",
        id: 2,
        title: "Pull request 2",
        person: { name: "User 1" },
        prs: [{ id: 2, repoId: "repo-1", chip: "draft", open: true, draft: true, workItems: [] }],
      },
      {
        kind: "pullRequest",
        id: 3,
        title: "Pull request 3",
        person: { name: "User 1" },
        prs: [
          { id: 3, repoId: "repo-1", chip: "completed", open: false, draft: false, workItems: [] },
        ],
      },
    ]);
  });

  it("a task row carries its assignee and its person key; a PR row, its author", () => {
    const key = "ab.cdef";
    const a = pullRequest({ id: 1, author: "User 2", personKey: key, workItemIds: [5, 6] });
    const card: WorkItemCard = {
      ...base,
      rows: [
        {
          ...row(10, "InProgress"),
          assignee: { displayName: "User 3", personKey: key },
        },
      ],
      pullRequestRefs: [{ repoId: "repo-1", id: 1 }],
    };
    const m = buildWorkItemCard(input("agile", card, { pullRequests: pulls(a) }));
    expect(m.fold[0]?.person).toEqual({ name: "User 3", person: key });
    expect(m.fold[1]?.person).toEqual({ name: "User 2", person: key });
    expect(m.fold[1]?.prs[0]).toMatchObject({ workItems: [5, 6], open: true, draft: false });
  });

  it("no tasks and no PRs: no fold and no tasks line counts", () => {
    const m = buildWorkItemCard(input("agile", { ...base, rows: [], pullRequestRefs: [] }));
    expect(m.fold).toEqual([]);
    expect(m.tasks).toBeUndefined();
  });

  it("a PR the store does not know (an unreadable repository) is left out, silently", () => {
    const card: WorkItemCard = {
      ...base,
      rows: [row(10, "Proposed", [{ repoId: "other", id: 9 }])],
      pullRequestRefs: [{ repoId: "other", id: 9 }],
    };
    const m = buildWorkItemCard(input("agile", card, { pullRequests: pulls(pullRequest()) }));
    expect(m.fold).toEqual([
      { kind: "task", id: 10, title: "Task 10", category: "Proposed", prs: [] },
    ]);
    const unknown = buildWorkItemCard(input("agile", { ...card, rows: [] }));
    expect(unknown.fold).toEqual([]);
  });
});

describe("your move and the tone (FR-001)", () => {
  it("a PR of the user with CI failed is the user's move: amber", () => {
    const pr = pullRequest({ mine: true, status: "active", isDraft: false, ci: "failed" });
    const card: WorkItemCard = {
      ...cards("agile")[0]!,
      pullRequestRefs: [{ repoId: pr.repoId, id: pr.id }],
    };
    const m = buildWorkItemCard(
      input("agile", card, {
        pullRequests: { mine: known([pr], AS_OF), linked: known({ [pr.key]: pr }, AS_OF) },
      }),
    );
    expect(m.yourMove).toBe(true);
    expect(m.tone).toBe("amber");
  });

  it("unknown pull requests: no move claimed", () => {
    const card = { ...cards("agile")[0]!, pullRequestRefs: [{ repoId: "r", id: 1 }] };
    const m = buildWorkItemCard(
      input("agile", card, { pullRequests: { mine: UNKNOWN, linked: UNKNOWN } }),
    );
    expect(m.yourMove).toBe(false);
  });

  describe("the item track and the next step (038 US1, US2)", () => {
    const agileCard = () => ({ ...cards("agile")[0]!, category: "InProgress" as const });
    const modelOf = (prs: ReturnType<typeof pullRequest>[], card = agileCard()) =>
      buildWorkItemCard(
        input(
          "agile",
          { ...card, pullRequestRefs: prs.map((p) => ({ repoId: p.repoId, id: p.id })) },
          {
            pullRequests: {
              mine: known(
                prs.filter((p) => p.mine),
                AS_OF,
              ),
              linked: known(Object.fromEntries(prs.map((p) => [p.key, p])), AS_OF),
            },
          },
        ),
      );

    it("US1: a CI-failed active PR and a draft: two tracks", () => {
      const m = modelOf([
        pullRequest({ id: 124, isDraft: true, publishedAt: undefined, statusId: "draft" }),
        pullRequest({ id: 123, ci: "failed" }),
      ]);
      expect(m.itemTrack.prs.map((p) => [p.id, p.status])).toEqual([
        [123, "active"],
        [124, "draft"],
      ]);
      expect(m.itemTrack.more).toBe(0);
    });

    it("only merged PRs: '2 merged' and no track", () => {
      const done = (id: number) =>
        pullRequest({ id, status: "completed", closedAt: "2026-11-14T10:00:00Z" });
      const m = modelOf([done(1), done(2)]);
      expect(m.itemTrack.prs).toEqual([]);
      expect(m.itemTrack.merged).toBe(2);
    });

    it("more than 3 open PRs: the first 3 and '+N more'", () => {
      const m = modelOf([1, 2, 3, 4, 5].map((id) => pullRequest({ id })));
      expect(m.itemTrack.prs).toHaveLength(3);
      expect(m.itemTrack.open).toBe(5);
      expect(m.itemTrack.more).toBe(2);
    });

    it("US2: 'Fix CI · !123' is the user's move: amber", () => {
      const m = modelOf([pullRequest({ id: 123, ci: "failed" })]);
      expect(m.itemTrack.next?.text).toBe("Fix CI · !123");
      expect(m.yourMove).toBe(true);
      expect(m.tone).toBe("amber");
    });

    it("an item reopened after its merge is not the user's move", () => {
      const card = {
        ...agileCard(),
        state: "Active",
        fields: { "Microsoft.VSTS.Common.StateChangeDate": "2099-01-01T00:00:00Z" },
      };
      const m = modelOf(
        [pullRequest({ id: 7, status: "completed", closedAt: "2026-11-14T10:00:00Z" })],
        card,
      );
      expect(m.itemTrack.next?.kind).toBe("reopened");
      expect(m.yourMove).toBe(false);
      expect(m.tone).toBe("amber");
    });

    it("no next step: the tone comes from the category", () => {
      const m = buildWorkItemCard(input("agile", { ...agileCard(), category: "Completed" }));
      expect(m.itemTrack.next).toBeUndefined();
      expect(m.tone).toBe("green");
    });
  });

  it("a Completed item is faded and green", () => {
    const card: WorkItemCard = { ...cards("agile")[0]!, category: "Completed" };
    const m = buildWorkItemCard(input("agile", card));
    expect(m.faded).toBe(true);
    expect(m.tone).toBe("green");
  });
});

describe("the team badge (FR-006)", () => {
  it("shows only with two or more followed teams, for the team of the sprint", () => {
    expect(teamOf("Team A", ["Team A"])).toBeUndefined();
    expect(teamOf("Team A", undefined)).toBeUndefined();
    expect(teamOf(undefined, ["Team A", "Team B"])).toBeUndefined();
    expect(teamOf("Team Alpha", ["Team Alpha", "Team Beta"])).toMatchObject({
      name: "Team Alpha",
      initials: expect.any(String),
      colour: expect.any(Number),
    });
  });

  it("the configured colour reaches the card, the chain lines and the self line", () => {
    const base = cards("agile")[0]!;
    const card: WorkItemCard = {
      ...base,
      deps: {
        predecessors: [
          {
            id: 7,
            title: "First",
            type: "Type nobody defined",
            state: "Active",
            category: "InProgress",
            team: "Alpha Team",
          },
        ],
        successors: [],
      },
    };
    const m = buildWorkItemCard(
      input("agile", card, {
        team: "Beta Team",
        followedTeams: ["Alpha Team", "Beta Team"],
        teamColors: buildTeamPalette(
          ["Alpha Team", "Beta Team"],
          parseTeamColors({ "alpha team": "#112233", "Beta Team": "#445566" }),
        ),
      }),
    );
    expect(m.team?.override).toBe("#445566");
    const lines = m.chain!.lines;
    expect(lines.find((l) => l.id === 7)?.team?.override).toBe("#112233");
    expect(lines.find((l) => l.dir === "self")?.team?.override).toBe("#445566");
  });

  it("the card carries it", () => {
    const card = cards("agile")[0]!;
    const m = buildWorkItemCard(
      input("agile", card, { team: "Team B", followedTeams: ["Team A", "Team B"] }),
    );
    expect(m.team?.name).toBe("Team B");
    expect(
      buildWorkItemCard(input("agile", card, { team: "Team B", followedTeams: ["Team B"] })).team,
    ).toBeUndefined();
  });
});

describe("the priority (FR-012)", () => {
  const card = (fields: Record<string, unknown>): WorkItemCard => ({
    ...cards("agile")[0]!,
    fields,
  });
  it("only when the setting names a field the item has", () => {
    const c = card({ "Example.Priority": 2 });
    expect(priorityOf(c, "Example.Priority")).toBe("2");
    expect(priorityOf(c, "")).toBeUndefined();
    expect(priorityOf(c, undefined)).toBeUndefined();
    expect(priorityOf(c, "Example.Other")).toBeUndefined();
    expect(priorityOf(card({ "Example.Priority": "High" }), " Example.Priority ")).toBe("High");
    expect(priorityOf(card({ "Example.Priority": null }), "Example.Priority")).toBeUndefined();
  });

  it("the card carries it only with the setting", () => {
    const c = card({ "Example.Priority": 1 });
    expect(
      buildWorkItemCard(input("agile", c, { priorityField: "Example.Priority" })).priority,
    ).toBe("1");
    expect(buildWorkItemCard(input("agile", c)).priority).toBeUndefined();
  });
});

describe("asleepOfCard (018 FR-012)", () => {
  // Monday 2 November 2026, noon; "now" is Thursday noon: Tue, Wed, Thu are 3 idle working days.
  const changed = new Date(2026, 10, 2, 12).toISOString();
  const now = new Date(2026, 10, 5, 12).getTime();
  const card = (category: string, date: unknown = changed) =>
    ({ category, fields: date === null ? {} : { "System.ChangedDate": date } }) as never;

  it("is off at 0 or without a setting", () => {
    expect(asleepOfCard(card("InProgress"), 0, now)).toBeUndefined();
    expect(asleepOfCard(card("InProgress"), undefined, now)).toBeUndefined();
  });

  it("needs an in-progress item with a valid change date", () => {
    expect(asleepOfCard(card("Proposed"), 1, now)).toBeUndefined();
    expect(asleepOfCard(card("Completed"), 1, now)).toBeUndefined();
    expect(asleepOfCard(card("InProgress", null), 1, now)).toBeUndefined();
    expect(asleepOfCard(card("InProgress", "nope"), 1, now)).toBeUndefined();
  });

  it("sleeps at the threshold, not under it", () => {
    expect(asleepOfCard(card("InProgress"), 4, now)).toBeUndefined();
    expect(asleepOfCard(card("InProgress"), 3, now)).toEqual({
      text: "zZ 3d",
      title: "No change for 3 working days",
    });
    expect(asleepOfCard(card("InProgress"), 1, now)?.text).toBe("zZ 3d");
  });

  it("does not count the weekend", () => {
    const friday = new Date(2026, 10, 6, 12).toISOString();
    const monday = new Date(2026, 10, 9, 12).getTime();
    expect(asleepOfCard(card("InProgress", friday), 1, monday)?.text).toBe("zZ 1d");
  });
});

describe("duplicate links (021 FR-016)", () => {
  const card = cards("agile")[0]!;
  it("both directions, with the other item's state; none without links", () => {
    const { duplicateItems: _d, ...plain } = card;
    expect(buildWorkItemCard(input("agile", plain)).links).toBeUndefined();
    const withLinks: WorkItemCard = {
      ...card,
      duplicateItems: {
        of: { id: 67190, title: "Original", state: "Done" },
        by: [{ id: 7 }, { id: 8, title: "Copy", state: "New" }],
      },
    };
    expect(buildWorkItemCard(input("agile", withLinks)).links).toEqual([
      { id: 67190, text: "Duplicate of #67190 · Done", tip: "#67190 Original · Done" },
      { id: 7, text: "Duplicated by #7", tip: "#7" },
      { id: 8, text: "Duplicated by #8 · New", tip: "#8 Copy · New" },
    ]);
    expect(linksOf({})).toEqual([]);
  });
});

describe("segment dates (021 FR-013)", () => {
  it("formats a moment like Mon 3 Dec 14:30 in local time; none without one", () => {
    expect(formatMoment(new Date(2026, 11, 3, 14, 30).toISOString())).toBe("Thu 3 Dec 14:30");
    expect(formatMoment(new Date(2026, 11, 7, 9, 5).toISOString())).toBe("Mon 7 Dec 09:05");
    expect(formatMoment(undefined)).toBeUndefined();
    expect(formatMoment("nonsense")).toBeUndefined();
  });

  it("the PR station carries its opening, Done its merge; the rest none", () => {
    const card = cards("agile").find((c) => c.pullRequestRefs.length > 0) ?? cards("agile")[0]!;
    const ref = { repoId: "repo-1", id: 5 };
    const pr = pullRequest({
      id: 5,
      status: "completed",
      createdAt: new Date(2026, 11, 3, 14, 30).toISOString(),
      closedAt: new Date(2026, 11, 4, 8, 0).toISOString(),
    });
    const i = input(
      "agile",
      { ...card, pullRequestRefs: [ref] },
      { pullRequests: { mine: known([pr], AS_OF), linked: known({ [pr.key]: pr }, AS_OF) } },
    );
    const t = buildItemTrack({
      card: i.card,
      process: i.process,
      pullRequests: i.pullRequests,
      branches: i.branches,
    });
    const by = Object.fromEntries(t.prs[0]!.stations.map((s) => [s.id, s.date]));
    expect(by).toMatchObject({ pullRequest: "Thu 3 Dec 14:30", merged: "Fri 4 Dec 08:00" });
    expect(by["branch"]).toBeUndefined();
    expect(by["ci"]).toBeUndefined();
    expect(
      buildWorkItemCard(input("agile", card)).itemTrack.prs.every((p) =>
        p.stations.every((s) => s.date === undefined),
      ),
    ).toBe(true);
  });
});

describe("the branch of a task (021 FR-014)", () => {
  const a = { repoId: "R1", branch: "feature/1" };
  const b = { repoId: "r1", branch: "feature/2" };
  it("names, here, worktree; none without a linked branch", () => {
    expect(taskBranchOf(undefined, branchFacts())).toBeUndefined();
    expect(taskBranchOf([a, b], branchFacts())).toEqual({
      names: ["feature/1", "feature/2"],
      here: false,
      worktree: false,
    });
    expect(
      taskBranchOf(
        [a, b],
        branchFacts({
          current: known({ repoId: "r1", branch: "feature/1" }, AS_OF),
          worktrees: known([{ repoId: "R1", branch: "feature/2", path: "/w" }], AS_OF),
        }),
      ),
    ).toEqual({ names: ["feature/1", "feature/2"], here: true, worktree: true });
  });
  it("no repository open: neither", () => {
    expect(taskBranchOf([a], { current: UNKNOWN, worktrees: UNKNOWN } as never)).toMatchObject({
      here: false,
      worktree: false,
    });
  });
});

describe("fillFields (029 FR-007)", () => {
  const card = (over: Partial<WorkItemCard> = {}): WorkItemCard => ({
    ...cards("agile")[0]!,
    type: "Bug",
    state: "Resolved",
    fields: {},
    ...over,
  });
  const entry = (over: Record<string, unknown> = {}) => ({
    referenceName: "Custom.Build",
    types: ["Bug"],
    states: ["Resolved"],
    source: { kind: "command" as const, command: "x" },
    suffix: "",
    clearWhenReopened: false,
    ...over,
  });
  const typeFieldsOf = () => [{ name: "Build", referenceName: "Custom.Build" }];
  const of = (c: WorkItemCard, over: Partial<WorkItemCardInput> = {}) =>
    fillFieldsOf({ ...input("agile", c), fillEntries: [entry()], typeFieldsOf, ...over });

  it("names the entries that apply", () => {
    expect(of(card())).toEqual(["Custom.Build"]);
    const m = buildWorkItemCard({
      ...input("agile", card()),
      fillEntries: [entry()],
      typeFieldsOf,
    });
    expect(m.fillFields).toEqual(["Custom.Build"]);
  });
  it("nothing without entries, a type that lacks the field, or an unread type", () => {
    expect(of(card(), { fillEntries: [] })).toEqual([]);
    expect(of(card(), { typeFieldsOf: () => [] })).toEqual([]);
    expect(of(card(), { typeFieldsOf: () => undefined })).toEqual([]);
    expect(buildWorkItemCard(input("agile", card())).fillFields).toBeUndefined();
  });
  it("type, state and a value of the field are respected", () => {
    expect(of(card({ type: "Task" }))).toEqual([]);
    expect(of(card({ state: "Active" }))).toEqual([]);
    expect(of(card({ fields: { "Custom.Build": "1.2" } }))).toEqual([]);
    expect(
      of(card({ type: "Task", state: "Active" }), {
        fillEntries: [entry({ types: [], states: [] })],
      }),
    ).toEqual(["Custom.Build"]);
  });
});
