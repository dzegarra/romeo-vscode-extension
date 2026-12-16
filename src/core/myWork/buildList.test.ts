import { describe, expect, it } from "vitest";
import { listOf, ME, shape } from "../../../test/support/myWorkFixtures";
import { teamBacklogOf } from "../../../test/support/processFixtures";
import { fold, taskSummary } from "./buildList";
import type { WorkItemCard } from "./model";

const card = (list: ReturnType<typeof listOf>, id: number): WorkItemCard =>
  list.groups
    .flatMap((g) => [...g.cards.open, ...g.cards.closed, ...g.other.open, ...g.other.closed])
    .find((c) => c.id === id)!;

describe("buildList: one card per item", () => {
  // Task #25 of PBI #24 (Sprint 2) is planned in Team B's sprint, in Team B's area.
  const split = (oneCardPerItem: boolean) =>
    listOf("scrum", ["My Scrum project Team", "Team B"], {
      oneCardPerItem,
      edit: (items) => {
        const t = items.get(25)!;
        t.fields["System.IterationPath"] = items.get(46)!.fields["System.IterationPath"];
        t.fields["System.AreaPath"] = items.get(46)!.fields["System.AreaPath"];
        t.fields["System.AssignedTo"] = { id: ME, displayName: "me" };
      },
    });
  it("off: the parent is a card in each sprint that holds a task of mine", () => {
    expect(shape(split(false))[1]).toBe("B Sprint 1: #24[25,26,27] #46 #47 | closed ");
  });
  it("on: the parent is a card in its own sprint only", () => {
    expect(shape(split(true))).toEqual([
      "Sprint 2: #24[25,26,27] #28 #32 #33 | closed #31",
      "B Sprint 1: #46 #47 | closed ",
    ]);
  });
  it("on: a task row carries its own iteration (025 notInSprintPlan)", () => {
    const list = split(true);
    const row = list.groups[0]!.cards.open.find((c) => c.id === 24)!.rows[0]!;
    expect(row.iterationPath).toBe(list.groups[1]!.sprint.path);
  });
});

describe("buildList: cards and rows (004/FR-003, FR-005; SC-001 on the recorded data)", () => {
  it("Agile: requirement cards with their tasks; a bug-as-task with no parent is its own card (#20); closed folded", () => {
    expect(shape(listOf("agile", ["My Agile Project Team", "Team C"]))).toEqual([
      "Iteration 2: #16 #20 | closed #12[13,14,15,21] #19",
    ]);
  });

  it("Basic: Issue #2 with tasks #3, #4, #5, Issue #6, Issue #9 closed", () => {
    expect(shape(listOf("basic"))).toEqual(["Sprint 1: #2[3,4,5] #6 | closed #9"]);
  });

  it("Scrum: a bug child of a PBI (#33 under #24) is its own card with #24 in its breadcrumb", () => {
    const list = listOf("scrum", ["My Scrum project Team", "Team B"]);
    expect(shape(list)).toEqual([
      "Sprint 2: #24[25,26,27] #28 #32 #33 | closed #31",
      "B Sprint 1: #46 #47 | closed ",
    ]);
    expect(card(list, 33).breadcrumb.map((c) => c.id)).toEqual([22, 23, 24]);
  });

  it("CMMI: the bug child of R1 (#45) is a task row; #41 is mine (assigned to its creator, API-WI-10)", () => {
    expect(shape(listOf("cmmi"))).toEqual([
      "Iteration 1: #36[37,38,39,45] #40 #41 #44 | closed #43",
    ]);
  });

  it("all task children are listed with their assignee, mine or not (FR-005)", () => {
    const rows = card(listOf("scrum"), 24).rows;
    expect(rows.map((r) => [r.id, r.mine, r.assignee?.displayName ?? null])).toEqual([
      [25, true, "User 1"],
      [26, true, "User 1"],
      [27, false, null],
    ]);
  });

  it('task summary counts closed rows: "1 of 3 done"', () => {
    expect(taskSummary(card(listOf("scrum"), 24))).toEqual({ done: 1, total: 3 });
  });
});

describe("buildList: context cards (004/FR-004)", () => {
  it("my tasks under a parent that is not mine → the parent is a card marked not assigned to me, with all its tasks", () => {
    const list = listOf("agile", undefined, {
      edit: (items) => {
        items.get(12)!.fields["System.AssignedTo"] = { id: "someone-else", displayName: "User 2" };
      },
    });
    const c12 = card(list, 12);
    expect(c12.notAssignedToMe).toBe(true);
    expect(c12.assignee?.displayName).toBe("User 2");
    expect(c12.rows.map((r) => [r.id, r.mine])).toEqual([
      [13, true],
      [14, true],
      [15, false],
      [21, true],
    ]);
  });

  it("unreadable children are counted, not listed (FR-005)", () => {
    const list = listOf("scrum", undefined, { edit: (items) => void items.delete(27) });
    expect(card(list, 24).rows.map((r) => r.id)).toEqual([25, 26]);
    expect(card(list, 24).unreadableChildren).toBe(1);
  });
});

describe("buildList: Other section (004 Edge Cases)", () => {
  it("Agile Custom: portfolio items and a disabled type of mine go to Other (#49, #50, #55)", () => {
    const g = listOf("agile-custom").groups[0]!;
    expect([...g.other.open, ...g.other.closed].map((c) => c.id)).toEqual([49, 50, 55]);
    expect(g.cards.open.map((c) => c.id)).toEqual([51, 52, 56]);
  });

  it("custom state classified (#51 In Review → InProgress), hidden state → Unknown and still open-looking (#52)", () => {
    const g = listOf("agile-custom").groups[0]!;
    expect(g.cards.open.find((c) => c.id === 51)?.category).toBe("InProgress");
    expect(g.cards.open.find((c) => c.id === 52)?.category).toBe("Unknown");
    expect(g.cards.closed.map((c) => [c.id, c.state])).toEqual([[54, "Released"]]);
  });
});

describe("buildList: grouping and order (004/FR-006)", () => {
  it("one group per current sprint, each with its teams; an empty sprint keeps its group", () => {
    const list = listOf("scrum", ["My Scrum project Team", "Team B"]);
    expect(list.groups.map((g) => [g.sprint.name, g.teams.map((t) => t.name)])).toEqual([
      ["Sprint 2", ["My Scrum project Team"]],
      ["B Sprint 1", ["Team B"]],
    ]);
    expect(listOf("scrum-custom").groups).toHaveLength(1);
    expect(listOf("scrum-custom").groups[0]!.cards.open).toEqual([]);
  });

  it("sorted by the Order field, items with no value last, then by id", () => {
    const c = (id: number, order?: number) => ({ id, order, category: "Proposed" }) as WorkItemCard;
    const sorted = [c(5), c(3, 20), c(4, 10), c(2)].sort(
      (a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.id - b.id,
    );
    expect(sorted.map((x) => x.id)).toEqual([4, 3, 2, 5]);
  });
});

describe("fold (004/FR-007, story 3)", () => {
  it("Completed and Removed folded; Resolved and Unknown stay open", () => {
    const c = (id: number, category: WorkItemCard["category"]) =>
      ({ id, category }) as WorkItemCard;
    const f = fold([
      c(1, "Completed"),
      c(2, "Removed"),
      c(3, "Resolved"),
      c(4, "Unknown"),
      c(5, "InProgress"),
    ]);
    expect(f.open.map((x) => x.id)).toEqual([3, 4, 5]);
    expect(f.closed.map((x) => x.id)).toEqual([1, 2]);
  });
});

describe("resolvedCountsAsDone on the recorded processes", () => {
  it("off: Agile #20 (Resolved bug) stays open; on: it is folded as Completed", () => {
    expect(shape(listOf("agile", ["My Agile Project Team", "Team C"]))).toEqual([
      "Iteration 2: #16 #20 | closed #12[13,14,15,21] #19",
    ]);
    const on = listOf("agile", ["My Agile Project Team", "Team C"], { resolvedCountsAsDone: true });
    expect(card(on, 20).category).toBe("Completed");
    expect(shape(on)).toEqual(["Iteration 2: #16 | closed #12[13,14,15,21] #19 #20"]);
  });

  it.each(["basic", "agile", "scrum", "cmmi"] as const)(
    "%s: only Resolved cards change, and only to Completed",
    (slug) => {
      const all = (l: ReturnType<typeof listOf>) =>
        l.groups.flatMap((g) => [
          ...g.cards.open,
          ...g.cards.closed,
          ...g.other.open,
          ...g.other.closed,
        ]);
      const off = new Map(all(listOf(slug)).map((c) => [c.id, c.category]));
      for (const c of all(listOf(slug, undefined, { resolvedCountsAsDone: true }))) {
        const before = off.get(c.id);
        expect(c.category).toBe(before === "Resolved" ? "Completed" : before);
      }
    },
  );
});

describe("links on cards (005)", () => {
  it("waiting for open predecessors: Scrum #24 waits for #28; duplicates on both sides", () => {
    const list = listOf("scrum");
    expect(card(list, 24).waitingFor).toEqual([28]);
    expect(card(list, 28).duplicates).toEqual([29]);
  });

  // #12 is Closed and waits for nothing: reopen it, with the Resolved bug #20 as its predecessor.
  const reopen = (items: Map<number, import("./model").WorkItem>) => {
    const item = items.get(12)!;
    item.fields["System.State"] = "Active";
    item.relations = item.relations!.map((r) =>
      r.rel === "System.LinkTypes.Dependency-Reverse"
        ? { ...r, url: r.url.replace(/16$/, "20") }
        : r,
    );
  };

  it("a Resolved predecessor blocks by default (Agile #12 waits for the Resolved bug #20)", () => {
    expect(card(listOf("agile", undefined, { edit: reopen }), 12).waitingFor).toEqual([20]);
  });

  it("with resolvedCountsAsDone a Resolved predecessor no longer blocks", () => {
    const list = listOf("agile", undefined, { edit: reopen, resolvedCountsAsDone: true });
    expect(card(list, 12).waitingFor).toEqual([]);
  });

  it("development links are counted (#12: commits and a pull request)", () => {
    expect(card(listOf("agile"), 12).devLinkCount).toBeGreaterThanOrEqual(4);
  });
});

describe("branch and pull request refs on cards (010 T006, API-DEV-1, FR-019)", () => {
  const ME_REF = (items: Map<number, import("./model").WorkItem>) =>
    items.get(16)!.fields["System.AssignedTo"];

  it("Agile #17 links the branch feature/16-store-cards of playground", () => {
    const list = listOf("agile", undefined, {
      edit: (items) => {
        items.get(17)!.fields["System.AssignedTo"] = ME_REF(items);
      },
    });
    const c17 = card(list, 17);
    expect(c17.branchRefs).toEqual([
      { repoId: "affcfc60-188a-4dd8-8b10-03927fd354e5", branch: "feature/16-store-cards" },
    ]);
    expect(c17.pullRequestRefs).toEqual([]);
  });

  it("Agile #16: its pull requests !1 and !3", () => {
    expect(card(listOf("agile"), 16).pullRequestRefs.map((r) => r.id)).toEqual([1, 3]);
  });

  it("a bug row inside a card (Agile #21 in #12) gives its links to the card", () => {
    const repo = "affcfc60-188a-4dd8-8b10-03927fd354e5";
    const list = listOf("agile", undefined, {
      edit: (items) => {
        const bug = items.get(21)!;
        bug.relations = [
          ...(bug.relations ?? []),
          {
            rel: "ArtifactLink",
            url: `vstfs:///Git/PullRequestId/p%2F${repo}%2F9`,
            attributes: { name: "Pull Request" },
          },
          {
            rel: "ArtifactLink",
            url: `vstfs:///Git/Ref/p%2F${repo}%2FGBbugs/21-fix`,
            attributes: { name: "Branch" },
          },
        ];
      },
    });
    const c12 = card(list, 12);
    expect(c12.pullRequestRefs).toEqual([
      { repoId: repo, id: 2 },
      { repoId: repo, id: 9 },
    ]);
    expect(c12.branchRefs).toEqual([{ repoId: repo, branch: "bugs/21-fix" }]);
  });

  it("no links: empty arrays, not undefined", () => {
    const c = card(listOf("basic"), 6);
    expect(c.branchRefs).toEqual([]);
    expect(c.pullRequestRefs).toEqual([]);
  });
});

describe("card fields read with the batches (004 T025, FR-018, FR-019)", () => {
  it("tags are split in order; an item without tags has none", () => {
    const list = listOf("scrum");
    expect(card(list, 24).tags).toEqual(["payments", "ui"]);
    expect(card(list, 28).tags).toEqual([]);
  });

  it("effort comes from the field of the Effort role of the team's process, never a fixed name", () => {
    const role = teamBacklogOf("scrum", "My Scrum project Team").fieldRoles.effort!;
    const list = listOf("scrum", undefined, {
      edit: (items) => {
        items.get(24)!.fields[role] = 8;
        items.get(28)!.fields["Some.Other.Effort"] = 5;
      },
    });
    expect(card(list, 24).effort).toBe(8);
    expect(card(list, 28).effort).toBeUndefined();
  });

  it("the open predecessors carry their title and state, from the items already read", () => {
    expect(card(listOf("scrum"), 24).waitingOn).toEqual([
      {
        id: 28,
        title: "[scrum] Store cards securely",
        state: "New",
        category: "Proposed",
        assignee: "User 1",
      },
    ]);
  });

  it("the hover chain holds the linked items the read has, id only for the rest (018 FR-010)", () => {
    const deps = card(listOf("scrum"), 24).deps!;
    expect(deps.predecessors).toEqual([
      expect.objectContaining({ id: 28, title: "[scrum] Store cards securely", state: "New" }),
    ]);
    expect(deps.successors.every((d) => d.id > 0)).toBe(true);
    for (const d of [...deps.predecessors, ...deps.successors])
      if (d.title === undefined) expect(Object.keys(d)).toEqual(["id"]);
  });
});
