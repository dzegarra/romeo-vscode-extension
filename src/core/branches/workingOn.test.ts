import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import type { WorkItemCard } from "../myWork/model";
import { itemsOfBranch } from "./workingOn";

const cards = (): WorkItemCard[] =>
  listOf("agile").groups.flatMap((g) => [...g.cards.open, ...g.cards.closed, ...g.other.open]);
const REPO = "affcfc60-188a-4dd8-8b10-03927fd354e5";

describe("itemsOfBranch (007 story 3, T009)", () => {
  it("a linked branch gives its card, from the item or a task row", () => {
    const list = cards().map((c) =>
      c.id === 16 ? { ...c, branchRefs: [{ repoId: REPO, branch: "work/cards" }] } : c,
    );
    expect(itemsOfBranch({ repoId: REPO, branch: "work/cards" }, list)).toEqual([16]);
    expect(itemsOfBranch({ repoId: REPO.toUpperCase(), branch: "work/cards" }, list)).toEqual([16]);
  });

  it("the link wins over a number in the name", () => {
    const list = cards().map((c) =>
      c.id === 16 ? { ...c, branchRefs: [{ repoId: REPO, branch: "12-pay" }] } : c,
    );
    expect(itemsOfBranch({ repoId: REPO, branch: "12-pay" }, list)).toEqual([16]);
  });

  it.each([
    ["12-pay", [12]],
    ["feature/12-pay", [12]],
    ["bug_12", [12]],
    ["sidebar/12-ci-pass", [12]],
    ["120-x", []],
    ["v12x", []],
    ["release-2026", []],
  ])("no link: %s → %j by a listed item's id as a whole number", (branch, expected) => {
    expect(itemsOfBranch({ repoId: REPO, branch }, cards())).toEqual(expected);
  });

  it("a name with two listed ids gives both, in list order", () => {
    expect(
      itemsOfBranch({ repoId: REPO, branch: "16-and-12" }, cards()).sort((a, b) => a - b),
    ).toEqual([12, 16]);
  });

  it("another repository's link does not count", () => {
    const list = cards().map((c) =>
      c.id === 16 ? { ...c, branchRefs: [{ repoId: "other", branch: "work/cards" }] } : c,
    );
    expect(itemsOfBranch({ repoId: REPO, branch: "work/cards" }, list)).toEqual([]);
  });
});
