import { describe, expect, it, vi } from "vitest";
import type { DetailsInputs } from "../core/details/inputs";
import type { WorkItemCard } from "../core/myWork/model";
import { known, UNKNOWN, type PullRequestFact } from "../core/sidebar/inputs";
import { createDetailsFlows, itemBranch, itemPullRequest } from "./detailsTargets";

const card = (over: Partial<WorkItemCard> = {}) =>
  ({ id: 1, branchRefs: [], pullRequestRefs: [], ...over }) as WorkItemCard;
const pr = (over: Partial<PullRequestFact>) =>
  ({
    key: "r1/5",
    repoId: "r1",
    id: 5,
    status: "active",
    isDraft: false,
    ...over,
  }) as PullRequestFact;
const t = <T>(v: T) => known(v, "t");

describe("itemBranch", () => {
  it("is none without a card or a linked branch", () => {
    expect(itemBranch({} as DetailsInputs)).toBeUndefined();
    expect(itemBranch({ card: card() } as DetailsInputs)).toBeUndefined();
  });

  it("prefers a branch that is not checked out yet and exists", () => {
    const inputs = {
      card: card({
        branchRefs: [
          { repoId: "R1", branch: "a" },
          { repoId: "R1", branch: "b" },
          { repoId: "R1", branch: "c" },
        ],
      }),
      branchFacts: {
        exists: t({ "r1/a": true, "r1/b": true, "r1/c": false }),
        current: t({ repoId: "r1", branch: "a" }),
        worktrees: t([]),
        deletable: t([]),
      },
    } as DetailsInputs;
    expect(itemBranch(inputs)).toEqual({ repoId: "R1", branch: "b" });
  });

  it("falls back to the first linked branch", () => {
    const inputs = {
      card: card({ branchRefs: [{ repoId: "r1", branch: "a" }] }),
      branchFacts: {
        exists: UNKNOWN,
        current: UNKNOWN,
        worktrees: UNKNOWN,
        deletable: UNKNOWN,
      },
    } as DetailsInputs;
    expect(itemBranch(inputs)).toEqual({ repoId: "r1", branch: "a" });
  });
});

describe("itemPullRequest", () => {
  const refs = [
    { repoId: "R1", id: 5 },
    { repoId: "R1", id: 6 },
  ];
  it("follows 010's choice (followedPullRequest): the newest active one, in the open repository first", () => {
    const inputs = {
      card: card({ pullRequestRefs: refs }),
      prFacts: {
        mine: t([pr({ id: 5, key: "r1/5" })]),
        linked: t({ "r1/6": pr({ id: 6, key: "r1/6" }) }),
      },
    } as DetailsInputs;
    expect(itemPullRequest(inputs)?.key).toBe("r1/6");
  });

  it("is none when no linked pull request is known", () => {
    expect(itemPullRequest({ card: card() } as DetailsInputs)).toBeUndefined();
    expect(
      itemPullRequest({
        card: card({ pullRequestRefs: refs }),
        prFacts: { mine: UNKNOWN, linked: UNKNOWN },
      } as DetailsInputs),
    ).toBeUndefined();
  });
});

describe("createDetailsFlows", () => {
  const inputs = {
    card: card({
      branchRefs: [{ repoId: "R1", branch: "a" }],
      pullRequestRefs: [{ repoId: "R1", id: 5 }],
    }),
    prFacts: { mine: t([pr({ key: "r1/5", repoId: "r1", id: 5, isDraft: true })]), linked: t({}) },
  } as DetailsInputs;
  const ports = () => ({
    inputs: vi.fn((id: number) => (id === 1 ? inputs : undefined)),
    createBranch: vi.fn(),
    checkOut: vi.fn(),
    deleteBranch: vi.fn(),
    createPullRequest: vi.fn(),
    publish: vi.fn(),
    openPullRequest: vi.fn(),
  });

  it("runs each flow for the item's branch and followed pull request", async () => {
    const p = ports();
    const f = createDetailsFlows(p);
    await f.createBranch(1);
    await f.checkout(1);
    await f.deleteBranch(1);
    await f.createPullRequest(1);
    await f.publish(1);
    await f.openPullRequest(1);
    expect(p.createBranch).toHaveBeenCalledWith(1);
    expect(p.checkOut).toHaveBeenCalledWith({ repoId: "R1", branch: "a" });
    expect(p.deleteBranch).toHaveBeenCalledWith({ repoId: "R1", branch: "a" });
    expect(p.createPullRequest).toHaveBeenCalledOnce();
    expect(p.publish).toHaveBeenCalledWith("r1/5");
    expect(p.openPullRequest).toHaveBeenCalledWith(expect.objectContaining({ key: "r1/5" }));
  });

  it("does nothing for an item without a branch or pull request (not listed)", async () => {
    const p = ports();
    const f = createDetailsFlows(p);
    await f.checkout(2);
    await f.deleteBranch(2);
    await f.publish(2);
    await f.openPullRequest(2);
    expect(p.checkOut).not.toHaveBeenCalled();
    expect(p.publish).not.toHaveBeenCalled();
    expect(p.openPullRequest).not.toHaveBeenCalled();
  });
});
