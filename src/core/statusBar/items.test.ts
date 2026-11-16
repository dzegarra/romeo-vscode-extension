import { describe, expect, it } from "vitest";
import type { ProjectSlug } from "../../../test/fixtures";
import { inputsOf, link, REPO } from "./testing";
import { listedItems, remoteItems } from "./items";
import type { WorkItemCard } from "../myWork/model";
import type { PullRequestFact } from "../sidebar/inputs";
import type { RemoteItem } from "./inputs";
import { pullRequest } from "../sidebar/testing/facts";

const byId = (cards: WorkItemCard[], id: number) => cards.find((c) => c.id === id);
const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi"];

describe("listedItems (011 T009)", () => {
  it.each(SLUGS)(
    "%s: the default branch, a detached HEAD and a year give nothing (SC-002)",
    (slug) => {
      for (const b of ["main", "release/2026", "feature/no-number"])
        expect(listedItems(inputsOf(slug, b)), b).toEqual([]);
      expect(listedItems(inputsOf(slug, null))).toEqual([]);
    },
  );

  it.each(SLUGS)("%s: a link on a card lists it, via link", (slug) => {
    const i = inputsOf(slug, "users/me/work", (cards) => link(cards[0], "users/me/work"));
    const [item, ...rest] = listedItems(i);
    expect(rest).toEqual([]);
    expect(item).toMatchObject({
      id: i.cards![0]!.id,
      via: "link",
      listed: true,
      named: false,
    });
    expect(item!.icon).not.toBe("issues");
    expect(item!.color).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it("a link of another repository or branch does not count", () => {
    const i = inputsOf("agile", "a", (cards) =>
      cards[0]!.branchRefs.push({ repoId: "other", branch: "a" }),
    );
    expect(listedItems(i)).toEqual([]);
  });

  it("a whole number in the name that is a listed id lists it, via name, named", () => {
    const i = inputsOf("agile", "16-pay-now");
    expect(listedItems(i)).toMatchObject([{ id: 16, via: "name", named: true }]);
    expect(listedItems(inputsOf("agile", "v16x"))).toEqual([]);
    expect(listedItems(inputsOf("agile", "160"))).toEqual([]);
  });

  it("a link wins over the number in the name; named marks the id in the name", () => {
    const i = inputsOf("agile", "20-x", (cards) => {
      link(byId(cards, 16), "20-x");
      link(byId(cards, 20), "20-x");
    });
    const items = listedItems(i);
    expect(
      items.map((x) => [x.id, x.via, x.named]).sort((a, b) => Number(a[0]) - Number(b[0])),
    ).toEqual([
      [16, "link", false],
      [20, "link", true],
    ]);
  });

  it("mine is !notAssignedToMe", () => {
    const i = inputsOf("agile", "16-x", (cards) => {
      byId(cards, 16)!.notAssignedToMe = true;
    });
    expect(listedItems(i)[0]!.mine).toBe(false);
    expect(listedItems(inputsOf("agile", "16-x"))[0]!.mine).toBe(true);
  });

  it("a Completed item is still listed", () => {
    const i = inputsOf("agile", "12-done");
    expect(listedItems(i)).toMatchObject([{ id: 12 }]);
  });

  it("a type missing from the process gives the issues icon and no colour", () => {
    const i = inputsOf("agile", "16-x", (cards) => {
      byId(cards, 16)!.type = "Gone";
    });
    const [item] = listedItems(i);
    expect(item!.icon).toBe("issues");
    expect(item!.color).toBeUndefined();
  });

  it("no list yet gives nothing", () => {
    expect(listedItems({ ...inputsOf("agile", "16-x"), cards: undefined })).toEqual([]);
  });
});

describe("listedItems: pull request and task level (011 T019)", () => {
  const pr = (over: Partial<PullRequestFact> = {}) =>
    pullRequest({ repoId: REPO, sourceBranch: "feat", workItemIds: [], ...over });

  it("cards linked to the branch's active pull request are added, via pr", () => {
    const i = inputsOf("agile", "feat");
    i.prs = [pr({ workItemIds: [16, 12] })];
    expect(
      listedItems(i)
        .map((x) => [x.id, x.via])
        .sort((a, b) => Number(a[0]) - Number(b[0])),
    ).toEqual([
      [12, "pr"],
      [16, "pr"],
    ]);
  });

  it("a pull request of another branch, repository or status adds nothing", () => {
    const i = inputsOf("agile", "feat");
    i.prs = [
      pr({ sourceBranch: "other", workItemIds: [16] }),
      pr({ repoId: "x", id: 2, workItemIds: [16] }),
      pr({ status: "completed", id: 3, workItemIds: [16] }),
    ];
    expect(listedItems(i)).toEqual([]);
  });

  it("an item reached twice appears once, as listed", () => {
    const i = inputsOf("agile", "16-x", (cards) => link(byId(cards, 16), "16-x"));
    i.prs = [pr({ sourceBranch: "16-x", workItemIds: [16] })];
    expect(listedItems(i)).toMatchObject([{ id: 16, via: "link" }]);
  });

  it("a task-level card is dropped when its parent is listed, kept when it is not", () => {
    const task = (cards: WorkItemCard[]) => cards.find((c) => c.level === "task")!;
    for (const slug of SLUGS) {
      const probe = inputsOf(slug, "x");
      const t = task(probe.cards!);
      if (!t) continue;
      expect(t.breadcrumb.length, slug).toBeDefined();
    }
    // Agile #20 is a task-level bug with no parent: kept.
    expect(listedItems(inputsOf("agile", "20-x")).map((x) => x.id)).toEqual([20]);
    // With a parent crumb that is listed too: dropped.
    const i = inputsOf("agile", "feat", (cards) => {
      byId(cards, 20)!.breadcrumb = [{ id: 16, type: "t", title: "p" }];
      link(byId(cards, 16), "feat");
      link(byId(cards, 20), "feat");
    });
    expect(listedItems(i).map((x) => x.id)).toEqual([16]);
    // Parent not listed: the task stays.
    const j = inputsOf("agile", "feat", (cards) => {
      byId(cards, 20)!.breadcrumb = [{ id: 16, type: "t", title: "p" }];
      link(byId(cards, 20), "feat");
    });
    expect(listedItems(j).map((x) => x.id)).toEqual([20]);
  });
});

describe("remoteItems (011 T024)", () => {
  const remote = (over: Partial<RemoteItem> = {}): RemoteItem => ({
    id: 16,
    title: "Pay",
    state: "Active",
    type: "User Story",
    assignee: { id: "u2", displayName: "User 2" },
    iterationPath: "P\\Now",
    inPr: true,
    branchLinks: [],
    ...over,
  });
  const inputs = (items: RemoteItem[], branch = "feat"): Parameters<typeof remoteItems>[0] => ({
    branch: { repoId: REPO, branch },
    remote: { items },
    process: inputsOf("agile", "x").process,
    taskTypes: ["Task", "Bug"],
    meId: "me",
  });

  it("PR items are kept; mine is the assignee id against the user's", () => {
    const got = remoteItems(
      inputs([remote(), remote({ id: 17, assignee: { id: "me", displayName: "Me" } })]),
    );
    expect(got.map((x) => [x.id, x.mine, x.via, x.listed])).toEqual([
      [16, false, "pr", false],
      [17, true, "pr", false],
    ]);
    expect(got[0]!.icon).not.toBe("issues");
  });

  it("the item named in the branch is kept only when it links the branch (case-insensitive)", () => {
    const named = remote({ id: 2026, inPr: false });
    expect(remoteItems(inputs([named], "release/2026"))).toEqual([]);
    const linked = remote({
      id: 2026,
      inPr: false,
      branchLinks: [`${REPO.toUpperCase()}/release/2026`],
    });
    expect(remoteItems(inputs([linked], "release/2026"))).toMatchObject([
      { id: 2026, via: "link", named: true },
    ]);
    expect(
      remoteItems(inputs([remote({ id: 5, inPr: false, branchLinks: [`${REPO}/feat`] })])),
    ).toEqual([]);
  });

  it("a task-level item is dropped when its parent is shown; kept when it is not", () => {
    const parent = remote({ id: 16, type: "User Story" });
    const child = remote({ id: 17, type: "Task", parentId: 16 });
    expect(remoteItems(inputs([parent, child])).map((x) => x.id)).toEqual([16]);
    expect(remoteItems(inputs([child])).map((x) => x.id)).toEqual([17]);
  });

  it("no remote read or no branch gives nothing", () => {
    expect(remoteItems({ ...inputs([]), remote: undefined })).toEqual([]);
    expect(remoteItems({ ...inputs([remote()]), branch: null })).toEqual([]);
  });
});
