import { describe, expect, it } from "vitest";
import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel, TeamBacklogModel } from "../process/model";
import {
  known,
  NO_BRANCH_FACTS,
  NO_PULL_REQUEST_FACTS,
  type BranchFacts,
  type PullRequestFact,
} from "../sidebar/inputs";
import type { TimelineModel, TimelineRow } from "../timeline/types";
import {
  categoryOfState,
  detailsMenuFlags,
  listItemInputs,
  menuEnvironment,
  pullRequestInputs,
  sameIds,
  sidebarMenuFlags,
  timelineMenuFlags,
  workItemInput,
  type MenuViewContext,
} from "./viewFlags";

const NOW = "2026-01-01T00:00:00Z";
const REPO = "repo-1";

const process: ProcessModel = {
  types: [
    {
      name: "Req",
      disabled: false,
      states: [
        { name: "New", category: "Proposed" },
        { name: "Done", category: "Completed" },
      ],
    },
    { name: "Job", disabled: false, states: [{ name: "Open", category: "InProgress" }] },
    { name: "Empty", disabled: false, states: [] },
  ],
  bugTypes: [],
  hiddenTypes: [],
};
const team: TeamBacklogModel = {
  levels: [
    { id: "r", name: "Requirements", rank: 1, kind: "requirement", types: ["Req"], hidden: false },
    { id: "t", name: "Tasks", rank: 2, kind: "task", types: ["Job"], hidden: false },
  ],
  bugPlacement: "requirements",
  bugTypes: ["Defect"],
  fieldRoles: {},
  otherTypes: [],
};
const branches: BranchFacts = {
  ...NO_BRANCH_FACTS,
  exists: known({ [`${REPO}/feature/24`]: true }, NOW),
  current: known({ repoId: REPO, branch: "feature/24" }, NOW),
  worktrees: known([], NOW),
  deletable: known([], NOW),
};
const ctx = (over: Partial<MenuViewContext> = {}): MenuViewContext => ({
  project: "project-1",
  process,
  branches,
  pullRequests: { mine: known([], NOW), linked: known({}, NOW) },
  ...over,
});

const pr = (over: Partial<PullRequestFact> = {}): PullRequestFact =>
  ({
    key: `${REPO}/51`,
    repoId: REPO,
    id: 51,
    sourceBranch: "feature/24",
    mine: true,
    isDraft: false,
    status: "active",
    ci: "failed",
    workItemIds: [24],
    ...over,
  }) as PullRequestFact;

const card = (over: Partial<WorkItemCard> = {}): WorkItemCard =>
  ({
    id: 24,
    type: "Req",
    category: "InProgress",
    rows: [{ id: 25, type: "Job", category: "InProgress" }],
    branchRefs: [{ repoId: REPO, branch: "feature/24" }],
    pullRequestRefs: [],
    ...over,
  }) as unknown as WorkItemCard;

const list = (cards: WorkItemCard[]) =>
  ({
    groups: [
      {
        sprint: {},
        teams: [{ id: "team-1", name: "Team 1" }],
        cards: { open: cards, closed: [] },
        other: { open: [], closed: [] },
      },
    ],
  }) as never;

describe("menuEnvironment", () => {
  it("the open repository is the one of the checked out branch; unknown without it", () => {
    expect(menuEnvironment(ctx()).openRepoId).toBe(REPO);
    expect(menuEnvironment(ctx({ branches: NO_BRANCH_FACTS })).openRepoId).toBeUndefined();
    expect(
      menuEnvironment(ctx({ branches: { ...branches, current: known(null, NOW) } })).openRepoId,
    ).toBeUndefined();
  });
});

describe("workItemInput", () => {
  it("takes the level and the task level from the team's backlog, not from a name", () => {
    expect(workItemInput({ id: 1, type: "Req", category: "Proposed" }, team, ctx())).toMatchObject({
      level: "requirement",
      hasTaskLevel: true,
      bugPlacement: "requirements",
      stateListKnown: true,
      closed: false,
      project: "project-1",
    });
    expect(workItemInput({ id: 1, type: "Defect", category: "Proposed" }, team, ctx()).level).toBe(
      "bug",
    );
  });

  it("without a team the level is other and nothing about tasks is claimed", () => {
    const input = workItemInput({ id: 1, type: "Req", category: "Unknown" }, undefined, ctx());
    expect(input.level).toBe("other");
    expect(input).not.toHaveProperty("hasTaskLevel");
    expect(input).not.toHaveProperty("closed");
  });

  it("a type whose states are not known has no state list; an item of another project is its own", () => {
    expect(
      workItemInput({ id: 1, type: "Empty", category: "Proposed" }, team, ctx()).stateListKnown,
    ).toBe(false);
    expect(
      workItemInput({ id: 1, type: "Req", category: "Proposed", project: "other" }, team, ctx())
        .project,
    ).toBe("other");
  });

  it("closed follows the category; the branch is null when none is linked, unknown when not given", () => {
    expect(workItemInput({ id: 1, type: "Req", category: "Removed" }, team, ctx()).closed).toBe(
      true,
    );
    expect(
      workItemInput({ id: 1, type: "Req", category: "Proposed", branchRefs: [] }, team, ctx())
        .branch,
    ).toBeNull();
    expect(
      workItemInput({ id: 1, type: "Req", category: "Proposed" }, team, ctx()),
    ).not.toHaveProperty("branch");
  });

  it("on the timeline only when the ids are known", () => {
    const f = { id: 1, type: "Req", category: "Proposed" } as const;
    expect(workItemInput(f, team, ctx()).onTimeline).toBeUndefined();
    expect(workItemInput(f, team, ctx({ onTimeline: new Set([1]) })).onTimeline).toBe(true);
    expect(workItemInput(f, team, ctx({ onTimeline: new Set([2]) })).onTimeline).toBe(false);
  });
});

describe("categoryOfState", () => {
  it("reads the process, without case; Unknown otherwise", () => {
    expect(categoryOfState(process, "req", "DONE")).toBe("Completed");
    expect(categoryOfState(process, "Req", "Nope")).toBe("Unknown");
    expect(categoryOfState(undefined, "Req", "New")).toBe("Unknown");
  });
});

describe("pullRequestInputs", () => {
  it("every pull request once, with what the facts say; the ones I review are marked", () => {
    const other = pr({ key: `${REPO}/52`, id: 52, mine: false });
    const inputs = pullRequestInputs({
      pullRequests: {
        mine: known([pr()], NOW),
        linked: known({ [pr().key]: pr(), [other.key]: other }, NOW),
      },
      reviews: { waiting: known([{ pr: other, required: true, publishedAt: NOW, order: 1 }], NOW) },
      onTimeline: new Set([24]),
    });
    expect(inputs.map((i) => i.key)).toEqual([`${REPO}/51`, `${REPO}/52`]);
    expect(inputs[0]).toMatchObject({
      branch: { repoId: REPO, branch: "feature/24" },
      workItems: [24],
      state: { open: true, mine: true, draft: false, ciFailed: true, review: false },
      onTimeline: true,
    });
    expect(inputs[1]!.state.review).toBe(true);
  });

  it("marks a pull request with a held run, no other", () => {
    const other = pr({ key: `${REPO}/52`, id: 52 });
    const inputs = pullRequestInputs({
      pullRequests: { mine: known([pr(), other], NOW), linked: known({}, NOW) },
      hasRun: (key) => key === `${REPO}/51`,
    });
    expect(inputs[0]!.hasRun).toBe(true);
    expect(inputs[1]!.hasRun).toBeUndefined();
  });

  it("marks a draft, a completed and an abandoned pull request with a held run (FR-012)", () => {
    const facts = [
      pr({ key: `${REPO}/61`, id: 61, isDraft: true, ci: undefined }),
      pr({ key: `${REPO}/62`, id: 62, status: "completed", ci: undefined }),
      pr({ key: `${REPO}/63`, id: 63, status: "abandoned", ci: undefined }),
    ];
    const inputs = pullRequestInputs({
      pullRequests: { mine: known(facts, NOW), linked: known({}, NOW) },
      hasRun: (key) => key !== `${REPO}/63`,
    });
    expect(inputs.map((i) => i.hasRun)).toEqual([true, true, undefined]);
  });

  it("nothing known gives none", () => {
    expect(pullRequestInputs({ pullRequests: NO_PULL_REQUEST_FACTS })).toEqual([]);
  });
});

describe("sidebarMenuFlags", () => {
  const backlogs = new Map([["team-1", team]]);

  it("a card and its task row get their own flags; a task row never has the card's add task", () => {
    const flags = sidebarMenuFlags(list([card()]), backlogs, ctx());
    expect(flags["workItem:24"]).toMatchObject({
      sameProject: true,
      hasStateList: true,
      canAddTask: true,
      canHaveDependencies: true,
      isCurrent: true,
    });
    expect(flags["workItem:25"]).toMatchObject({ sameProject: true, hasStateList: true });
    expect(flags["workItem:25"]).not.toHaveProperty("canAddTask");
  });

  it("a card with no branch can create one; a task row under it too (it has none either)", () => {
    const flags = sidebarMenuFlags(list([card({ branchRefs: [] })]), backlogs, ctx());
    expect(flags["workItem:24"]).toMatchObject({ canCreateBranch: true });
    expect(flags["workItem:25"]).toMatchObject({ canCreateBranch: true });
    const some = sidebarMenuFlags(list([card()]), backlogs, ctx());
    expect(some["workItem:25"]).not.toHaveProperty("canCreateBranch");
  });

  it("nothing is offered before the project is known", () => {
    expect(sidebarMenuFlags(list([card()]), backlogs, ctx({ project: undefined }))).toEqual({});
  });

  it("the pull requests are flagged too", () => {
    const flags = sidebarMenuFlags(
      list([card()]),
      backlogs,
      ctx({ pullRequests: { mine: known([pr()], NOW), linked: known({}, NOW) } }),
    );
    expect(flags[`pullRequest:${REPO}/51`]).toMatchObject({
      prOpen: true,
      prMine: true,
      isCurrent: true,
    });
  });

  it("054: a PR with a warning or note line can be snoozed, one with a snoozed line unsnoozed", () => {
    const warned = pr({
      rules: {
        warnings: [
          { rule: "titlePattern", text: "Fix the title", severity: "warning", concern: "pr" },
        ],
      },
    });
    const noted = pr({
      key: `${REPO}/52`,
      id: 52,
      mine: false,
      rules: {
        warnings: [],
        reviewerNote: [],
        snoozed: [{ rule: "titlePattern", text: "Title", end: 1 }],
      },
    });
    const flags = sidebarMenuFlags(
      list([card()]),
      backlogs,
      ctx({ pullRequests: { mine: known([warned, noted], NOW), linked: known({}, NOW) } }),
    );
    expect(flags[`pullRequest:${REPO}/51`]).toMatchObject({ canSnooze: true });
    expect(flags[`pullRequest:${REPO}/51`]).not.toHaveProperty("hasSnoozed");
    expect(flags[`pullRequest:${REPO}/52`]).toMatchObject({ hasSnoozed: true });
    expect(flags[`pullRequest:${REPO}/52`]).not.toHaveProperty("canSnooze");
  });

  it("listItemInputs lists the cards and their rows once", () => {
    expect(listItemInputs(list([card()]), backlogs, ctx()).map((i) => i.id)).toEqual([24, 25]);
  });
});

describe("detailsMenuFlags", () => {
  it("the item, its tasks and parents, and the pull requests of any of them", () => {
    const flags = detailsMenuFlags(
      {
        item: { id: 24, rev: 1, fields: {}, project: "project-1", type: "Req", state: "New" },
        linked: [{ id: 25, type: "Job", state: "Open", title: "t" }],
        ancestors: [{ id: 3, type: "Req", state: "Done", title: "p" }],
        team,
        process,
        card: card(),
        now: 0,
        sprints: [],
        fieldMeta: [],
        settings: {
          designLinkHosts: [],
          beforeCompletionFields: [],
          beforeCompletionTags: [],
          confirmStateMove: "never",
        },
      },
      ctx({
        pullRequests: {
          mine: known([pr(), pr({ key: `${REPO}/9`, id: 9, workItemIds: [99] })], NOW),
          linked: known({}, NOW),
        },
      }),
    );
    expect(flags["workItem:24"]).toMatchObject({ sameProject: true, canAddTask: true });
    expect(flags["workItem:25"]).toMatchObject({ sameProject: true });
    expect(flags["workItem:3"]).toMatchObject({ sameProject: true });
    expect(flags[`pullRequest:${REPO}/51`]).toBeDefined();
    expect(flags[`pullRequest:${REPO}/9`]).toBeUndefined();
    expect(flags[`branch:${REPO}/feature/24`]).toBeDefined();
  });

  it("an item that could not be read has none", () => {
    expect(
      detailsMenuFlags(
        { linked: [], now: 0, sprints: [], fieldMeta: [], settings: {} as never },
        ctx(),
      ),
    ).toEqual({});
  });
});

describe("timelineMenuFlags", () => {
  const row = (id: number, children?: TimelineRow[]): TimelineRow =>
    ({
      id: `item:${id}`,
      kind: "item",
      label: {
        ref: {
          kind: "item",
          id,
          type: { name: "Req", color: "#000000", icon: "i" },
          state: { name: "New", category: "Proposed" },
        },
        title: "t",
      },
      spans: [],
      marks: [],
      expandable: false,
      ...(children ? { children } : {}),
    }) as TimelineRow;
  const model = {
    sections: [{ id: "inProgress", rows: [row(24, [row(25)])] }],
    personSections: [{ sections: [{ rows: [row(30)] }] }],
  } as unknown as TimelineModel;

  it("every item drawn, children and people's sections included, is on the timeline", () => {
    const flags = timelineMenuFlags(model, team, ctx(), (id) => (id === 24 ? [] : undefined));
    expect(Object.keys(flags).sort()).toEqual(["workItem:24", "workItem:25", "workItem:30"]);
    expect(flags["workItem:24"]).toMatchObject({ onTimeline: true, canCreateBranch: true });
    // The sidebar does not hold item 25: whether it has a branch is not known.
    expect(flags["workItem:25"]).not.toHaveProperty("canCreateBranch");
  });
});

describe("sameIds", () => {
  it("compares the members", () => {
    expect(sameIds(new Set([1, 2]), new Set([2, 1]))).toBe(true);
    expect(sameIds(new Set([1]), new Set([1, 2]))).toBe(false);
  });
});
